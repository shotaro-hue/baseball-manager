import { projectCoachTeams } from '../coachPolicy';
import { createAnnualNewGameWorld } from '../contractEconomy';
import { economyPolicy } from './fixtures/economyWorld';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect,it } from 'vitest';
import { economyFixture,freezeEconomy } from './fixtures/economyWorld';
import { readySpringFixture } from './fixtures/springWorld';
import { staffRequest,reduceStaffRequest,staffView } from '../annualStaff';
import { toAnnualState,fromAnnualState } from '../contractEconomy';
import { quoteAnnualSpendingPlan, assessAnnualSpendingChange } from '../annualSpending';
import { validateEconomySave,economyOverwriteIssue } from '../economyPersistence';
import { reduceSpringTransitionRequest,springTransitionRequest } from '../annualSpring';
const fixture=()=>{const w=economyFixture();w.teams.forEach(t=>{t.coaches=[];});w.contractEconomy.clock={season:w.year,phase:'preseason',date:'2026-02-01',offseasonTurn:0};return w;};
const run=(w,kind='hire-coach',payload={role:'batting',grade:1})=>reduceStaffRequest(w,staffRequest(w,kind,payload));
const cost=(w,season=w.year)=>quoteAnnualSpendingPlan(toAnnualState(w).spending).find(r=>r.teamId===w.myId&&r.season===season);
it('hires with one annual cost, formal budget and active projection; replays once and preserves the source',()=>{
 const w=fixture(),r=staffRequest(w,'hire-coach',{role:'batting',grade:1}),before=cost(w);freezeEconomy(w);
 const result=reduceStaffRequest(w,r);expect(result.ok,result.error).toBe(true);const n=result.world;
 expect(cost(n)).toMatchObject({staffManYen:800,remainingManYen:before.remainingManYen-800});
 expect(n.contractEconomy.staffContracts).toHaveLength(1);expect(n.teams[0].coaches[0]).toMatchObject({type:'batting',grade:1,bonus:1,season:2026,salary:800});
 expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');expect(economyOverwriteIssue(w,n)).toBe(null);
 expect(reduceStaffRequest(n,r)).toMatchObject({ok:true,world:n,replayed:true});
 expect(run(n,'hire-coach',{role:'batting',grade:4})).toMatchObject({ok:false,world:n,error:expect.stringContaining('同じ職種')});
 expect(run(n,'hire-coach',{role:'pitching',grade:2}).ok).toBe(true);
});
it('fires without refund, permits a replacement and retains both annual salaries',()=>{
 const w=run(fixture()).world,c=w.contractEconomy.staffContracts[0];
 const fired=run(w,'fire-coach',{role:c.role,grade:c.coach.grade,sourceId:c.id});expect(fired.ok,fired.error).toBe(true);
 expect(economyOverwriteIssue(w,fired.world)).toBe(null);expect(fired.world.teams[0].coaches).toEqual([]);expect(cost(fired.world).staffManYen).toBe(800);
 expect(run(fired.world,'fire-coach',{role:c.role,grade:1,sourceId:c.id}).ok).toBe(false);
 const replacement=run(fired.world,'hire-coach',{role:c.role,grade:4});expect(replacement.ok,replacement.error).toBe(true);
 expect(cost(replacement.world).staffManYen).toBe(3800);expect(replacement.world.teams[0].coaches).toHaveLength(1);
 expect(validateEconomySave(JSON.parse(JSON.stringify(replacement.world)))).toBe('annual');
});
it('refuses insufficient formal budget even if legacy budget is inflated, and rejects stale/untrusted input',()=>{
 const w=fixture();w.contractEconomy.engine.spending.authorizations.forEach(a=>{a.approvedManYen=1000;});w.contractEconomy.budgetPolicies.forEach(a=>{a.approvedManYen=1000;});w.teams[0].budget=999999;
 const before=structuredClone(w);expect(run(w)).toMatchObject({ok:false,world:w});expect(w).toEqual(before);
 const good=fixture(),r=staffRequest(good,'hire-coach',{role:'batting',grade:1});
 for(const bad of [{...r,grade:0},{...r,role:'fake'},{...r,baseRevision:1},{...r,teamId:1},{...r,annualSalaryManYen:0}])expect(reduceStaffRequest(good,bad)).toMatchObject({ok:false,world:good});
 const changed=run(good).world;expect(reduceStaffRequest(changed,{...r,role:'running'})).toMatchObject({ok:false,world:changed});
});
it('rejects in-season changes and preserves unconverted/duplicate legacy coaches without copying their salary',()=>{
 const w=economyFixture();expect(run(w)).toMatchObject({ok:false,error:expect.stringContaining('オフ')});
 const old=fixture();old.teams[0].coaches=[{type:'batting',grade:1,salary:36000,bonus:1},{type:'batting',grade:4,salary:360000,bonus:5}];
 const before=structuredClone(old);expect(run(old)).toMatchObject({ok:false,error:expect.stringContaining('旧コーチ')});expect(old).toEqual(before);
 expect(validateEconomySave(fromAnnualState(old,toAnnualState(old)))).toBe('annual');
});
it('rejects cold projection/cost/history corruption and ordinary spending cannot change staff',()=>{
 const w=run(fixture()).world;
 for(const corrupt of [x=>{x.teams[0].coaches[0].bonus=99;},x=>{x.contractEconomy.staffContracts[0].annualSalaryManYen=0;},x=>{x.contractEconomy.engine.transactions=[];},x=>{x.contractEconomy.staffContracts=[];}]){
  const n=structuredClone(w);corrupt(n);expect(()=>validateEconomySave(n)).toThrow();
 }
 const state=toAnnualState(w);expect(()=>assessAnnualSpendingChange(state.spending,{...state.spending,staffContracts:[]})).toThrow();
});
it.each([true,false])('spring activates only explicitly renewed staff (renew=%s), without charging again',renew=>{
 let w=readySpringFixture(); // Native data is tested separately; here isolate the official spring boundary.
 const hired=run(w);expect(hired.ok,hired.error).toBe(true);w=hired.world;
 expect(w.contractEconomy.staffContracts[0].season).toBe(2027);expect(w.teams[0].coaches).toEqual([]);
 const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.ok,r.error).toBe(true);w=r.world;
 expect(w.teams[0].coaches).toHaveLength(1);expect(cost(w).staffManYen).toBe(800);expect(cost(w,2028).staffManYen).toBe(0);
 // A valid saved contract record can be renewed for next year, with current staff unchanged.
 const offseason={...w,contractEconomy:{...w.contractEconomy,clock:{season:2027,phase:'offseason',date:'2027-12-01',offseasonTurn:0},engine:{...w.contractEconomy.engine,spending:{...w.contractEconomy.engine.spending,budgetSeason:2028}}}};
 if(renew){const c=w.contractEconomy.staffContracts[0],n=run(offseason,'renew-coach',{role:c.role,grade:1,sourceId:c.id});expect(n.ok,n.error).toBe(true);expect(cost(n.world,2028).staffManYen).toBe(800);expect(n.world.teams[0].coaches).toEqual(w.teams[0].coaches);}
 else expect(cost(w,2028).staffManYen).toBe(0);
});

it('preserves an existing CPU coach id reused across two years while hiring human staff',()=>{
 const w=fixture();w.contractEconomy.staffContracts=[2026,2027].map(season=>({id:'existing-cpu-coach',teamId:1,role:'batting',season,annualSalaryManYen:800}));
 const before=structuredClone(w.contractEconomy.staffContracts),source=fromAnnualState(w,toAnnualState(w));
 expect(validateEconomySave(source)).toBe('annual');const r=run(source);expect(r.ok,r.error).toBe(true);
 expect(r.world.contractEconomy.staffContracts.filter(c=>c.teamId===1)).toEqual(before);
});

it('preserves a fixed old native posting save without requiring retroactive growth before future staff hire',()=>{
 const w=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/yearEndOldPosting.json.gz',import.meta.url))));
 expect(validateEconomySave(w)).toBe('annual');const before=structuredClone(w);
 const r=run(w);expect(r.ok,r.error).toBe(true);expect(w).toEqual(before);
 expect(r.world.contractEconomy.staffContracts[0].season).toBe(w.year+1);
 expect(validateEconomySave(r.world)).toBe('annual');
});

it.each([null,'unrecorded','["staff-contract",{}]'])('preserves an orphan coach contract reference %s instead of erasing old data',staffContractId=>{
 const w=fixture();w.teams[0].coaches=[{type:'batting',name:'旧コーチ',grade:4,salary:360000,bonus:5,staffContractId}];
 const source=fromAnnualState(w,toAnnualState(w)),before=structuredClone(source);
 expect(validateEconomySave(source)).toBe('annual');const r=run(source,'hire-coach',{role:'pitching',grade:1});
 expect(r).toMatchObject({ok:false,world:source,error:expect.stringContaining('旧コーチ')});expect(source).toEqual(before);
});

it('keeps identifiers bounded through 20 annual renewals rather than embedding escaped prior IDs',()=>{
 const teams=[{id:0,players:[],farm:[],coaches:[],budget:0}],policy=economyPolicy(teams);
 for(const list of [policy.authorizations,policy.budgetPolicies,policy.rosterRequirements])list.push(...Array.from({length:21},(_,i)=>({...list[7],season:2034+i})));
 policy.rosterRequirements.forEach(r=>{r.requiredControlledCount=0;});
 let w=createAnnualNewGameWorld({teams,faPool:[],myId:0,saveId:'long-staff',season:2026,policy,randomRoot:{algorithmVersion:1,seed:'long-staff'}}),source;
 for(let i=0;i<21;i++) {
  if(i){w={...w,year:2026+i,contractEconomy:{...w.contractEconomy,clock:{season:2026+i,phase:'preseason',date:`${2026+i}-02-01`,offseasonTurn:0},cycle:{...w.contractEconomy.cycle,season:2026+i},engine:{...w.contractEconomy.engine,spending:{...w.contractEconomy.engine.spending,budgetSeason:2026+i}}}};w.teams=projectCoachTeams(w.teams,w.contractEconomy.staffContracts,w.year);w=fromAnnualState(w,toAnnualState(w));}
  const r=run(w,source?'renew-coach':'hire-coach',{role:'batting',grade:1,...(source?{sourceId:source}: {})});expect(r.ok,r.error).toBe(true);w=r.world;source=w.contractEconomy.staffContracts.at(-1).id;
  expect(source.length).toBeLessThan(256);expect(w.contractEconomy.engine.transactions.at(-1).signature.length).toBeLessThan(1500);
 }
 expect(w.contractEconomy.staffContracts).toHaveLength(21);expect(validateEconomySave(w)).toBe('annual');
});
it('does not let a later save erase an existing unconverted CPU staff expense',()=>{
 let w=fixture();w.contractEconomy.staffContracts=[{id:'cpu-legacy-cost',teamId:1,role:'batting',season:2026,annualSalaryManYen:800}];w=fromAnnualState(w,toAnnualState(w));
 let next=structuredClone(w);next.contractEconomy.revision++;next.contractEconomy.staffContracts=[];next=fromAnnualState(next,toAnnualState(next));
 expect(economyOverwriteIssue(w,next)).toBe('economy_history_conflict');
});
