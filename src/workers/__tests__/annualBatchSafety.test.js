import { it, expect, vi } from 'vitest';
import { createInitialTeams } from '../../engine/bootstrapTeams';
import { createAnnualNewGameWorld } from '../../engine/contractEconomy';
import { forecastInitialAnnualBudget, OPERATING_SURPLUS_BUDGET_SETTINGS } from '../../engine/annualBudgetForecast';
import { generateSeasonSchedule } from '../../engine/scheduleGen';
import { simulateSeasonBatch } from '../seasonBatchCore';
import { generateCpuOffer, generateCpuCpuTrade } from '../../engine/trade';
import { processCpuFaBids } from '../../engine/contract';
vi.mock('../../engine/simulation', () => ({ quickSimGame: () => ({ score: { my: 2, opp: 1 }, won: true, log: [], inningSummary: [] }) }));
vi.mock('../../engine/trade', async original => ({ ...await original(), generateCpuOffer: vi.fn(() => null), generateCpuCpuTrade: vi.fn(() => null) }));
vi.mock('../../engine/contract', async original => ({ ...await original(), processCpuFaBids: vi.fn((teams, _id, pool) => ({ updatedTeams: teams, remainingFaPool: pool })) }));
it('annual batch records receipts without a legacy wallet credit or unledgered CPU transactions', () => {
  const teams = createInitialTeams();
  const policy = forecastInitialAnnualBudget(teams, 2026, { ...OPERATING_SURPLUS_BUDGET_SETTINGS, supports: teams.map(t => ({ teamId: t.id, supportManYen: 0 })) }).quote;
  const w = createAnnualNewGameWorld({ teams, faPool: [{ id: 'foreign-test', name: 'Test', isForeign: true, salary: 1000 }], myId: 0, saveId: 'annual-batch', season: 2026, policy, randomRoot: { algorithmVersion: 1, seed: 'batch' } });
  w.schedule = generateSeasonSchedule(2026, teams);
  const before = structuredClone(w);
  // Trigger the legacy trade opportunity without mocking official results.
  vi.spyOn(Math, 'random').mockReturnValue(0.01);
  try {
    const next = simulateSeasonBatch({ snapshot: w, count: 1, autoManageMyTeam: true }).nextState;
    expect(next.teams.map(t => t.budget)).toEqual(w.teams.map(t => t.budget));
    expect(next.teams.every(t => t.clubFinance.postedRounds.length === 1)).toBe(true);
    expect(next.teams.every(t => t.wins + t.losses + t.draws === 1)).toBe(true);
    expect(next.contractEconomy).toEqual(w.contractEconomy);
    expect(next.faPool).toEqual(w.faPool);
    expect(generateCpuOffer).not.toHaveBeenCalled();
    expect(generateCpuCpuTrade).not.toHaveBeenCalled();
    expect(processCpuFaBids).not.toHaveBeenCalled();
    expect(w).toEqual(before);
  } finally { vi.restoreAllMocks(); }
});
