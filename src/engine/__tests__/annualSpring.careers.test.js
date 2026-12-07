import { expect, it } from 'vitest';
import { departedSpring, findSpringPlayer, signSpringMarket, transact } from './fixtures/springCareers';
import { readySpringFixture } from './fixtures/springWorld';
import { reduceSpringTransitionRequest, springTransitionRequest } from '../annualSpring';
import { reduceEconomyCommand } from '../contractEconomy';
import { appendCareerEntryToPlayer, makeCareerEntry } from '../careerStats';

const spring=w=>{const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.ok,r.error).toBe(true);return r;};
it.each([['fa',0],['fa',1],['release',0],['release',1],['fa',null],['release',null],['dismissal',0],['dismissal',1]])(
  'archives %s -> %s at the previous club exactly once using formal transactions',(kind,destination)=>{
    const w=departedSpring({kind,destination}),source=destination===null?w.faPool[0]:w.contractEconomy.engine.acquisitions[0].player;
    const before=JSON.stringify(w),r=spring(w),p=findSpringPlayer(r.world);
    const expected=makeCareerEntry(source.stats,source.playoffStats,2026,0,w.teams[0].name);
    expect(p.recentCareerLog).toEqual([expected]);expect(p.careerLogSummary.totalHits).toBe(5);
    expect(p.careerLogSummary.totalPlateAppearances).toBe(20);
    expect(r.careerEntries.filter(c=>c.playerId==='v-0')).toEqual([{playerId:'v-0',careerEntry:expected}]);
    expect(p.stats.PA).toBe(0);expect(p.playoffStats.PA).toBe(0);expect(p.serviceYears).toBe(9);
    expect(JSON.stringify(w)).toBe(before);
    expect(spring(w).world).toEqual(r.world);
    expect(reduceSpringTransitionRequest(r.world,springTransitionRequest(w))).toMatchObject({ok:true,replayed:true,world:r.world});
    expect(r.world.contractEconomy.budgetPolicies).toEqual(w.contractEconomy.budgetPolicies);
  });
it('does not recount or replace a season already in compact history without an archive marker',()=>{
  const base=readySpringFixture(),old=base.teams[0].players[0],entry=makeCareerEntry(old.stats,old.playoffStats,2026,0,base.teams[0].name);
  const w=departedSpring({extra:Object.fromEntries(Object.entries(appendCareerEntryToPlayer(old,entry)).filter(([k])=>/Career|career/.test(k)))}),r=spring(w),p=findSpringPlayer(r.world);
  expect(p.recentCareerLog).toEqual([entry]);expect(p.careerLogSummary.totalHits).toBe(5);
  expect(r.careerEntries.some(c=>c.playerId==='v-0')).toBe(false);
});
it('uses the old development year even though join-fa resets ikuseiYears',()=>{
  const r=spring(departedSpring({kind:'release',development:true}));
  expect(findSpringPlayer(r.world)).toMatchObject({serviceYears:8,ikuseiYears:3,isIkusei:true});
});
it.each([[false,true],[true,false]])('refuses a next-year class change from %s to %s through formal renewal', (oldDevelopment,nextDevelopment)=>{
  let w=readySpringFixture({playerOverrides:{'v-0':{contractYearsLeft:1,serviceYears:8,ikuseiYears:2,isIkusei:oldDevelopment,育成:oldDevelopment}}});
  const p=w.teams[0].players[0];
  // Try a next-year class change through the formal API; it must refuse it.
  const {contract}=w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId===p.id);
  const proposal={id:'class-renewal',type:'sign',teamId:0,effectiveDate:'2027-02-01',
    contract:{...contract,contractId:'next-class',signedSeason:2026,startSeason:2027,endSeason:2027,termYears:1,agreementPhase:'offseason',purpose:'renewal',registrationType:nextDevelopment?'development':'controlled'}};
  const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,
    transaction:{id:'class-offer',type:'offer-renewal',contractId:p.contractId,proposal}});
  expect(r.ok).toBe(false);expect(r.world).toBe(w);
});
it('new foreign supply and rookies gain no invented prior season or service',()=>{
  const r=spring(readySpringFixture());
  for(const p of [...r.world.faPool,...r.world.teams[0].farm.filter(p=>['rookie','dev'].includes(p.id))]) {
    expect(p.recentCareerLog??[]).toEqual([]);expect(p.serviceYears??0).toBe(0);
    expect(r.careerEntries.some(c=>c.playerId===p.id)).toBe(false);
  }
});
it.each([false,true])('preserves an existing continuing season with archive marker=%s',marked=>{
  const w=readySpringFixture(),old=w.teams[0].players[0],entry=makeCareerEntry(old.stats,old.playoffStats,2026,0,w.teams[0].name);
  w.teams[0].players[0]={...appendCareerEntryToPlayer(old,entry),stats:{PA:999,H:222},...(marked?{faArchivedYear:2026}:{})};
  const r=spring(w),p=findSpringPlayer(r.world);
  expect(p.careerLogSummary.totalHits).toBe(5);expect(p.recentCareerLog).toEqual([entry]);
  expect(r.careerEntries.some(c=>c.playerId===p.id)).toBe(false);
});
it.each([false,true])('preserves a prior unsigned year when next spring rejoining=%s',async rejoin=>{
  const {fromAnnualState,toAnnualState}=await import('../contractEconomy');
  const {annualDraftRequest,reduceAnnualDraftRequest}=await import('../annualDraft');
  const {economyPolicy}=await import('./fixtures/economyWorld');
  const first=spring(departedSpring({kind:'release',destination:null}));
  let w=structuredClone(first.world);
  // Advance the synthetic calendar only; both yearly updates use the formal reducer.
  w={...w,offseasonPlan:{year:2027,myId:0,stage:'draft_review',resumeScreen:'draft_review',draftPool:[],draftResult:{pool:[],drafted:{}}},
    contractEconomy:{...w.contractEconomy,clock:{season:2027,phase:'offseason',date:'2027-12-01',offseasonTurn:37}}};
  w.contractEconomy.engine.spending.budgetSeason=2028;
  const policy=economyPolicy(w.teams,2027,500000),tail=rows=>rows.filter(r=>r.season===2035);
  w.contractEconomy.budgetPolicies.push(...tail(policy.budgetPolicies));
  w.contractEconomy.engine.spending.authorizations.push(...tail(policy.authorizations));
  w.contractEconomy.engine.rosterRequirements.push(...tail(policy.rosterRequirements));
  w=fromAnnualState(w,toAnnualState(w));
  for(const team of w.teams) for(const p of [...team.players,...team.farm]) if(p.contractYearsLeft===1)
    w=transact(w,{id:`expiry-2027-${p.id}`,type:'enter-market',teamId:team.id,playerId:p.id,contractId:p.contractId,reason:'expiry'});
  if(rejoin)w=signSpringMarket(w,'v-0',0);
  const handoff=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'handoff'}));expect(handoff.ok,handoff.error).toBe(true);
  const second=spring(handoff.world),p=findSpringPlayer(second.world);
  expect(p.serviceYears).toBe(9);expect(p.ikuseiYears).toBe(0);expect(p.age).toBe(29);
  expect(p.recentCareerLog).toEqual(findSpringPlayer(first.world).recentCareerLog);
  expect(p.careerLogSummary).toEqual(findSpringPlayer(first.world).careerLogSummary);
  expect(second.careerEntries.some(c=>c.playerId===p.id)).toBe(false);
});

it('never assigns an unknown old origin to the next employer',()=>{
  let w=readySpringFixture({faPool:[{id:'unknown-origin',name:'旧所属未記録',age:28,pos:'捕手',salary:1000,isFA:true,
    stats:{PA:20,H:5},playoffStats:{PA:4,H:2},faEnteredYear:2026,serviceYears:3}]});
  w=signSpringMarket(w,'unknown-origin',1);const r=spring(w),p=findSpringPlayer(r.world,'unknown-origin');
  expect(p.recentCareerLog).toHaveLength(1);expect(p.recentCareerLog[0].teamId).toBeUndefined();expect(p.recentCareerLog[0].teamName).toBe('');
  expect(p.recentCareerLog[0].stats.H).toBe(5);expect(p.serviceYears).toBe(4);
});
it('does not add a Japanese prior season for a newly supplied foreign signing',()=>{
  let w=readySpringFixture({faPool:[{id:'foreign-new',name:'新外国人',age:28,pos:'捕手',salary:1000,isFA:true,isForeign:true,stats:{},serviceYears:0}]});
  w=signSpringMarket(w,'foreign-new',1);const r=spring(w),p=findSpringPlayer(r.world,'foreign-new');
  expect(p.recentCareerLog??[]).toEqual([]);expect(p.serviceYears).toBe(0);
  expect(r.careerEntries.some(c=>c.playerId===p.id)).toBe(false);
});
