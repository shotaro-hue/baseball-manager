import { expect, it, vi } from 'vitest';
import * as departures from '../annualDepartures';
import { offerCpuMarket } from '../annualCpuMarket';
import { acquisitionFixture } from './fixtures/acquisitionWorld';
import { free } from './fixtures/cpuReinforcement';
import { fromAnnualState, toAnnualState } from '../contractEconomy';
import { acquisitionRequest, reduceCpuAcquisitionOffer, reduceCpuAcquisitionOffers } from '../acquisitionDecisions';
import { validateEconomySave } from '../economyPersistence';

function winter() {
  const world = acquisitionFixture({phase:'offseason',date:'2026-12-01'});
  world.faPool = ['先発','中継ぎ','抑え','捕手','遊撃手','外野手'].map((role,i) => free(`market-${i}`,role,90));
  return fromAnnualState(world,toAnnualState(world));
}

it('bounds full historical inspections in a multi-offer CPU round', () => {
  const world = winter(), before = structuredClone(world);
  const spy = vi.spyOn(departures,'inspectAnnualDepartures');
  let result, inspections;
  try { result = offerCpuMarket(world); inspections = spy.mock.calls.length; }
  finally { spy.mockRestore(); }
  expect(result.ok,result.error).toBe(true);
  expect(result.world.contractEconomy.decisions.length).toBeGreaterThanOrEqual(4);
  // Keep headroom for distinct initial/final admissions; prevent full history
  // reinspection at every layer of every unchanged-source CPU offer.
  expect(inspections).toBeLessThan(20);
  expect(world).toEqual(before);
});

it('matches sequential official CPU offers including exact terms, replies, receipts and budgets', () => {
  const world = winter(), before = structuredClone(world), result = offerCpuMarket(world);
  expect(result.ok,result.error).toBe(true);
  let sequential = structuredClone(world);
  for (const team of result.report.teams) for (const p of team.plan.proposals) {
    const r = reduceCpuAcquisitionOffer(sequential,acquisitionRequest(sequential,{type:'offer',teamId:team.teamId,
      playerId:p.contract.playerId,salary:p.contract.annualSalaryManYen,years:p.contract.termYears}),world.contractEconomy.revision);
    expect(r.ok,r.error).toBe(true); sequential = r.world;
  }
  sequential.contractEconomy.revision = world.contractEconomy.revision + 1;
  expect(JSON.stringify(result.world)).toBe(JSON.stringify(sequential));
  expect(world).toEqual(before);
  validateEconomySave(JSON.parse(JSON.stringify(result.world)));
});

it('rolls back the entire unpublished round when a later offer fails official admission', () => {
  const offer = {type:'offer',teamId:1,playerId:'market-0',salary:1000,years:2};
  for (const bad of [
    {...offer,teamId:0,playerId:'market-1'}, {...offer,playerId:'missing'},
    {...offer,playerId:'market-1',salary:100000000}, {...offer,playerId:'market-1',extra:true}, {...offer,years:1},
  ]) {
    const world = winter(), before = structuredClone(world);
    const result = reduceCpuAcquisitionOffers(world,[offer,bad]);
    expect(result.ok).toBe(false); expect(result.world).toBe(world);
    expect(world).toEqual(before);
    expect(Object.isFrozen(world.contractEconomy.engine.spending.ledger)).toBe(false);
  }
  const world = winter(), single = reduceCpuAcquisitionOffers(world,[offer]);
  const replayed = reduceCpuAcquisitionOffers(world,[offer,offer]);
  expect(single.ok,single.error).toBe(true); expect(replayed).toEqual(single);
  const overflow = winter(); overflow.contractEconomy.revision = Number.MAX_SAFE_INTEGER - 1;
  const result = reduceCpuAcquisitionOffers(overflow,[offer,{...offer,playerId:'market-1'}]);
  expect(result).toMatchObject({ok:false,world:overflow});
});

it('preserves legacy terms and mutable metadata, and rechecks cold and changed source data', () => {
  const world = winter(), spending = world.contractEconomy.engine.spending;
  spending.ledger.records[0].legacyObservation = {text:'raw record'};
  spending.ledger.records[0].contract.legacyTerms = ['unknown',1];
  const recordJson = JSON.stringify(spending.ledger.records[0]), before = structuredClone(world);
  const result = offerCpuMarket(world);
  expect(result.ok,result.error).toBe(true); expect(world).toEqual(before);
  expect(JSON.stringify(result.world.contractEconomy.engine.spending.ledger.records[0])).toBe(recordJson);
  const next = result.world.contractEconomy.engine.spending;
  for (const field of ['authorizations','oneOffCosts','reservations','resolvedReservations']) {
    expect(() => {next[field].push(null); next[field].pop();}).not.toThrow();
  }
  const cold = JSON.parse(JSON.stringify(result.world));
  cold.contractEconomy.engine.spending.ledger.records[0].contract.annualSalaryManYen++;
  expect(() => validateEconomySave(cold)).toThrow();
  const action = {type:'offer',teamId:1,playerId:'market-0',salary:1000,years:2};
  expect(reduceCpuAcquisitionOffers(cold,[action])).toMatchObject({ok:false,world:cold});
  next.authorizations[0].approvedManYen++;
  expect(() => validateEconomySave(result.world)).toThrow();
  expect(reduceCpuAcquisitionOffers(result.world,[action])).toMatchObject({ok:false,world:result.world});
});
