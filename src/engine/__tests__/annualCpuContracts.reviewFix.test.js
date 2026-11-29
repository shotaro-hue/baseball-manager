import { afterEach, expect, it, vi } from 'vitest';
import * as cycle from '../cpuRosterCycle';
import { allContinuingCpuWorld, committedPlanningWorld } from './fixtures/cpuCommittedWorld';
import { cpuContractsRequest } from '../annualCpuContracts';
import { quoteEconomyCommand, reduceEconomyCommand, toAnnualState } from '../contractEconomy';
import { applyAnnualTransaction, quoteAnnualTransaction } from '../annualTransactions';
import { quoteAnnualSpendingPlan } from '../annualSpending';
import { validateEconomySave } from '../economyPersistence';

afterEach(() => vi.restoreAllMocks());

it.each([['quote',quoteAnnualTransaction],['commit',applyAnnualTransaction]])('returns exact budget rows on an all-continuing CPU %s', (_, operation) => {
  const world = allContinuingCpuWorld(), state = toAnnualState(world), before = structuredClone(state);
  const result = operation(state,cpuContractsRequest(world).transaction);
  expect(result.ok,result.error).toBe(true);
  expect(result.rows).toEqual(quoteAnnualSpendingPlan(state.spending));
  expect(result.rows.find(r => r.teamId === 1 && r.season === 2027)).toMatchObject({ approvedManYen: 50000, remainingManYen: 49000 });
  if (result.state) {
    expect(result.rows).toEqual(quoteAnnualSpendingPlan(result.state.spending));
    expect(result.state.spending).toEqual(state.spending);
    expect(result.state.teams).toEqual(state.teams);
    expect(result.state.faPool).toEqual(state.faPool);
    expect(result.state.transactions.slice(0,-1)).toEqual(state.transactions);
    expect(result.state.transactions.at(-1).cpuContracts.rows).toMatchObject([{ playerId: 'b', outcome: 'continuing', transactionIds: [] }]);
  }
  expect(state).toEqual(before);
});

it('keeps quote, commit, cold restore and replay budgets equal without any new contract or expense', () => {
  const world = allContinuingCpuWorld(), before = structuredClone(world), request = cpuContractsRequest(world);
  const quote = quoteEconomyCommand(world,request), applied = reduceEconomyCommand(world,request);
  expect(quote.ok,quote.error).toBe(true); expect(applied.ok,applied.error).toBe(true);
  const restored = JSON.parse(JSON.stringify(applied.world));
  expect(validateEconomySave(restored)).toBe('annual');
  expect(quote.rows).toEqual(quoteAnnualSpendingPlan(toAnnualState(restored).spending));
  expect(restored.contractEconomy.engine.spending).toEqual(world.contractEconomy.engine.spending);
  expect(restored.teams).toEqual(world.teams); expect(restored.faPool).toEqual(world.faPool);
  expect(restored.contractEconomy.engine.transactions).toHaveLength(world.contractEconomy.engine.transactions.length+1);
  expect(reduceEconomyCommand(restored,request)).toMatchObject({ ok: true, replayed: true, world: restored });
  expect(quoteEconomyCommand(restored,request)).toMatchObject({ ok: true, replayed: true, rows: quote.rows });
  expect(world).toEqual(before);
});

it.each([false,true])('excludes a ledger-committed weak player from release and rookie reservations (legacy=%s)', legacy => {
  const world = JSON.parse(JSON.stringify(committedPlanningWorld({ legacy }))), before = structuredClone(world);
  expect(validateEconomySave(world)).toBe('annual');
  const planning = vi.spyOn(cycle,'planCpuRenewals');
  const result = reduceEconomyCommand(world,cpuContractsRequest(world));
  expect(result.ok,result.error).toBe(true);
  const index = planning.mock.calls.findIndex(([t]) => t.id === 1), plan = planning.mock.results[index].value;
  expect(plan.releaseIds).not.toContain('weak-1');
  expect(plan.replacements).toEqual([]); expect(plan.rookieReserve).toBe(0);
  expect(plan.decisions.find(r => r.id === 'weak-1')).toMatchObject({ action: 'retain', reason: 'ongoing-contract' });
  expect(plan.controlledBefore).toBe(65);
  expect(result.world.contractEconomy.engine.transactions.at(-1).cpuContracts.rows.find(r => r.playerId === 'weak-1').outcome).toBe('continuing');
  expect(world).toEqual(before);
  const restored = JSON.parse(JSON.stringify(result.world));
  expect(validateEconomySave(restored)).toBe('annual');
  expect(restored.contractEconomy.engine.spending).toEqual(result.world.contractEconomy.engine.spending);
  expect(reduceEconomyCommand(restored,cpuContractsRequest(world))).toMatchObject({ ok: true, replayed: true, world: restored });
});

it('counts the committed player in positional depth when evaluating another release', () => {
  const world = committedPlanningWorld({ depthCase: true }), planning = vi.spyOn(cycle,'planCpuRenewals');
  const result = reduceEconomyCommand(world,cpuContractsRequest(world));
  expect(result.ok,result.error).toBe(true);
  const index = planning.mock.calls.findIndex(([t]) => t.id === 1), plan = planning.mock.results[index].value;
  expect(plan.controlledBefore).toBe(65);
  expect(plan.releaseIds).toEqual(['uncommitted-weak']);
  expect(plan.decisions.find(r => r.id === 'uncommitted-weak')).toMatchObject({ action: 'release', retainedRoleCount: 2 });
  expect(plan.decisions.find(r => r.id === 'weak-1')).toMatchObject({ current: 35, future: 40, usage: { first: 0 } });
});

it('does not spend another renewal budget on a replacement for an already contracted player', () => {
  const world = committedPlanningWorld({ tightBudget: true });
  const result = reduceEconomyCommand(world,cpuContractsRequest(world));
  expect(result.ok,result.error).toBe(true);
  expect(result.world.contractEconomy.engine.transactions.at(-1).cpuContracts.rows.find(r => r.playerId === '1-pitcher-0').outcome).toBe('renewed');
});

it('leaves the observed replacement available for the other CPU club that actually needs it', () => {
  const world = committedPlanningWorld({ peer: true });
  const result = reduceEconomyCommand(world,cpuContractsRequest(world));
  expect(result.ok,result.error).toBe(true);
  expect(result.world.contractEconomy.engine.transactions.at(-1).cpuContracts.rows.find(r => r.playerId === 'weak-2').outcome).toBe('release');
});
