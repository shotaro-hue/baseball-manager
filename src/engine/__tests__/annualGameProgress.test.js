import { beforeAll, expect, it } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { annualGameRequest, produceAnnualGames } from '../annualGameProgress';
import { matchHistoryForSave } from '../matchHistory';
let realWorld;
beforeAll(()=>{realWorld=initialWorld(20261129);});
const freshWorld=()=>structuredClone(realWorld);
const play = (w,count) => produceAnnualGames({ snapshot:w, request:annualGameRequest(w,count), archiveRunId:'test-run' });
it('plays real rosters as one candidate without mutating the base', () => {
 const w=freshWorld(),before=structuredClone(w),r=play(w,1);
 expect(w).toEqual(before);expect(r.nextState.gameDay).toBe(2);
 expect(r.nextState.teams.every(t=>t.wins+t.losses+t.draws===1)).toBe(true);
 expect(r.nextState.contractEconomy.revision).toBe(w.contractEconomy.revision+1);
 expect(r.nextState.farmCompetition.nextRound).toBe(2);
});
it('keeps retries and consecutive single rounds equal to one batch', () => {
 const w=freshWorld(),a=play(w,2),retry=play(w,2),single=play(play(w,1).nextState,1);
 expect(a).toEqual(retry);
 expect(a.nextState.teams).toEqual(single.nextState.teams);
 expect(matchHistoryForSave(a.nextState)).toEqual(matchHistoryForSave(single.nextState));
});

import { advanceAnnualGameDates, validateAnnualGameCandidate, annualGameCount, applyAnnualCpuTrade } from '../annualGameProgress';
import { acquisitionFixture } from './fixtures/acquisitionWorld';
import { acquisitionRequest, reduceAcquisitionRequest } from '../acquisitionDecisions';
import { renewalRequest, reduceRenewalRequest } from '../renewalDecisions';
import { validateEconomySave } from '../economyPersistence';
const success = r => {expect(r.ok,r.error).toBe(true);return r.world;};
it('visits off dates in order: July31 consent survives, August1 expires new acquisition and retains renewal', () => {
 let w=acquisitionFixture({date:'2026-07-28'});
 w=success(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'free',salary:10000,years:3})));
 w.schedule[2]={date:{month:8,day:3}};
 let r=advanceAnnualGameDates(w,{season:2026,phase:'season',date:'2026-08-03',offseasonTurn:0},2);
 expect(w.contractEconomy.decisions[0].dueDate).toBe('2026-07-31');
 expect(r.dates).toContain('2026-07-31');expect(r.dates).toContain('2026-08-01');
 expect(r.world.contractEconomy.decisions[0].status).toBe('accepted');
 expect(r.world.contractEconomy.decisions[0].resolvedClock.date).toBe(w.contractEconomy.decisions[0].dueDate);
 w=acquisitionFixture({date:'2026-07-31'});
 w=success(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'free',salary:10000,years:3})));
 w=success(reduceRenewalRequest(w,renewalRequest(w,{type:'offer',playerId:0,salary:12000,years:3})));
 w.schedule[2]={date:{month:8,day:3}};
 r=advanceAnnualGameDates(w,{season:2026,phase:'season',date:'2026-08-03',offseasonTurn:0},2);
 expect(r.world.contractEconomy.decisions.map(d=>d.status)).toEqual(['expired','accepted']);
 expect(r.world.contractEconomy.decisions[0].resolvedClock.date).toBe('2026-08-01');
 expect(r.world.contractEconomy.engine.spending.reservations).toHaveLength(0);
 expect(r.world.teams[0].players[0].salary).toBe(w.teams[0].players[0].salary);
 expect(r.world.teams[0].players[0].id).toBe(w.teams[0].players[0].id);
 // Scheduler is unpublished: the enclosing producer adds its single revision.
 r.world.contractEconomy.revision++;
 expect(validateEconomySave(r.world)).toBe('annual');
});
it('derives the special boundary from schedule, including after snapshot hydration drops the hint', () => {
 const w=freshWorld(), expected=w.allStarTriggerDay-2;
 delete w.allStarTriggerDay;
 expect(annualGameCount(w,143)).toBe(expected);
});
it('rejects corrupted scores, receipt, finances and stale starts', () => {
 const w=freshWorld(),r=play(w,1),request=annualGameRequest(w,1);
 for(const corrupt of [
  q=>{q.nextState.allTeamResultsMap[0][1].myScore=999;},
  q=>{q.nextState.contractEconomy.cycle.transitionReceipts=[];},
  q=>{q.nextState.teams[0].clubFinance.income.ticket++;},
  q=>{q.nextState.gameResultsMap[1].myScore++;},
  q=>{q.nextState.teams[0].players.find(p=>!p.isPitcher).stats.HR+=20;},
 ]) {const q=structuredClone(r);corrupt(q);expect(()=>validateAnnualGameCandidate(w,request,q)).toThrow();}
 expect(()=>produceAnnualGames({snapshot:r.nextState,request,archiveRunId:'retry'})).toThrow();
});
it('admits a real CPU exchange with receipts and history, and leaves refusals unchanged', () => {
 const w=freshWorld(),before=structuredClone(w),buyer=w.teams[1],seller=w.teams[2];
 const outgoing=[...buyer.players,...buyer.farm].filter(p=>!p.isIkusei),incoming=[...seller.players,...seller.farm].filter(p=>!p.isIkusei);
 let r,trade;
 for(const a of outgoing.slice(0,8)) {
  for(const b of incoming.filter(p=>p.isPitcher===a.isPitcher).slice(0,8)) {
   trade={buyerId:buyer.id,sellerId:seller.id,sellerGets:a,buyerGets:b};
   r=applyAnnualCpuTrade(w,trade,'fixture');if(r.ok)break;
  }
  if(r?.ok)break;
 }
 expect(r?.ok,r?.error).toBe(true);expect(w).toEqual(before);
 expect(r.world.seasonHistory.transfers).toHaveLength(1);expect(r.world.news[0].type).toBe('trade');
 expect(r.world.teams.find(t=>t.id===buyer.id).history).toHaveLength(1);
 expect(r.world.contractEconomy.engine.transactions.at(-1).signature).toContain('trade');
 expect(validateEconomySave(r.world)).toBe('annual');
 const bad=applyAnnualCpuTrade(w,{...trade,buyerGets:{id:'missing'}},'reject');
 expect(bad.ok).toBe(false);expect(bad.world).toBe(w);
 const late=structuredClone(w);late.schedule[1].date={month:8,day:1};late.contractEconomy.clock.date='2026-08-01';
 expect(applyAnnualCpuTrade(late,trade,'late').ok).toBe(false);
});
it('retains new game news after the news list is full', () => {
 const w=freshWorld();w.news=Array.from({length:50},(_,i)=>({id:`old-${i}`,type:'test'}));
 const r=play(w,1);
 expect(r.nextState.news).toHaveLength(50);expect(r.nextState.news[0].type).not.toBe('test');
});
it('rejects a formal starting world whose CPU standings disagree with the scheduled round',()=>{
 const w=freshWorld();w.teams[1].wins++;
 expect(()=>annualGameCount(w,1)).toThrow(/全球団.*進行位置/);
});
