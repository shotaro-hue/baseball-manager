import { expect, it } from 'vitest';
import { annualDraftRequest, annualDraftStartIssue, reduceAnnualDraftRequest } from '../annualDraft';
import { validateEconomySave } from '../economyPersistence';
import { fromAnnualState, toAnnualState } from '../contractEconomy';
import { cpuContractsId } from '../annualCpuContracts';
import { draftFixture } from './fixtures/annualDraftWorld';
import { offerAndAnswer, compensationWorld } from './fixtures/faCompensationWorld';
import { openRenewalWinter } from './fixtures/renewalGrowth';
import { rookieFixture } from './fixtures/rookieWorld';
import { rookieRequest, reduceRookieRequest } from '../rookieContracts';

const act = (w, type) => reduceAnnualDraftRequest(w, annualDraftRequest(w, { type }));
const ok = r => { expect(r.ok, r.error).toBe(true); return r.world; };
const cold = w => JSON.parse(JSON.stringify(w));
function laterRound(w = draftFixture()) {
  w.offseasonPlan.draftViews = { draft: { pickIdx: 0, drafted: {}, log: [] } };
  return w;
}
function completed(w = draftFixture()) {
  w.offseasonPlan.draftViews.lottery = { annualVersion: 1, phase: 'done' };
  w.offseasonPlan.draftResult = { pool: w.offseasonPlan.draftPool, drafted: {} };
  return w;
}
function refused(w, type, issue) {
  const before = cold(w);
  expect(validateEconomySave(w)).toBe('annual');
  const r = act(w, type);
  expect(r).toMatchObject({ ok: false, replayed: false, error: expect.stringMatching(issue) });
  expect(r.world).toBe(w);
  expect(w).toEqual(before);
}

it.each(['unprepared', 'prepared', 'observations-only', 'empty-views'])('does not create a conference by resuming %s candidates', kind => {
  let w = draftFixture();
  if (kind === 'unprepared') { delete w.offseasonPlan.draftPool; delete w.offseasonPlan.draftRules; }
  if (kind === 'prepared' || kind === 'observations-only') w = ok(act(w, 'prepare'));
  if (kind === 'observations-only') {
    w.contractEconomy.engine.transactions = w.contractEconomy.engine.transactions.filter(t => !t.annualDraft);
    w.offseasonPlan.draftViews.lottery = { evaluation: w.offseasonPlan.draftEvaluation };
  }
  if (kind === 'empty-views') w.offseasonPlan.draftViews = { lottery: { confirmedPicks: {} }, draft: { drafted: {}, log: [] } };
  refused(w, 'resume', /保存済み.*会議/);
});

it.each(['resume', 'handoff'])('requires CPU contract preparation for %s even if common save validation passes', type => {
  const w = type === 'resume' ? laterRound() : completed();
  w.contractEconomy.engine.transactions = [];
  expect(annualDraftStartIssue(w)).toMatch(/CPU契約整理/);
  refused(w, type, /CPU契約整理/);
});

it.each(['resume', 'handoff'])('requires the FA final answer before %s even with a saved conference/result', type => {
  const w = type === 'resume' ? laterRound() : completed();
  w.contractEconomy.clock.offseasonTurn = 36;
  expect(annualDraftStartIssue(w)).toMatch(/第37ターン/);
  refused(w, type, /第37ターン/);
});

it.each(['resume', 'handoff'])('requires native year-end growth before %s', type => {
  const w = openRenewalWinter();
  w.offseasonPlan.draftPool = [];
  w.offseasonPlan.draftViews = { draft: { pickIdx: 0 } };
  if (type === 'handoff') w.offseasonPlan.draftResult = { pool: [], drafted: {} };
  expect(annualDraftStartIssue(w)).toMatch(/年度末成長/);
  refused(w, type, /年度末成長/);
});

it.each(['resume', 'handoff'])('requires actual accepted FA compensation settlement before %s', type => {
  let w = offerAndAnswer(compensationWorld());
  w.offseasonPlan = structuredClone(draftFixture().offseasonPlan);
  w.contractEconomy.engine.transactions.push({ id: cpuContractsId(w.year), signature: 'legacy' });
  w = type === 'resume' ? laterRound(w) : completed(w);
  w = fromAnnualState(w, toAnnualState(w));
  expect(annualDraftStartIssue(w)).toMatch(/FA補償.*未精算/);
  refused(w, type, /FA補償.*未精算/);
});

it('retains zero-index legacy later rounds without rules, saves proof, and cold replays exactly', () => {
  const w = laterRound(); delete w.offseasonPlan.draftRules;
  const request = annualDraftRequest(w, { type: 'resume' });
  const n = ok(reduceAnnualDraftRequest(cold(w), request));
  expect(n.offseasonPlan.draftRules).toBeUndefined();
  expect(n.offseasonPlan.draftPool).toEqual(w.offseasonPlan.draftPool);
  expect(n.offseasonPlan.draftViews.lottery.phase).toBe('done');
  expect(validateEconomySave(cold(n))).toBe('annual');
  expect(reduceAnnualDraftRequest(cold(n), request)).toMatchObject({ ok: true, replayed: true, world: n });
});

it('allows a migrated completed result to resume and hand off without joining or advancing the year', () => {
  const w = completed(); delete w.offseasonPlan.draftRules;
  const n = ok(act(cold(w), 'resume')), handed = ok(act(cold(n), 'handoff'));
  expect(handed.contractEconomy.cycle.stage).toBe('ready-for-spring');
  expect(handed.year).toBe(w.year);
  expect(handed.teams).toEqual(w.teams);
  expect(handed.offseasonPlan.draftResult).toEqual(w.offseasonPlan.draftResult);
  expect(validateEconomySave(cold(handed))).toBe('annual');
});

it('preserves handoff of an already completed pre-integration save lacking native prerequisite receipts', () => {
  let w = rookieFixture();
  expect(w.contractEconomy.clock.offseasonTurn).toBe(0);
  expect(w.contractEconomy.cycle.transitionReceipts).toEqual([]);
  expect(annualDraftStartIssue(w)).toMatch(/CPU契約整理/);
  for (const playerId of ['rookie', 'development']) w = ok(reduceRookieRequest(w, rookieRequest(w, { type: 'reserve', playerId })));
  w = ok(act(w, 'cpu-contracts'));
  const n = ok(act(cold(w), 'handoff'));
  expect(n.contractEconomy.cycle.stage).toBe('ready-for-spring');
  expect(n.offseasonPlan.draftResult).toEqual(w.offseasonPlan.draftResult);
  expect(validateEconomySave(cold(n))).toBe('annual');
});

it.each(['pool', 'assignments', 'log', 'done', 'result'])('preserves a legacy conference recorded only by %s', kind => {
  const w = draftFixture(); delete w.offseasonPlan.draftRules;
  if (kind === 'pool') w.offseasonPlan.draftPool[0] = { ...w.offseasonPlan.draftPool[0], _drafted: true, _r1winner: 0 };
  if (kind === 'assignments') w.offseasonPlan.draftViews = { draft: { drafted: { rookie: 0 } } };
  if (kind === 'log') w.offseasonPlan.draftViews = { draft: { log: [{ round: 2, team: 0, player: 'rookie' }], drafted: { rookie: 0 } } };
  if (kind === 'done') w.offseasonPlan.draftViews = { draft: { done: true } };
  if (kind === 'result') w.offseasonPlan.draftResult = { pool: w.offseasonPlan.draftPool, drafted: {} };
  const n = ok(act(cold(w), 'resume'));
  expect(n.offseasonPlan.draftPool).toEqual(w.offseasonPlan.draftPool);
  expect(n.offseasonPlan.draftRules).toBeUndefined();
  expect(validateEconomySave(cold(n))).toBe('annual');
});

it('rejects a later-round save with missing candidates instead of regenerating the class', () => {
  const w = laterRound(); delete w.offseasonPlan.draftPool; delete w.offseasonPlan.draftRules;
  refused(w, 'resume', /保存済み候補/);
});

it.each(['pick', 'end', 'auto'])('requires explicit legacy migration before direct %s progression', type => {
  let w = laterRound();
  w.offseasonPlan.draftViews.lottery = { phase: 'done' };
  w = ok(act(w, 'prepare'));
  refused(w, type, /会議を再開/);
});

it.each(['pick', 'end', 'auto'])('keeps the final-answer gate on direct migrated %s progression', type => {
  const w = laterRound();
  w.offseasonPlan.draftViews.lottery = { annualVersion: 1, phase: 'done' };
  w.contractEconomy.clock.offseasonTurn = 36;
  refused(w, type, /第37ターン/);
});
