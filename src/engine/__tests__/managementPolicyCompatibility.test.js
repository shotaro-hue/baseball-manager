import { it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

// Frozen on main 4e08d968 (#581), before policy versioning. Synthetic two-club
// fixture, all four grades and a legacy-price purchase; no inferred old terms.
const oldSave = () => JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/phase1eManagement.json.gz', import.meta.url))));
afterEach(() => { vi.doUnmock('../../constants'); vi.doUnmock('../../utils'); vi.doUnmock('../clubFinance'); vi.resetModules(); vi.unstubAllGlobals(); });
it('cold-reads and resaves #581 terms after current salary/ability/name/price changes', async () => {
  vi.doMock('../../constants', async original => ({ ...await original(), COACH_DEFS: [], COACH_GRADES: [] }));
  vi.doMock('../../utils', async original => ({ ...await original(), pname: () => 'changed names' }));
  vi.doMock('../clubFinance', async original => ({ ...await original(), stadiumUpgradeCosts: () => [1,2,3] }));
  vi.resetModules();
  const { validateEconomySave } = await import('../economyPersistence');
  const w = oldSave(), before = structuredClone(w);
  expect(validateEconomySave(w)).toBe('annual');
  const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb'); const storage = new Map();
  vi.stubGlobal('indexedDB', new IDBFactory()); vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('localStorage', { getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,String(v)), removeItem:k=>storage.delete(k) });
  const { saveGame, loadGame } = await import('../saveload');
  expect((await saveGame(w)).ok).toBe(true); const cold = await loadGame();
  expect(cold.contractEconomy).toEqual(before.contractEconomy);
  const { reduceStaffRequest, staffRequest } = await import('../annualStaff');
  const c=cold.contractEconomy.staffContracts[0];
  const fired=reduceStaffRequest(cold,staffRequest(cold,'fire-coach',{role:c.role,grade:c.coach.grade,sourceId:c.id}));
  expect(fired.ok,fired.error).toBe(true); expect((await saveGame(fired.world)).ok).toBe(true);
  expect((await loadGame()).contractEconomy.staffContracts[0]).toEqual({...c,endedBy:fired.world.contractEconomy.staffContracts[0].endedBy});
  expect(w).toEqual(before);
});
it('rejects simultaneous historical salary/ability/expense changes and unknown policy versions', async () => {
  const { validateEconomySave } = await import('../economyPersistence');
  for (const corrupt of [
    w=>{w.contractEconomy.staffContracts[0].annualSalaryManYen=1;w.teams[0].coaches[0].salary=1;},
    w=>{w.contractEconomy.staffContracts[0].coach.bonus=99;w.teams[0].coaches[0].bonus=99;},
    w=>{w.contractEconomy.engine.transactions.at(-1).clubInvestment.amountManYen=1;w.contractEconomy.engine.spending.oneOffCosts[0].amountManYen=1;},
    ...[null,0,2,'1'].map(version=>w=>{w.contractEconomy.engine.transactions[0].clubStaff.policyVersion=version;}),
    ...[null,0,2,'1'].map(version=>w=>{w.contractEconomy.engine.transactions.at(-1).clubInvestment.policyVersion=version;}),
  ]) {const w=oldSave();corrupt(w);expect(()=>validateEconomySave(w)).toThrow();}
});
it('preserves unversioned #581 purchases when a future issuer selects v2', async () => {
  const { createServer } = await import('vite');
  const server = await createServer({ root: process.cwd(), configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    plugins: [{ name: 'future-stadium-policy-test',
      // SSR only: do not start a websocket listener in the unit worker.
      configureServer(server) { server.ws.listen = () => {}; },
      transform(code, id) {
        if (!id.endsWith('/annualClubCosts.js')) return;
        return code.replace('STADIUM_POLICY_VERSION = 1', 'STADIUM_POLICY_VERSION = 2')
          .replace('  if (version !== 1 ||', '  if (version === 2) return [1,2,3][level];\n  if (version !== 1 ||');
      } }] });
  try {
    const { validateEconomySave } = await server.ssrLoadModule('/src/engine/economyPersistence.js');
    const { inspectStadiumInvestments, reduceStadiumInvestment, stadiumInvestmentRequest } = await server.ssrLoadModule('/src/engine/annualClubCosts.js');
    const w = oldSave(), before = structuredClone(w);
    expect(validateEconomySave(w)).toBe('annual');
    const explicit = oldSave(); explicit.contractEconomy.engine.transactions.at(-1).clubInvestment.policyVersion = 1;
    expect(validateEconomySave(explicit)).toBe('annual');
    const { IDBFactory, IDBKeyRange } = await import('fake-indexeddb'); const storage = new Map();
    vi.stubGlobal('indexedDB', new IDBFactory()); vi.stubGlobal('IDBKeyRange', IDBKeyRange);
    vi.stubGlobal('localStorage', { getItem:k=>storage.get(k)??null, setItem:(k,v)=>storage.set(k,String(v)), removeItem:k=>storage.delete(k) });
    const { saveGame, loadGame } = await server.ssrLoadModule('/src/engine/saveload.js');
    expect((await saveGame(w)).ok).toBe(true); const cold = await loadGame();
    expect(cold.contractEconomy).toEqual(before.contractEconomy);
    const request = stadiumInvestmentRequest(cold), next = reduceStadiumInvestment(cold, request);
    expect(next.ok, next.error).toBe(true);
    expect(next.world.contractEconomy.engine.transactions.at(-1).clubInvestment).toMatchObject({policyVersion:2,amountManYen:[1,2,3][request.level]});
    expect((await saveGame(next.world)).ok).toBe(true);
    expect((await loadGame()).contractEconomy).toEqual(next.world.contractEconomy);
    const altered = oldSave(), tx = altered.contractEconomy.engine.transactions.at(-1);
    tx.clubInvestment.amountManYen = 1; altered.contractEconomy.engine.spending.oneOffCosts.find(c=>c.id===tx.id).amountManYen = 1;
    expect(()=>inspectStadiumInvestments(altered)).toThrow();
    expect(w).toEqual(before);
  } finally { await server.close(); }
});
