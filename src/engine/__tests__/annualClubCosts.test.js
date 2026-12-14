import { readySpringFixture } from './fixtures/springWorld';
import { reduceSpringTransitionRequest, springTransitionRequest } from '../annualSpring';
import { expect, it } from 'vitest';
import { economyFixture, freezeEconomy } from './fixtures/economyWorld';
import { reduceStadiumInvestment, stadiumInvestmentRequest } from '../annualClubCosts';
import { toAnnualState } from '../contractEconomy';
import { quoteAnnualSpendingPlan } from '../annualSpending';
import { stadiumUpgradeCosts, startClubFinance } from '../clubFinance';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';
const fixture = () => {
  const w = economyFixture();
  w.teams = w.teams.map(t => startClubFinance(t, w.year));
  w.contractEconomy.engine.spending.authorizations.forEach(a => { a.approvedManYen = 1000000; });
  w.contractEconomy.budgetPolicies.forEach(a => { a.approvedManYen = 1000000; });
  return w;
};
const row = w => quoteAnnualSpendingPlan(toAnnualState(w).spending).find(r => r.teamId === w.myId && r.season === w.year);
it('atomically books one investment, projects budget, preserves cash and replays the same request', () => {
  const w = fixture(), r = stadiumInvestmentRequest(w), cost = stadiumUpgradeCosts(w.teams[0])[0];
  freezeEconomy(w);
  const result = reduceStadiumInvestment(w, r);
  expect(result.ok, result.error).toBe(true);
  const next = result.world;
  expect(next.teams[0].stadiumLevel).toBe(1);
  expect(row(next).remainingManYen).toBe(row(w).remainingManYen - cost);
  expect(next.teams[0].revenue).toBe(w.teams[0].revenue);
  expect(validateEconomySave(next)).toBe('annual');
  expect(economyOverwriteIssue(w, next)).toBe(null);
  expect(reduceStadiumInvestment(next, r)).toMatchObject({ ok: true, replayed: true, world: next });
  expect(reduceStadiumInvestment(next, { ...r, level: 1 })).toMatchObject({ ok: false, world: next });
});
it.each([-1, 0.5, 3, '0'])('rejects invalid/maximum level %s with source intact', level => {
  const w = fixture(); w.teams[0].stadiumLevel = level;
  const before = structuredClone(w), result = reduceStadiumInvestment(w, stadiumInvestmentRequest(w));
  expect(result).toMatchObject({ ok: false, world: w }); expect(w).toEqual(before);
});
it('uses formal payroll/reservations instead of an inflated legacy budget', () => {
  const w = fixture(); w.teams[0].budget = 99999999;
  w.contractEconomy.engine.spending.authorizations.forEach(a => { a.approvedManYen = 1000; });
  w.contractEconomy.budgetPolicies.forEach(a => { a.approvedManYen = 1000; });
  expect(reduceStadiumInvestment(w, stadiumInvestmentRequest(w))).toMatchObject({ ok: false, world: w });
});
it('rejects cold tampering and an unreceipted level change', () => {
  const w = fixture(), result = reduceStadiumInvestment(w, stadiumInvestmentRequest(w));
  expect(result.ok, result.error).toBe(true);
  const tampered = structuredClone(result.world); tampered.teams[0].stadiumLevel++;
  expect(() => validateEconomySave(tampered)).toThrow();
  const free = structuredClone(w); free.teams[0].stadiumLevel = 1; free.contractEconomy.revision++;
  expect(economyOverwriteIssue(w, free)).toBe('economy_stadium_history_conflict');
  const missing = structuredClone(result.world); missing.contractEconomy.engine.spending.oneOffCosts = [];
  expect(() => validateEconomySave(missing)).toThrow();
});

it('retains the purchase price book when a compatible old annual club gains clubFinance', () => {
  const w = fixture(); delete w.teams[0].clubFinance;
  w.contractEconomy.engine.spending.authorizations.forEach(a => { a.approvedManYen = 50000000; });
  w.contractEconomy.budgetPolicies.forEach(a => { a.approvedManYen = 50000000; });
  const r = reduceStadiumInvestment(w, stadiumInvestmentRequest(w)); expect(r.ok, r.error).toBe(true);
  const next = structuredClone(r.world); next.teams = next.teams.map(t => startClubFinance(t, next.year));
  expect(validateEconomySave(next)).toBe('annual');
  expect(next.contractEconomy.engine.spending.oneOffCosts[0].amountManYen).toBe(5000000);
});

it('keeps the investment and historical cost across the official spring reducer and retry', () => {
  let w = readySpringFixture();
  w.teams = w.teams.map(t => startClubFinance(t, w.year));
  const r = reduceStadiumInvestment(w, stadiumInvestmentRequest(w)); expect(r.ok, r.error).toBe(true);
  const spring = reduceSpringTransitionRequest(r.world, springTransitionRequest(r.world));
  expect(spring.ok, spring.error).toBe(true);
  expect(spring.world.teams[0].stadiumLevel).toBe(1);
  expect(spring.world.contractEconomy.engine.spending.oneOffCosts).toEqual(r.world.contractEconomy.engine.spending.oneOffCosts);
  expect(reduceStadiumInvestment(spring.world, stadiumInvestmentRequest(w))).toMatchObject({ok:true,replayed:true});
  expect(validateEconomySave(JSON.parse(JSON.stringify(spring.world)))).toBe('annual');
});
