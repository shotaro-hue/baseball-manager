import { expect, it, vi } from 'vitest';
import * as departures from '../annualDepartures';
import { advanceEconomyDecisions } from '../economyDecisions';
import { acquisitionFixture, acquisitionClock as at } from './fixtures/acquisitionWorld';
import { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer, dueAcquisitionDecisions } from '../acquisitionDecisions';
import { renewalRequest, reduceRenewalRequest, dueRenewalDecisions } from '../renewalDecisions';
import { fromAnnualState, toAnnualState, createOffseasonReplyEconomyBatch, reduceEconomyCommand } from '../contractEconomy';
import { validateEconomySave } from '../economyPersistence';
import { applyContractLedgerAction } from '../contractLedger';
import { createSeasonContract } from '../seasonContract';

const good = r => { expect(r.ok,r.error).toBe(true); return r.world; };
const request = w => acquisitionRequest(w,{type:'resolve-due'});
function mixed() {
  let w = acquisitionFixture({phase:'offseason',date:'2026-12-01'});
  w.faPool = Array.from({length:6},(_,i) => ({...w.faPool[0],id:`market-${i}`,salary:1000,
    marketEntry:{...w.faPool[0].marketEntry,id:`listing-${i}`}}));
  w = good(reduceRenewalRequest(w,renewalRequest(w,{type:'offer',playerId:0,salary:12000,years:1})));
  for (const p of w.faPool) w = good(reduceCpuAcquisitionOffer(w,acquisitionRequest(w,
    {type:'offer',teamId:1,playerId:p.id,salary:1000,years:1})));
  return at(w,'2026-12-01',4);
}
// Independent public reducers retain the old full admission path. Preserve the
// existing per-group and final publication revisions when comparing results.
function sequential(w) {
  let next = w;
  for (const [reduce,envelope,due] of [[reduceRenewalRequest,renewalRequest,dueRenewalDecisions],
    [reduceAcquisitionRequest,acquisitionRequest,dueAcquisitionDecisions]]) {
    if (due(next).length) next = good(reduce(next,envelope(next,{type:'resolve-due'})));
  }
  return next === w ? w : {...next,contractEconomy:{...next.contractEconomy,revision:w.contractEconomy.revision+1}};
}

it('bounds full historical inspections during a mixed offseason reply batch', () => {
  const w = mixed(), before = structuredClone(w), spy = vi.spyOn(departures,'inspectAnnualDepartures');
  let r, inspections;
  try { r = advanceEconomyDecisions(w,request(w)); inspections = spy.mock.calls.length; }
  finally { spy.mockRestore(); }
  expect(r.ok,r.error).toBe(true);
  expect(r.world.contractEconomy.decisions.every(d=>d.status==='accepted')).toBe(true);
  expect(inspections).toBeLessThan(30);
  expect(w).toEqual(before);
});

it('matches separate native reducers byte for byte, including cold/raw evidence and mutable metadata', () => {
  const w = JSON.parse(JSON.stringify(mixed()));
  w.contractEconomy.engine.spending.ledger.records[0].legacyObservation = {text:'keep raw'};
  w.contractEconomy.engine.spending.ledger.records[0].contract.legacyTerms = ['unknown',1];
  const before = structuredClone(w), expected = sequential(structuredClone(w));
  const r = advanceEconomyDecisions(w,request(w)); expect(r.ok,r.error).toBe(true);
  expect(JSON.stringify(r.world)).toBe(JSON.stringify(expected));
  expect(w).toEqual(before); expect(Object.isFrozen(w.contractEconomy.engine.spending.ledger)).toBe(false);
  for (const field of ['authorizations','oneOffCosts','reservations','resolvedReservations']) {
    expect(()=>{r.world.contractEconomy.engine.spending[field].push(null);r.world.contractEconomy.engine.spending[field].pop();}).not.toThrow();
  }
  validateEconomySave(JSON.parse(JSON.stringify(r.world)));
  expect(advanceEconomyDecisions(r.world,request(w))).toMatchObject({ok:true,world:r.world,replayed:true});
  expect(advanceEconomyDecisions(w,{...request(w),baseRevision:w.contractEconomy.revision-1})).toMatchObject({ok:false,world:w});
});

it('keeps held-only replies as an unchanged acknowledgement', () => {
  let w = acquisitionFixture({phase:'offseason',date:'2026-12-01'});
  w = good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'free',salary:10000,years:1})));
  const due = w.contractEconomy.decisions[0].dueTurn;
  w = at(w,'2026-12-01',1);
  w = good(reduceCpuAcquisitionOffer(w,acquisitionRequest(w,{type:'offer',teamId:1,playerId:'free',salary:10000,years:3})));
  w = at(w,'2026-12-01',due);
  expect(w.contractEconomy.decisions[1].dueTurn).toBeGreaterThan(due);
  const r = advanceEconomyDecisions(w,request(w));
  expect(r).toMatchObject({ok:true,replayed:true}); expect(r.world).toBe(w);
});

it.each(['removed','budget'])('preserves invalidation and same-ID cancellation after %s changes', change => {
  let w = acquisitionFixture({phase:'offseason',date:'2026-12-01'});
  w = good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'free',salary:10000,years:1})));
  w = at(w,'2026-12-01',4);
  if (change === 'removed') w.faPool = [];
  else w.contractEconomy.engine.spending.oneOffCosts.push({id:'cost',teamId:0,season:2027,kind:'scouting',amountManYen:45000});
  w = fromAnnualState(w,toAnnualState(w));
  const before = structuredClone(w), expected = sequential(structuredClone(w)), r = advanceEconomyDecisions(w,request(w));
  expect(r.ok,r.error).toBe(true); expect(r.world.contractEconomy.decisions[0].status).toBe('invalidated');
  expect(JSON.stringify(r.world)).toBe(JSON.stringify(expected)); expect(w).toEqual(before);
});

it('keeps competition, lost evidence and all promise clocks identical to separate reducers', () => {
  let w = mixed();
  w = good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'market-0',salary:1000,years:1})));
  w = at(w,'2026-12-01',7);
  const expected = sequential(structuredClone(w)), r = advanceEconomyDecisions(w,request(w));
  expect(r.ok,r.error).toBe(true); expect(JSON.stringify(r.world)).toBe(JSON.stringify(expected));
  expect(r.world.contractEconomy.decisions.filter(d=>d.playerId==='market-0').map(d=>d.status).sort()).toEqual(['accepted','lost']);
  validateEconomySave(r.world);
});

it.each(['revision','projection'])('does not adopt a prepared acceptance when %s fails before cancellation', failure => {
  const w = JSON.parse(JSON.stringify(mixed())), before = structuredClone(w);
  const batch = createOffseasonReplyEconomyBatch(w), d = w.contractEconomy.decisions.find(d=>d.kind==='human-renewal');
  const id = 'same-reply-id', accept = {id,type:'accept-renewal',proposalId:d.proposalId,contractId:d.contractId};
  const bad = failure === 'revision' ? {...w,contractEconomy:{...w.contractEconomy,revision:Number.MAX_SAFE_INTEGER}}
    : {...w,get offseasonPlan(){throw Error('projection-fault');}};
  const rejected = batch.apply(bad,accept);
  expect(rejected.ok).toBe(false); expect(rejected.world).toBe(bad);
  const cancel = {id,type:'cancel-renewal',proposalId:d.proposalId};
  const expected = reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:cancel});
  expect(expected.ok,expected.error).toBe(true);
  const cancelled = batch.apply(w,cancel); expect(cancelled.ok,cancelled.error).toBe(true);
  const result = batch.finish(cancelled.world);
  expect(JSON.stringify(result)).toBe(JSON.stringify(expected.world));
  expect(result.contractEconomy.engine.spending.ledger.records).toHaveLength(w.contractEconomy.engine.spending.ledger.records.length);
  expect(result.contractEconomy.engine.transactions.filter(t=>t.id===id)).toHaveLength(1);
  expect(w).toEqual(before);
});

it('preserves child revision overflow rejection even when one published revision would fit', () => {
  const w = mixed(); w.contractEconomy.revision = Number.MAX_SAFE_INTEGER - 1;
  const before = structuredClone(w), r = advanceEconomyDecisions(w,request(w));
  expect(r.ok).toBe(false); expect(r.world).toBe(w); expect(w).toEqual(before);
});

it('rechecks future intake capacity after each acceptance and cancels the next failed bid', () => {
  let w = acquisitionFixture({phase:'offseason',date:'2026-12-01'});
  for (let i=0;i<68;i++) {
    const id = `extra-${i}`;
    w.teams[0].farm.push({id,name:id,pos:'一塁手',salary:420});
    w.contractEconomy.engine.spending.ledger = applyContractLedgerAction(w.contractEconomy.engine.spending.ledger,
      {id:`initial-${id}`,type:'sign',teamId:0,effectiveDate:'2026-02-01',contract:createSeasonContract({contractId:`contract-${id}`,playerId:id,
        signedSeason:2026,agreementPhase:'preseason',purpose:'acquisition',termYears:1,annualSalaryManYen:420,guaranteed:true,registrationType:'controlled'})});
  }
  w.faPool.push({...w.faPool[0],id:'second',marketEntry:{...w.faPool[0].marketEntry,id:'second-listing'}});
  w = fromAnnualState(w,toAnnualState(w));
  for (const playerId of ['free','second']) w = good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId,salary:10000,years:1})));
  w = at(w,'2026-12-01',4);
  const expected = sequential(structuredClone(w)), r = advanceEconomyDecisions(w,request(w));
  expect(r.ok,r.error).toBe(true); expect(JSON.stringify(r.world)).toBe(JSON.stringify(expected));
  expect(r.world.contractEconomy.decisions.map(d=>d.status)).toEqual(['accepted','invalidated']);
  expect(r.world.contractEconomy.engine.acquisitions).toHaveLength(1);
  validateEconomySave(r.world);
});
