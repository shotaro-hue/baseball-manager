import { it, expect } from 'vitest';
import { offerCpuMarket } from '../annualCpuMarket';
import { acquisitionFixture, acquisitionClock as at } from './fixtures/acquisitionWorld';
import { fromAnnualState, toAnnualState } from '../contractEconomy';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';
import { advanceOffseasonTurn, offseasonTurnRequest } from '../economyDecisions';
import { acquisitionRequest, reduceCpuAcquisitionOffer } from '../acquisitionDecisions';
import { player } from './fixtures/cpuReinforcement';
import { gameStateReducer, G } from '../../hooks/gameStateReducer';
const winter=()=>{
 let w=acquisitionFixture({phase:'offseason',date:'2026-12-01'});
 Object.assign(w.faPool[0], player('free','先発',85,{salary:1000,isFA:true}));
 return fromAnnualState(w,toAnnualState(w));
};
const good=r=>{expect(r.ok,r.error).toBe(true);validateEconomySave(r.world);return r.world;};
it('connects CPU evaluation plan to official offers, keeps human untouched, bounds repeated offers',()=>{
 const w=winter(), h=good(offerCpuMarket(w));
 expect(h.contractEconomy.revision).toBe(w.contractEconomy.revision+1);
 expect(h.contractEconomy.decisions).toHaveLength(1);expect(h.contractEconomy.decisions[0].teamId).toBe(1);
 expect(h.contractEconomy.engine.spending.reservations).toHaveLength(1);
 expect(h.teams[0]).toEqual(w.teams[0]);expect(h.mailbox).toEqual(w.mailbox);
 expect(good(offerCpuMarket(h))).toBe(h);
});
it('empty market, no-upgrade and after turn30 all finish without forced acquisitions',()=>{
 for(const change of [w=>{w.faPool=[];},w=>{Object.assign(w.faPool[0],player('free','先発',5,{salary:1000}));},w=>{w.contractEconomy.clock.offseasonTurn=31;}]){
  const w=winter();change(w);expect(good(offerCpuMarket(w))).toBe(w);
 }
});
it('reassesses formal budget and does not finance a rejected bid',()=>{
 const w=winter();
 for(const a of w.contractEconomy.engine.spending.authorizations.filter(a=>a.teamId===1))a.approvedManYen=0;
 for(const a of w.contractEconomy.budgetPolicies.filter(a=>a.teamId===1))a.approvedManYen=0;
 const n=fromAnnualState(w,toAnnualState(w)),r=good(offerCpuMarket(n));
 expect(r.contractEconomy.decisions).toHaveLength(0);expect(r.contractEconomy.engine.spending.reservations).toHaveLength(0);
});
it('old annual turns without CPU contract preparation preserve their behavior',()=>{
 const w=winter(),r=good(advanceOffseasonTurn(w,offseasonTurnRequest(w)));
 expect(r.contractEconomy.decisions).toHaveLength(0);expect(r.contractEconomy.clock.offseasonTurn).toBe(1);
});

it('eleven CPUs bid on a shared player through actual contract preparation and turns, signing at most once',async()=>{
 const { createAnnualNewGameWorld,reduceEconomyCommand }=await import('../contractEconomy');
 const { economyPolicy }=await import('./fixtures/economyWorld');
 const { cpuContractsRequest }=await import('../annualCpuContracts');
 const teams=Array.from({length:12},(_,id)=>({id,name:`club${id}`,league:id<6?'C':'P',wins:70,losses:73,players:[player(`own${id}`,'一塁手',60,{contractYearsLeft:3})],farm:[]}));
 const policy=economyPolicy(teams,2026,1000000);
 for(const key of ['authorizations','rosterRequirements','budgetPolicies'])policy[key].push(...policy[key].filter(a=>a.season===2033).map(a=>({...a,season:2034})));
 let w=createAnnualNewGameWorld({teams,faPool:[player('star','先発',85,{salary:1000})],myId:0,saveId:'twelve-market',season:2026,policy,randomRoot:{algorithmVersion:1,seed:'market-seed'}});
 w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:0};w.contractEconomy.engine.spending.budgetSeason=2027;
 w=fromAnnualState(w,toAnnualState(w));w=good(reduceEconomyCommand(w,cpuContractsRequest(w)));
 const old=w;w=good(advanceOffseasonTurn(w,offseasonTurnRequest(w)));
 expect.soft(w.contractEconomy.revision).toBe(old.contractEconomy.revision+1);
 const adopted=gameStateReducer(old,{type:G.APPLY_ECONOMY_WORLD,world:w,expected:offseasonTurnRequest(old)});
 expect(adopted.contractEconomy===w.contractEconomy).toBe(true);
 expect(w.contractEconomy.decisions).toHaveLength(11);expect(w.contractEconomy.engine.spending.reservations).toHaveLength(11);
 expect(w.contractEconomy.decisions.every(d=>d.request.baseRevision===old.contractEconomy.revision)).toBe(true);
 expect(new Set(w.contractEconomy.decisions.map(d=>d.proposalId)).size).toBe(11);
 expect(economyOverwriteIssue(old,w)).toBeNull();
 expect(w.mailbox).toEqual(old.mailbox);
 w=JSON.parse(JSON.stringify(w));
 while(w.contractEconomy.clock.offseasonTurn<37)w=good(advanceOffseasonTurn(w,offseasonTurnRequest(w)));
 expect(w.contractEconomy.decisions.filter(d=>d.status==='accepted')).toHaveLength(1);
 expect(w.contractEconomy.decisions.filter(d=>d.status==='lost')).toHaveLength(10);
 expect(w.contractEconomy.engine.acquisitions).toHaveLength(1);expect(w.contractEconomy.engine.spending.reservations).toHaveLength(0);
 expect(w.contractEconomy.decisions.some(d=>d.teamId===0)).toBe(false);
 expect(advanceOffseasonTurn(w,offseasonTurnRequest(w))).toMatchObject({ok:false,world:w});
});
it('keeps batch identities at the root only after validating the latest CPU request',()=>{
 const w=winter(),root=w.contractEconomy.revision;
 w.faPool.push({...w.faPool[0],id:'second',marketEntry:{...w.faPool[0].marketEntry,id:'second-entry'}});
 const action=playerId=>({type:'offer',teamId:1,playerId,salary:10000,years:1});
 const first=acquisitionRequest(w,action('free'));
 let h=good(reduceCpuAcquisitionOffer(w,first,root));
 const second=acquisitionRequest(h,action('second'));
 h=good(reduceCpuAcquisitionOffer(h,second,root));
 expect(h.contractEconomy.decisions.map(d=>d.request.baseRevision)).toEqual([root,root]);
 expect(new Set(h.contractEconomy.decisions.map(d=>d.proposalId)).size).toBe(2);
 const latest=acquisitionRequest(h,action('free'));
 for(const request of [first,second])expect(reduceCpuAcquisitionOffer(h,request,root)).toMatchObject({ok:false,world:h});
 expect(reduceCpuAcquisitionOffer(h,{...latest,action:{...latest.action,salary:11000}},root)).toMatchObject({ok:false,world:h});
 for(const revision of [-1,0.5,h.contractEconomy.revision+1])expect(reduceCpuAcquisitionOffer(h,latest,revision)).toMatchObject({ok:false,world:h});
 expect(reduceCpuAcquisitionOffer(h,latest,root)).toMatchObject({ok:true,world:h,replayed:true});
 expect(reduceCpuAcquisitionOffer(h,first)).toMatchObject({ok:true,world:h,replayed:true});
 expect(reduceCpuAcquisitionOffer(h,{...first,action:{...first.action,salary:11000}})).toMatchObject({ok:false,world:h});
 expect(reduceCpuAcquisitionOffer(h,second)).toMatchObject({ok:false,world:h});
 const published={...h,contractEconomy:{...h.contractEconomy,revision:root+1}};
 validateEconomySave(JSON.parse(JSON.stringify(published)));
});
it('retains old sequential CPU request revisions, saved evaluations and due clocks after cold turns',()=>{
 let w=winter();
 w.faPool.push({...w.faPool[0],id:'second',marketEntry:{...w.faPool[0].marketEntry,id:'second-entry'}});
 for(const playerId of ['free','second'])w=good(reduceCpuAcquisitionOffer(w,acquisitionRequest(w,{type:'offer',teamId:1,playerId,salary:10000,years:1})));
 expect(w.contractEconomy.decisions.map(d=>d.request.baseRevision)).toEqual([0,1]);
 const cold=JSON.parse(JSON.stringify(w)),next=good(advanceOffseasonTurn(cold,offseasonTurnRequest(cold)));
 expect(next.contractEconomy.revision).toBe(cold.contractEconomy.revision+1);
 expect(next.contractEconomy.decisions).toEqual(cold.contractEconomy.decisions);
 expect(economyOverwriteIssue(cold,next)).toBeNull();
});
it('falls back to one year when only the second year is unaffordable',()=>{
 const w=winter();
 for(const a of w.contractEconomy.engine.spending.authorizations.filter(a=>a.teamId===1&&a.season===2028))a.approvedManYen=0;
 for(const a of w.contractEconomy.budgetPolicies.filter(a=>a.teamId===1&&a.season===2028))a.approvedManYen=0;
 const h=good(offerCpuMarket(fromAnnualState(w,toAnnualState(w))));
 expect(h.contractEconomy.decisions[0].request.action.years).toBe(1);
});
it('development and foreign CPU bids preserve official registration rules',()=>{
 for(const development of [true,false]){
 const w=winter();Object.assign(w.faPool[0],{isForeign:!development,isIkusei:development,育成:development,salary:development?240:1000,age:23,potential:90});
 const h=good(offerCpuMarket(w));expect(h.contractEconomy.decisions).toHaveLength(1);
 const p=h.contractEconomy.engine.spending.reservations[0].proposal;
 expect(p.contract.registrationType).toBe(development?'development':'controlled');
 if(development)expect(p.contract.termYears).toBe(1);
 }
});
it('turn30 submissions finish by37 and new turn31 candidates receive no bid',()=>{
 let w=winter();w.contractEconomy.clock.offseasonTurn=30;w=good(offerCpuMarket(w));
 expect(w.contractEconomy.decisions).toHaveLength(1);
 w=good(advanceOffseasonTurn(w,offseasonTurnRequest(w)));
 w.faPool.push({...w.faPool[0],id:'late',marketEntry:{...w.faPool[0].marketEntry,id:'late-entry'}});
 expect(good(offerCpuMarket(w))).toBe(w);
 while(w.contractEconomy.clock.offseasonTurn<37)w=good(advanceOffseasonTurn(w,offseasonTurnRequest(w)));
 expect(w.contractEconomy.decisions[0].status).not.toBe('pending');expect(w.contractEconomy.engine.spending.reservations).toHaveLength(0);
});
it('a losing CPU releases its hold and can evaluate another listing without repeating the lost bid',async()=>{
 const { reduceAcquisitionRequest,acquisitionRequest }=await import('../acquisitionDecisions');
 let w=winter();w=good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'offer',playerId:'free',salary:10000,years:3})));
 w=good(offerCpuMarket(w));w=at(w,'2026-12-01',4);
 w=good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'resolve-due'})));
 expect(w.contractEconomy.decisions.find(d=>d.kind==='cpu-acquisition').status).toBe('lost');
 expect(w.contractEconomy.engine.spending.reservations).toHaveLength(0);
 w.faPool.push({...player('alternative','先発',85,{salary:1000,isFA:true}),marketEntry:{id:'alt-listing',kind:'released',enteredDate:'2026-12-01'}});
 w=good(offerCpuMarket(w));
 expect(w.contractEconomy.decisions.filter(d=>d.kind==='cpu-acquisition').map(d=>d.playerId)).toEqual(['free','alternative']);
});
it('passes over a legacy zero salary listing instead of blocking every CPU market turn',()=>{
 const w=winter();w.faPool[0].salary=0;validateEconomySave(w);
 const r=offerCpuMarket(w);expect(r.ok,r.error).toBe(true);
 expect(r.world.contractEconomy.decisions).toHaveLength(0);
 expect(r.report.teams[0].candidates[0].reasons).toContain('market-salary-missing');
});
it('reuses only unchanged no-bid evaluations across cold turns and invalidates on market changes',()=>{
 let w=winter();w.faPool[0].name='pass-cache';w.faPool[0].salary=0;
 const first=offerCpuMarket(w);expect(first.ok,first.error).toBe(true);expect(first.report).toBeTruthy();
 w=JSON.parse(JSON.stringify(first.world));w.contractEconomy.clock.offseasonTurn=1;w.contractEconomy.revision++;
 const second=offerCpuMarket(w);expect(second.ok,second.error).toBe(true);expect(second.report).toBeUndefined();
 w.faPool[0].salary=1000;
 const changed=offerCpuMarket(w);expect(changed.ok,changed.error).toBe(true);expect(changed.world.contractEconomy.decisions).toHaveLength(1);
});
