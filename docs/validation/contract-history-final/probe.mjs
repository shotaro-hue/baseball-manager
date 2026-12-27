// Isolated Node diagnostic, not browser or continuous-play acceptance.
// node --expose-gc probe.mjs ROOT OP INPUT OUTPUT [--counts]
import { createServer } from 'vite';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';

const [rootArg, op, input, output] = process.argv.slice(2), root = resolve(rootArg);
const instrumented = process.argv.includes('--counts');
const trial = process.argv.includes('--trial');
const sha = x => createHash('sha256').update(x).digest('hex');
let stats = {};
globalThis.__contractProbe = (name, ms) => {
  const row = stats[name] ??= { calls: 0, inclusiveMs: 0 };
  row.calls++; row.inclusiveMs += ms;
};
const functions = {
  contractLedger: ['viewsFor', 'projectRecord', 'rowsFor', 'employmentAt', 'snapshotContractLedger', 'isContractLedgerExtension'],
  annualSpending: ['prepare', 'normalizedProposal'],
  annualTransactions: ['inspect', 'withRosterFloors'],
  contractEconomy: ['inspectEnvelope', 'toAnnualState', 'fromAnnualState'],
  economyPersistence: ['validateEconomySave'],
};
const vite = await createServer({ root, configFile: false, logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null },
  plugins: [{ name: 'no-listener', configureServer(s) { s.ws.listen = () => {}; } },
    { name: 'isolated-trial', transform(code, id) {
      if (!trial || !id.endsWith('/engine/annualSpending.js')) return code;
      const before = '...acquisitionOfferMetadata(accepted) }) !== proposalSignature(accepted))';
      assert.equal(code.split(before).length, 2, 'trial source drift');
      return code.replace(before, '...acquisitionOfferMetadata(accepted) }) !== JSON.stringify(accepted))');
    } },
    ...(instrumented ? [{ name: 'contract-counts', transform(code, id) {
      for (const [file, names] of Object.entries(functions)) if (id.endsWith(`/engine/${file}.js`)) {
        for (const name of names) {
          const re = new RegExp(`(export )?function ${name}\\(`);
          const match = code.match(re); assert(match, `${file}.${name}`);
          code = code.replace(re, `function __probe_${name}(`);
          code += `\n${match[1] ?? ''}function ${name}(...args) { const t=performance.now(); try { return __probe_${name}(...args); } finally { globalThis.__contractProbe('${file}.${name}',performance.now()-t); } }\n`;
        }
        // Actual full-history visits, separate from cached entry calls.
        const loops = file === 'contractLedger' ? [['for (const record of ledger.records) {', 'ledgerRecordVisits']]
          : file === 'annualTransactions' ? [['for (const receipt of state.transactions) {', 'transactionVisits']]
          : file === 'annualSpending' ? [['for (const resolved of plan.resolvedReservations) {', 'resolutionVisits'],
            ["  if (input?.type !== 'sign')", 'proposalNormalizationWork']] : [];
        for (const [marker, label] of loops) {
          assert(code.includes(marker), marker);
          const pass = label === 'ledgerRecordVisits'
            ? "globalThis.__contractProbe('ledgerInspectionPasses',0); if(ledger.records.length>1)globalThis.__contractProbe('ledgerInspectionPassesNonSingleton',0); "
            : label === 'resolutionVisits' ? "globalThis.__contractProbe('resolutionPasses',0); "
            : label === 'transactionVisits' ? "globalThis.__contractProbe('transactionPasses',0); " : '';
          code = code.replace(marker, marker.endsWith('{') ? `${pass}${marker} globalThis.__contractProbe('${label}',0);`
            : `globalThis.__contractProbe('${label}',0); ${marker}`);
        }
      }
      return code;
    } }] : [])] });
try {
  const load = path => vite.ssrLoadModule(path);
  const p = await load('/src/engine/economyPersistence.js');
  const economy = await load('/src/engine/contractEconomy.js');
  const renewal = await load('/src/engine/renewalDecisions.js');
  const cpu = await load('/src/engine/annualCpuContracts.js');
  const spring = await load('/src/engine/annualSpring.js');
  const { calcPlayerDemand } = await load('/src/engine/contract.js');
  const { fingerprintWorld } = await load('/scripts/annual-played/worldComparison.js');
  const source = await readFile(input), world = JSON.parse(source);
  assert.equal(p.validateEconomySave(world), 'annual');
  const spending = world.contractEconomy.engine.spending;
  const { stdout: revision } = await promisify(execFile)('git', ['-C', root, 'rev-parse', 'HEAD']);
  const record = { op, instrumented, trial, revision: revision.trim(),
    node: process.version, cpu: os.cpus()[0].model, sourceSha256: sha(source), sourceBytes: source.length,
    ledger: spending.ledger.records.length, transactions: world.contractEconomy.engine.transactions.length,
    resolutions: spending.resolvedReservations.length, holds: spending.reservations.length,
    sourceHashes: Object.fromEntries(await Promise.all(Object.keys(functions).map(async f => [f, sha(await readFile(`${root}/src/engine/${f}.js`))]))),
    probeSha256: sha(await readFile(new URL(import.meta.url))), stages: {} };
  let result;
  async function stage(name, fn) {
    stats = {}; const t = performance.now(); const value = await fn();
    record.stages[name] = { ms: performance.now() - t, ...(instrumented ? { stats } : {}) }; return value;
  }
  if (op === 'validation') {
    result = world;
    await stage('calculation', () => p.validateEconomySave(world));
  } else if (op === 'game') {
    const { annualGameRequest, validateAnnualGameCandidate } = await load('/src/engine/annualGameProgress.js');
    const { createSeasonProgressProtocol, validateSeasonProgressReply } = await load('/src/workers/seasonProgressProtocol.js');
    const { createBattedBallReceiptRun, flushBattedBallReceipts } = await load('/src/engine/battedBallReceipts.js');
    const { seeded } = await load('/scripts/annual-played/path.js');
    await setupStorage();
    const { saveGame, loadGame, commitEconomyCandidate } = await load('/src/engine/saveload.js');
    assert((await saveGame(world)).ok); const base = await loadGame(); assert(base);
    const request = annualGameRequest(base, 1), protocol = createSeasonProgressProtocol(base, { taskId: 'contract-probe', sessionToken: 1 });
    const run = createBattedBallReceiptRun({ saveId: base.saveId, runId: 'contract-probe', previousReceipt: base.battedBallReceipt ?? null });
    let done;
    globalThis.self = { postMessage(msg) {
      const copy = structuredClone(msg); validateSeasonProgressReply(copy.payload, protocol);
      if (copy.type === 'ARCHIVE_CHUNK') run.append(copy.payload.chunk);
      else if (['DONE', 'ERROR'].includes(copy.type)) done = copy;
    } };
    await load('/src/workers/seasonBatchWorker.js'); globalThis.gc?.();
    const candidate = await stage('calculation', async () => {
      const now = Date.now; Date.now = () => 1800000000000;
      try { seeded(20261129, 'contract-probe', () => self.onmessage({ data: structuredClone({ type: 'START', payload: {
        taskId: protocol.taskId, protocol, snapshot: base, archiveRunId: run.runId, mode: 'singleDay', count: 1 } }) })); }
      finally { Date.now = now; }
      assert.equal(done?.type, 'DONE', done?.payload?.message);
      const r = done.payload.result, receipt = await run.seal(r.archiveRun); assert.notEqual(receipt.coverage, 'incomplete');
      const sealed = { ...r, nextState: { ...r.nextState, battedBallReceipt: receipt } };
      validateAnnualGameCandidate(base, request, sealed); return sealed.nextState;
    });
    let live = base;
    await stage('commit', async () => {
      const r = await commitEconomyCandidate(candidate, { saveId: base.saveId, epoch: base.contractEconomy.epoch,
        baseRevision: base.contractEconomy.revision, sessionToken: 1, progressToken: 0 }, {
        readCurrent: () => ({ world: live, sessionToken: 1, progressToken: 0 }),
        adopt: async (w, _ack, canAdopt) => { assert(canAdopt()); live = w; return true; },
      }, { dirtyScopes: ['matchHistory', 'seasonHistory', 'news', 'mailbox'] });
      assert(r.ok, JSON.stringify(r)); run.adopt();
      // Recovered JSON does not include the original external batted-ball DB.
      // Preserve and report the status; never certify a complete historical chain.
      record.battedBallFlush = await flushBattedBallReceipts(live.battedBallReceipt, { saveId: live.saveId });
    });
    result = live;
    const cold = await stage('coldLoad', () => loadGame()); assert(cold);
    assert.equal(fingerprintWorld(cold).hash, fingerprintWorld(live).hash);
    assert.deepEqual(cold.contractEconomy, live.contractEconomy);
    record.roundtrip = true;
  } else {
    let command;
    if (op === 'offer') {
      const team = world.teams.find(t => t.id === world.myId);
      const expiring = new Set(spending.ledger.records.filter(r => r.contract.endSeason === world.year).map(r => r.contract.playerId));
      const player = [...team.players, ...team.farm].find(p => expiring.has(p.id)); assert(player);
      const demand = calcPlayerDemand(player, { year: world.year, team, teams: world.teams });
      command = renewal.renewalRequest(world, { type: 'offer', playerId: player.id, salary: demand.demandSalary, years: 1 });
    }
    globalThis.gc?.();
    const r = await stage('calculation', () => op === 'cpu'
      ? economy.reduceEconomyCommandAsync(world, cpu.cpuContractsRequest(world)) : op === 'spring'
      ? spring.reduceSpringTransitionRequest(world, spring.springTransitionRequest(world))
      : renewal.reduceRenewalRequest(world, command));
    assert(r.ok, r.error); result = r.world;
    if (process.env.CONTRACT_PROBE_WORLD) await writeFile(process.env.CONTRACT_PROBE_WORLD, JSON.stringify(result));
    // Measure production compressed save separately; no React/dirty-base flush claim.
    await setupStorage(); const { saveGame, loadGame } = await load('/src/engine/saveload.js');
    const saved = await stage('save', () => saveGame(result)); assert(saved.ok, JSON.stringify(saved));
    const cold = await stage('coldLoad', () => loadGame()); assert(cold);
    const expected = fingerprintWorld(result), actual = fingerprintWorld(cold);
    record.roundtrip = expected.hash === actual.hash;
    record.roundtripDifferences = [...new Set([...Object.keys(expected.components), ...Object.keys(actual.components)])]
      .filter(k => expected.components[k] !== actual.components[k]);
    if (!record.roundtrip) record.playerFieldDifferences = result.teams.flatMap(team => team.players.flatMap(player => {
      const read = cold.teams.find(t => t.id === team.id)?.players.find(p => p.id === player.id);
      return [...new Set([...Object.keys(player), ...Object.keys(read ?? {})])]
        .filter(k => JSON.stringify(player[k]) !== JSON.stringify(read?.[k])).map(field => ({ teamId: team.id, playerId: player.id, field }));
    }));
    // The small spring unit fixture is not a complete UI-produced save. Report
    // all writer normalizations rather than certifying its full roundtrip.
    if (op !== 'spring') assert(record.roundtrip, record.roundtripDifferences.join(', '));
    assert.deepEqual(cold.contractEconomy, result.contractEconomy);
    record.economyRoundtrip = true;
  }
  assert.equal(p.validateEconomySave(result), 'annual');
  assert.equal(sha(JSON.stringify(world)), sha(source), 'input mutated');
  record.resultSha256 = sha(JSON.stringify(result)); record.fingerprint = fingerprintWorld(result).hash;
  record.totalMs = Object.entries(record.stages).filter(([k]) => k !== 'coldLoad').reduce((n, [, v]) => n + v.ms, 0);
  globalThis.gc?.(); record.memory = process.memoryUsage(); record.maxRSSKiB = process.resourceUsage().maxRSS;
  await writeFile(output, JSON.stringify(record, null, 2) + '\n');
  console.log(JSON.stringify({ op, totalMs: record.totalMs, maxRSSKiB: record.maxRSSKiB }));
} finally { await vite.close(); delete globalThis.__contractProbe; delete globalThis.self; }

async function setupStorage() {
  const rows = new Map(); globalThis.indexedDB = new IDBFactory(); globalThis.IDBKeyRange = IDBKeyRange;
  globalThis.localStorage = { getItem: k => rows.get(k) ?? null, setItem: (k, v) => rows.set(k, String(v)), removeItem: k => rows.delete(k) };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_k, fn) => Promise.resolve().then(fn) } } });
}
