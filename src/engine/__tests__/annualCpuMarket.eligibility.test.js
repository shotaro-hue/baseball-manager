import { expect, it } from 'vitest';
import { acquisitionFixture } from './fixtures/acquisitionWorld';
import { free } from './fixtures/cpuReinforcement';
import { fromAnnualState, toAnnualState, reduceEconomyCommand } from '../contractEconomy';
import { cpuContractsRequest } from '../annualCpuContracts';
import { advanceOffseasonTurn, offseasonTurnRequest } from '../economyDecisions';
import { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer } from '../acquisitionDecisions';
import { evaluateCpuReinforcements } from '../annualCpuReinforcement';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';

const good = r => { expect(r.ok, r.error).toBe(true); validateEconomySave(r.world); return r.world; };
const cold = w => JSON.parse(JSON.stringify(w));
function legacyFa(rank, originTeamId) {
  return free('old-fa', '先発', 95, { entryType: '高卒', daysOnActiveRoster: 1300,
    marketEntry: { id: 'old-declaration', kind: 'domestic-fa', enteredDate: '2026-12-01', originTeamId, compensationRank: rank } });
}
function prepared(pool) {
  let w = acquisitionFixture({ phase: 'offseason', date: '2026-12-01' });
  w.faPool = pool;
  w = fromAnnualState(w, toAnnualState(w));
  return good(reduceEconomyCommand(w, cpuContractsRequest(w)));
}

it.each(['A', 'B'])('advances actual CPU turns past a save-valid legacy %s FA lacking compensation basis, including the origin club', rank => {
  for (const originTeamId of [1, 0]) {
    const w = prepared([legacyFa(rank, originTeamId)]), before = cold(w);
    validateEconomySave(cold(w));
    // The existing human and CPU decision entry points must keep rejecting it.
    for (const teamId of [0, 1]) {
      const r = (teamId === 0 ? reduceAcquisitionRequest : reduceCpuAcquisitionOffer)(w,
        acquisitionRequest(w, { type: 'offer', playerId: 'old-fa', salary: 1000, years: 1, ...(teamId ? { teamId } : {}) }));
      expect(r).toMatchObject({ ok: false, world: w });
      expect(r.error).toContain('FA補償の根拠が未記録');
    }
    const r = advanceOffseasonTurn(cold(w), offseasonTurnRequest(w)), next = good(r);
    expect(next.contractEconomy.clock.offseasonTurn).toBe(1);
    expect(next.contractEconomy.revision).toBe(w.contractEconomy.revision + 1);
    expect(next.contractEconomy.decisions).toHaveLength(0);
    expect(r.marketReport.teams[0].candidates[0]).toMatchObject({ status: 'constrained', reasons: ['compensation-basis-missing'] });
    expect(next.faPool).toEqual(w.faPool);
    expect(next.faPool[0].marketEntry).not.toHaveProperty('compensationBasis');
    expect(economyOverwriteIssue(w, next)).toBeNull();
    expect(w).toEqual(before);
  }
});

it('continues valid bidding in a mixed legacy market on turn30 and finishes by37 after cold restoration', () => {
  let w = prepared([legacyFa('A', 1), free('zero', '先発', 99, { salary: 0 }), free('normal', '捕手', 90)]);
  w.contractEconomy.clock.offseasonTurn = 30;
  const human = cold(w.teams[0]), request = offseasonTurnRequest(w), before = cold(w);
  const first = advanceOffseasonTurn(w, request); w = good(first);
  expect(w.contractEconomy.clock.offseasonTurn).toBe(31);
  expect(w.contractEconomy.revision).toBe(before.contractEconomy.revision + 1);
  expect(first.marketReport.teams[0].candidates.find(c => c.playerId === 'old-fa').reasons).toContain('compensation-basis-missing');
  expect(first.marketReport.teams[0].candidates.find(c => c.playerId === 'zero').reasons).toContain('market-salary-missing');
  expect(w.contractEconomy.decisions.map(d => d.playerId)).toEqual(['normal']);
  const savedDecision = cold(w.contractEconomy.decisions[0]);
  const finish = source => {
    while (source.contractEconomy.clock.offseasonTurn < 37) {
      const next = good(advanceOffseasonTurn(source, offseasonTurnRequest(source)));
      expect(economyOverwriteIssue(source, next)).toBeNull();
      source = next;
    }
    return source;
  };
  const direct = finish(w), restored = finish(cold(w));
  expect(restored).toEqual(direct);
  expect(restored.contractEconomy.decisions[0]).toMatchObject({ ...savedDecision, status: 'accepted' });
  expect(restored.contractEconomy.engine.spending.reservations).toHaveLength(0);
  expect(restored.contractEconomy.engine.acquisitions.map(h => h.player.id)).toEqual(['normal']);
  expect(restored.teams[0]).toEqual(human);
});

it('does not hide invalid compensation metadata or invalid ownership during CPU turn evaluation', () => {
  const w = prepared([legacyFa('A', 1)]);
  for (const mutate of [
    n => { n.faPool[0].marketEntry.compensationBasis = { previousAnnualSalaryManYen: 0, exercise: 'first' }; },
    n => { n.faPool[0].id = n.teams[0].players[0].id; },
  ]) {
    const invalid = cold(w); mutate(invalid);
    expect(() => validateEconomySave(invalid)).toThrow();
    expect(advanceOffseasonTurn(invalid, offseasonTurnRequest(invalid))).toMatchObject({ ok: false, world: invalid });
  }
});

it('passes on an unavailable player-answer evaluation when a legacy CPU roster age is unrecorded', () => {
  const w = prepared([free('normal', '先発', 95)]);
  delete w.teams[1].players[0].age;
  validateEconomySave(cold(w));
  const before = cold(w);
  const report = evaluateCpuReinforcements(toAnnualState(w), { humanTeamId: 0 });
  expect(report.ok, report.error).toBe(true);
  const r = advanceOffseasonTurn(w, offseasonTurnRequest(w)), next = good(r);
  expect(report.teams[0].candidates[0]).toMatchObject({ status: 'constrained', reasons: ['offer-evaluation-unavailable'] });
  expect(report.teams[0].plan.proposals).toHaveLength(0);
  expect(next.contractEconomy.clock.offseasonTurn).toBe(1);
  expect(next.contractEconomy.decisions).toHaveLength(0);
  expect(next.teams[1].players[0]).not.toHaveProperty('age');
  expect(w).toEqual(before);
});
