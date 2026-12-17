import { springFixture, readySpringFixture } from './fixtures/springWorld';
import { describe, it, expect } from 'vitest';
import { TEAM_DEFS } from '../../constants';
import { createAnnualNewGameWorld, fromAnnualState, toAnnualState } from '../contractEconomy';
import { economyPolicy } from './fixtures/economyWorld';
import { reduceRookieRequest, rookieRequest } from '../rookieContracts';
import { reduceAnnualDraftRequest, annualDraftRequest } from '../annualDraft';
import { reduceSpringTransitionRequest, springTransitionRequest, springTransitionIssue, validateSpringYearChange } from '../annualSpring';
import { validateEconomySave } from '../economyPersistence';

describe('official spring candidate',()=>{
  it('joins the old cohort once; archives old club stats, projects contracts and budgets, resets schedules',()=>{
    const w=readySpringFixture(), before=JSON.stringify(w), request=springTransitionRequest(w);
    const r=reduceSpringTransitionRequest(w,request);expect(r.error).toBeUndefined();expect(r.ok).toBe(true);
    expect(JSON.stringify(w)).toBe(before);
    const next=r.world;expect(next.year).toBe(2027);expect(next.gameDay).toBe(1);expect(validateEconomySave(next)).toBe('annual');
    expect(next.seasonHistory.annualOffseasons[0].plan).toEqual(w.offseasonPlan);
    const players=next.teams.flatMap(t=>[...t.players,...t.farm]);
    const rookie=players.find(p=>p.id==='rookie'),dev=players.find(p=>p.id==='dev'),v=players.find(p=>p.id==='v-0');
    expect(rookie.age).toBe(18);expect(rookie.recentCareerLog).toBeUndefined();expect(dev.isIkusei).toBe(true);
    expect(v.age).toBe(28);expect(v.contractYearsLeft).toBe(2);expect(v.stats.PA).toBe(0);
    expect(v.recentCareerLog.at(-1)).toMatchObject({year:2026,teamId:0});
    expect(next.contractEconomy.budgetPolicies).toEqual(w.contractEconomy.budgetPolicies);
    expect(next.contractEconomy.engine.spending.reservations).toHaveLength(0);
    expect(next.schedule).toHaveLength(146);expect(r.careerEntries).toHaveLength(12);
    expect(reduceSpringTransitionRequest(next,request)).toMatchObject({ok:true,replayed:true,world:next});
    expect(reduceSpringTransitionRequest(w,request).world).toEqual(next);
  });
  it('refuses undecided rookies, missing ready receipt, stale requests and native chronology bypass',()=>{
    const w=springFixture();expect(springTransitionIssue(w)).toMatch(/未判断/);
    const ready=readySpringFixture();
    expect(reduceSpringTransitionRequest(ready,{...springTransitionRequest(ready),baseRevision:0}).ok).toBe(false);
    ready.offseasonPlan.draftViews={lottery:{annualVersion:1}};
    expect(reduceSpringTransitionRequest(ready,springTransitionRequest(ready)).ok).toBe(false);
  });
  it('rejects a year mutation without the authorized boundary',()=>{
    const w=readySpringFixture();expect(()=>validateSpringYearChange(w,{...w,year:2027})).toThrow();
  });
  it('declined rookies never join',()=>{
    let w=springFixture();for(const playerId of ['rookie','dev'])w=reduceRookieRequest(w,rookieRequest(w,{type:'decline',playerId})).world;
    w=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'handoff'})).world;
    const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.error).toBeUndefined();
    expect(r.world.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>['rookie','dev'].includes(p.id))).toBe(false);
  });
});

it('joins FA and personnel with old-club history and preserves the transferred contract',async()=>{
 const {claim,protect,settle,run}=await import('./faPersonnelFixtures');
 let w=readySpringFixture();let s=toAnnualState(w);s=claim(s);s=protect(s,'bid',[]);s=run(s,settle([{proposalId:'bid',teamId:1,playerId:'v-0'}]));
 w=fromAnnualState(w,s);const move=structuredClone(w.contractEconomy.engine.faPersonnelMoves[0]),terms=structuredClone(w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId==='v-0').contract);
 const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.error).toBeUndefined();
 const next=r.world,moved=[...next.teams[1].players,...next.teams[1].farm].find(p=>p.id==='v-0');
 expect(moved.age).toBe(28);expect(moved.recentCareerLog.at(-1)).toMatchObject({teamId:0,year:2026,stats:{PA:20,H:5},playoffStats:{PA:4,H:2}});
 expect(moved.careerLogSummary).toMatchObject({totalPlateAppearances:20,totalHits:5});
 expect(r.careerEntries.filter(c=>c.playerId==='v-0')).toEqual([{playerId:'v-0',careerEntry:moved.recentCareerLog.at(-1)}]);
 expect(next.contractEconomy.engine.faPersonnelMoves[0].player).toEqual(move.player);
 expect(next.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId==='v-0').contract).toEqual(terms);
 expect(next.contractEconomy.engine.acquisitions[0].joinedDate).toBe('2027-02-01');
 expect(next.teams.flatMap(t=>[...t.players,...t.farm]).filter(p=>p.id==='fa-bid')).toHaveLength(1);
 expect(next.faPool.some(p=>p.id==='fa-bid')).toBe(false);
 expect(reduceSpringTransitionRequest(next,springTransitionRequest(w))).toMatchObject({ok:true,replayed:true});
});

it('keeps unsigned service counters and binds all market career patches to its receipt',()=>{
 let w=readySpringFixture();w.faPool=[{id:'unsigned',name:'旧未契約',age:30,pos:'捕手',salary:600,isFA:true,serviceYears:5,faEnteredYear:2025}];
 w=fromAnnualState(w,toAnnualState(w));const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.error).toBeUndefined();
 expect(r.world.faPool[0]).toMatchObject({age:31,serviceYears:5});expect(r.world.contractEconomy.cycle.transitionReceipts.at(-1).careerEntries).toBe(r.careerEntries.length);
});

it('admits the 70th controlled rookie and development rookie without double-counting old assignments',()=>{
 const w=readySpringFixture({count:69}),r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.error).toBeUndefined();
 const mine=r.world.teams[0],players=[...mine.players,...mine.farm];expect(players.filter(p=>!p.isIkusei)).toHaveLength(70);expect(players.filter(p=>p.isIkusei)).toHaveLength(1);
 expect(()=>springFixture({count:70})).toThrow();
});
it('rejects corrupt or duplicated annual receipts after cold-style serialization',()=>{
 const w=readySpringFixture(),r=reduceSpringTransitionRequest(w,springTransitionRequest(w));let next=JSON.parse(JSON.stringify(r.world));
 next.contractEconomy.cycle.transitionReceipts[0].joinIds.push('missing');expect(()=>validateEconomySave(next)).toThrow();
});

it('binds the archived cohort to the actual previous world at the year boundary',async()=>{
 const {annualDraftProof}=await import('../annualDraftEvidence');const {economyOverwriteIssue}=await import('../economyPersistence');
 const w=readySpringFixture(),next=structuredClone(reduceSpringTransitionRequest(w,springTransitionRequest(w)).world);
 const archive=next.seasonHistory.annualOffseasons[0];archive.plan.draftResult.pool=archive.plan.draftResult.pool.filter(p=>p.id!=='dev');archive.plan.draftPool=archive.plan.draftPool.filter(p=>p.id!=='dev');
 next.contractEconomy.cycle.transitionReceipts[0].draftProof=annualDraftProof({...next,year:2026,offseasonPlan:archive.plan});
 expect(economyOverwriteIssue(w,next)).toBe('economy_spring_transition_invalid');
});

it('starts a native initial preseason through the same saved season-start boundary',async()=>{
 const {initialWorld}=await import('../../../scripts/annual-played/path');
 const {reduceStartAnnualSeasonRequest,springTransitionRequest}=await import('../annualSpring');
 const {annualGameCount}=await import('../annualGameProgress');
 const w=initialWorld(20261129,{preseason:true}),request={...springTransitionRequest(w),goal:'cs'};
 expect(()=>annualGameCount(w,1)).toThrow();
 const result=reduceStartAnnualSeasonRequest(w,request);expect(result.ok,result.error).toBe(true);
 expect(result.world.contractEconomy.cycle.transitionReceipts).toHaveLength(1);
 expect(annualGameCount(result.world,1)).toBe(1);
 expect(reduceStartAnnualSeasonRequest(result.world,request)).toMatchObject({ok:true,replayed:true});
 expect(validateEconomySave(structuredClone(result.world))).toBe('annual');
 for(const alter of [x=>{x.contractEconomy.migration.observedSeason--;},x=>{x.gameDay=2;},x=>{x.contractEconomy.cycle.stage='playing';},x=>{x.offseasonPlan={stage:'new_season'};},x=>{x.allStarDone=true;},x=>{x.allStarResult={};},x=>{x.allTeamBoxScoresMap={0:{1:{}}};},x=>{delete x.teams[0].wins;}]){
  const n=structuredClone(w);alter(n);expect(reduceStartAnnualSeasonRequest(n,{...springTransitionRequest(n),goal:'cs'}).ok).toBe(false);
 }
});
