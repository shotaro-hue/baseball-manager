import { compensationWorld, offerAndAnswer, preparedHumanCompensationWorld } from './fixtures/faCompensationWorld';
import { compensationRequest, reduceCompensationRequest } from '../annualFaCompensation';
import { createAnnualRookiePreview } from '../annualTransactions';
import { rookieProposalFor } from '../rookieContracts';
import { createAnnualNewGameWorld } from '../contractEconomy';
import { economyPolicy } from './fixtures/economyWorld';
import { draftFixture } from './fixtures/annualDraftWorld';
import { expect, it } from 'vitest';
import { rookieFixture } from './fixtures/rookieWorld';
import { fromAnnualState, toAnnualState } from '../contractEconomy';
import { annualDraftRequest, reduceAnnualDraftRequest, reduceAnnualDraftRequestAsync, annualRookieProgress, quoteAnnualDraftPicks } from '../annualDraft';
import { rookieRequest, reduceRookieRequest } from '../rookieContracts';
import { validateEconomySave } from '../economyPersistence';
import { cpuContractsId } from '../annualCpuContracts';
import { initDraftPool } from '../draft';
import { economyRandomContext } from '../economyRandom';

const ok = r => {expect(r.ok,r.error).toBe(true);return r.world;};
const act = (w,type,extra={})=>reduceAnnualDraftRequest(w,annualDraftRequest(w,{type,...extra}));
it('prepares exactly once, preserves saved candidates/rules/reports and cold replays',()=>{
  const w=draftFixture(),p=ok(act(w,'prepare')),req=annualDraftRequest(p,{type:'prepare'});
  const n=ok(reduceAnnualDraftRequest(p,req));expect(n.offseasonPlan.draftPool).toEqual(w.offseasonPlan.draftPool);
  expect(n.offseasonPlan.draftEvaluation).toEqual(p.offseasonPlan.draftEvaluation);
  expect(reduceAnnualDraftRequest(JSON.parse(JSON.stringify(n)),req)).toMatchObject({ok:true,replayed:true});
  validateEconomySave(n);
});
it('generates the same 160 candidates on failure/retry without changing legacy generation',()=>{
  const w=draftFixture();delete w.offseasonPlan.draftPool;delete w.offseasonPlan.draftRules;
  const a=ok(act(w,'prepare')),b=ok(act(JSON.parse(JSON.stringify(w)),'prepare'));
  expect(a.offseasonPlan.draftPool).toHaveLength(160);expect(a.offseasonPlan.draftPool).toEqual(b.offseasonPlan.draftPool);
  const context=()=>economyRandomContext(w.contractEconomy.randomRoot,{saveId:w.saveId,epoch:w.contractEconomy.epoch,season:w.year,subjectId:'test',operationId:'test'},'test');
  expect(initDraftPool(undefined,context())).toEqual(initDraftPool(undefined,context()));
});
it('allows zero human picks, completes CPU decisions, gates handoff and never joins',()=>{
  let w=ok(act(draftFixture(),'prepare'));w=ok(act(w,'start'));
  for(let i=0;i<170&&!w.offseasonPlan.draftResult;i++) {
    const l=w.offseasonPlan.draftViews.lottery;w=ok(act(w,l.phase==='lottery'?'draw':'end'));validateEconomySave(JSON.parse(JSON.stringify(w)));
  }
  expect(w.offseasonPlan.draftResult).toBeTruthy();
  expect(annualRookieProgress(w).humanPending).toHaveLength(0);
  w=ok(act(w,'cpu-contracts'));expect(annualRookieProgress(w).cpuPending).toHaveLength(0);
  w=ok(act(w,'handoff'));expect(w.contractEconomy.cycle.stage).toBe('ready-for-spring');
  expect(w.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>['rookie','development','other'].includes(p.id))).toBe(false);
});
it('preserves human nomination, refuses duplicates/stale requests and requires explicit rookie decisions',()=>{
  let w=ok(act(ok(act(draftFixture(),'prepare')),'start'));
  const request=annualDraftRequest(w,{type:'nominate',playerId:'rookie'}),n=ok(reduceAnnualDraftRequest(w,request));
  expect(reduceAnnualDraftRequest(n,request)).toMatchObject({ok:true,replayed:true});
  expect(reduceAnnualDraftRequest(n,{...request,action:{type:'end'}}).ok).toBe(false);
  w=n;
  for(let i=0;i<170&&!w.offseasonPlan.draftResult;i++)w=ok(act(w,w.offseasonPlan.draftViews.lottery.phase==='lottery'?'draw':'end'));
  if(annualRookieProgress(w).humanPending.length) {
    expect(act(w,'handoff').ok).toBe(false);
    for(const e of annualRookieProgress(w).humanPending)w=ok(reduceRookieRequest(w,rookieRequest(w,{type:'reserve',playerId:e.player.id})));
  }
  w=ok(act(w,'cpu-contracts'));expect(annualRookieProgress(w).complete).toBe(true);validateEconomySave(w);
});
it('quotes multiple rookies through the combined official budget and allows development separately',()=>{
  const w=rookieFixture();expect(quoteAnnualDraftPicks(w).ok).toBe(true);
  for(const list of [w.contractEconomy.budgetPolicies,w.contractEconomy.engine.spending.authorizations])list.find(r=>r.teamId===0&&r.season===2027).approvedManYen=700;
  expect(quoteAnnualDraftPicks(w).ok).toBe(false);
});
it('refuses corrupted formal class, observations, assignments and lottery proof at save',()=>{
  const w=ok(act(draftFixture(),'prepare'));
  for(const change of [x=>x.offseasonPlan.draftPool[0].age++,x=>x.offseasonPlan.draftEvaluation.points--,x=>x.offseasonPlan.draftRules.maxPicks=9]) {
    const n=structuredClone(w);change(n);expect(()=>validateEconomySave(n)).toThrow(/ドラフト/);
  }
});
it('explicitly resumes old drawn lottery without drawing again and preserves old rules',()=>{
  const w=draftFixture();delete w.offseasonPlan.draftRules;
  w.offseasonPlan.draftViews.lottery={phase:'lottery',activeTeams:[0,1],cpuPicks:{1:'rookie'},myPick:'rookie',
    pendingConflicts:[{pid:'rookie',tids:['0','1']}],lotteryTarget:'rookie',lotteryTeams:[0,1],lotteryResult:0,confirmedPicks:{},allLotteryLosers:[]};
  const n=ok(act(w,'resume'));expect(n.offseasonPlan.draftPool.find(p=>p.id==='rookie')._r1winner).toBe(0);
  expect(n.offseasonPlan.draftViews.lottery.results).toEqual([{player:'rookie',winner:0,teams:[0,1]}]);
  expect(n.offseasonPlan.draftRules).toBeUndefined();validateEconomySave(n);
});
it('resumes saved legacy announcement nominations rather than choosing new CPU candidates',()=>{
  const w=draftFixture();w.offseasonPlan.draftViews.lottery={phase:'announce',activeTeams:[0,1],cpuPicks:{1:'rookie'},myPick:'rookie',confirmedPicks:{}};
  const n=ok(act(w,'resume'));expect(n.offseasonPlan.draftViews.lottery.conflicts).toEqual([{pid:'rookie',tids:[0,1]}]);
  expect(n.offseasonPlan.draftViews.lottery.nominations).toEqual({0:'rookie',1:'rookie'});
  validateEconomySave(n);
});
it.each(['missing','zero','duplicate-conflict'])('declines CPU rookie with %s salary evidence without rewriting it',kind=>{
  const w=rookieFixture(),pool=w.offseasonPlan.draftResult.pool,player=pool.find(p=>p.id==='other');
  if(kind==='missing')delete player.salary;
  if(kind==='zero')player.salary=0;
  if(kind==='duplicate-conflict')pool.push({...player,salary:2000});
  const n=ok(act(w,'cpu-contracts'));expect(n.offseasonPlan.draftResult.drafted.other).toBe('refused');
  expect(n.offseasonPlan.draftResult.pool.map(p=>p.salary)).toEqual(pool.map(p=>p.salary));
  expect(annualRookieProgress(n).humanPending).toHaveLength(2);validateEconomySave(n);
});
it('explicit automatic selection reaches the final result within the finite limit',()=>{
  const w=ok(act(ok(act(draftFixture(),'prepare')),'start')),n=ok(act(w,'auto'));
  expect(n.offseasonPlan.draftResult).toBeTruthy();validateEconomySave(n);
});

function boundaryWorld(count=70,budget=50000) {
  const teams=[0,1].map(id=>({id,wins:0,losses:0,name:`球団${id}`,players:Array.from({length:id?1:count},(_,i)=>({id:`${id}-${i}`,name:'所属',age:24,pos:'捕手',salary:420,contractYears:2,contractYearsLeft:2,potential:50,batting:{contact:40,power:40,eye:40}})),farm:[]}));
  let w=createAnnualNewGameWorld({teams,myId:0,faPool:[],saveId:'boundary',season:2026,policy:economyPolicy(teams,2026,budget),randomRoot:{algorithmVersion:1,seed:'boundary'}});
  w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:37};w.contractEconomy.engine.spending.budgetSeason=2027;
  w.contractEconomy.engine.transactions=[{id:cpuContractsId(w.year),signature:'legacy'}];
  w.offseasonPlan={year:2026,myId:0,draftPool:[{id:'dev',name:'育成',age:18,pos:'捕手',potential:90,batting:{contact:80,power:80,eye:80},salary:240,isIkusei:true}],draftViews:{}};
  return fromAnnualState(w,toAnnualState(w));
}
it('nominates a development rookie with 70 officially continuing controlled players',()=>{
  const w=ok(act(ok(act(boundaryWorld(),'prepare')),'start')),n=ok(act(w,'nominate',{playerId:'dev'}));
  expect(n.offseasonPlan.draftPool[0].isIkusei).toBe(true);expect(quoteAnnualDraftPicks(n).ok).toBe(true);
});
it('rejects a controlled rookie at 70 and aggregate excess at 69',()=>{
  const full=boundaryWorld();full.offseasonPlan.draftPool[0].isIkusei=false;full.offseasonPlan.draftPool[0].salary=420;
  const w=ok(act(ok(act(full,'prepare')),'start'));expect(act(w,'nominate',{playerId:'dev'}).ok).toBe(false);
  const near=boundaryWorld(69);near.offseasonPlan.draftPool=[0,1].map(i=>({...near.offseasonPlan.draftPool[0],id:`new-${i}`,salary:420,isIkusei:false}));
  let n=ok(act(ok(act(near,'prepare')),'start'));n=ok(act(n,'nominate',{playerId:'new-0'}));
  expect(quoteAnnualDraftPicks(n).ok).toBe(true);
});
it('generates only an unobserved empty projection and preserves an observed empty class',()=>{
  const w=draftFixture();w.offseasonPlan.draftPool=[];delete w.offseasonPlan.draftRules;
  expect(ok(act(w,'prepare')).offseasonPlan.draftPool).toHaveLength(160);
  const old=draftFixture();old.offseasonPlan.draftPool=[];
  expect(ok(act(old,'prepare')).offseasonPlan.draftPool).toHaveLength(0);
  delete old.offseasonPlan.draftPool;expect(act(old,'prepare').ok).toBe(false);
});
it('retains observations stored in the old lottery view',()=>{
  const w=ok(act(draftFixture(),'prepare')),evaluation=structuredClone(w.offseasonPlan.draftEvaluation);
  evaluation.points=2;evaluation.locked=true;
  delete w.offseasonPlan.draftEvaluation;w.contractEconomy.engine.transactions=w.contractEconomy.engine.transactions.filter(t=>!t.annualDraft);
  w.offseasonPlan.resumeScreen='draft_lottery';w.offseasonPlan.draftViews={draft:{},lottery:{evaluation}};
  const n=ok(act(w,'prepare'));expect(n.offseasonPlan.draftEvaluation).toEqual(evaluation);
});

it.each([false,true])('checks updated shared preview capacity (development=%s)',development=>{
  const w=boundaryWorld(),player=w.offseasonPlan.draftPool[0];player.isIkusei=development;player.salary=development?240:420;
  const state=toAnnualState(w),context={...state.draftContext,draftPool:[{...player,_drafted:true,_r1winner:0}]};
  const quote=createAnnualRookiePreview(state).quote(context,[rookieProposalFor('quote',0,context.draftPool[0],2026)]);
  expect(quote.ok).toBe(development);
});
it('CPU replaces its existing minimum-roster floor instead of charging it twice',()=>{
  const w=boundaryWorld(1,1420);
  for(const t of w.teams)for(const p of t.players)p.salary=1000;
  for(const r of w.contractEconomy.engine.spending.ledger.records)r.contract.annualSalaryManYen=1000;
  for(const r of w.contractEconomy.engine.rosterRequirements)r.requiredControlledCount=2;
  w.offseasonPlan.draftPool[0]={...w.offseasonPlan.draftPool[0],isIkusei:false,salary:420};
  let n=fromAnnualState(w,toAnnualState(w));n=ok(act(ok(act(n,'prepare')),'start'));n=ok(act(n,'end'));
  expect(n.offseasonPlan.draftPool[0]._r1winner).toBe(1);validateEconomySave(n);
});

it('shared preview uses inspected pending FA proposals instead of raw acquisition snapshots',()=>{
  const w=offerAndAnswer(compensationWorld()),player={id:'pending-rookie',name:'新人',age:18,pos:'捕手',salary:420};
  w.offseasonPlan={year:w.year,myId:w.myId,draftPool:[player],draftViews:{}};
  const state=toAnnualState(w),context={...state.draftContext,draftPool:[{...player,_drafted:true,_r1winner:0}]};
  const q=createAnnualRookiePreview(state).quote(context,[rookieProposalFor('pending-quote',0,context.draftPool[0],w.year)]);
  expect(q.ok,q.error).toBe(true);
});

it('shared preview counts a pending personnel move without counting development as controlled',()=>{
  let w=preparedHumanCompensationWorld('capacity');
  w=ok(reduceCompensationRequest(w,compensationRequest(w,{type:'cash',proposalId:'bid1'})));
  w=ok(reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:1,selections:[{proposalId:'bid0',teamId:2,playerId:'1-28'}]})));
  expect(w.contractEconomy.engine.faPersonnelMoves).toHaveLength(1);
  for(const development of [false,true]) {
    const player={id:'personnel-rookie',name:'新人',age:18,pos:'捕手',salary:development?240:420,isIkusei:development};
    const candidate={...w,offseasonPlan:{year:w.year,myId:w.myId,draftPool:[player],draftViews:{}}};
    const state=toAnnualState(candidate),context={...state.draftContext,draftPool:[{...player,_drafted:true,_r1winner:2}]};
    const q=createAnnualRookiePreview(state).quote(context,[rookieProposalFor('personnel-quote',2,context.draftPool[0],w.year)]);
    expect(q.ok,q.error).toBe(development);
  }
});

it('async UI scheduling preserves the exact synchronous nomination and lottery candidate',async()=>{
  const w=ok(act(ok(act(draftFixture(),'prepare')),'start')),request=annualDraftRequest(w,{type:'auto'});
  const sync=reduceAnnualDraftRequest(w,request),asyncResult=await reduceAnnualDraftRequestAsync(w,request);
  expect(asyncResult).toEqual(sync);expect(w.offseasonPlan.draftResult).toBeUndefined();
});

it.each([50000,29200])('incremental preview matches full aggregate admission and removal (budget=%s)',budget=>{
  const w=boundaryWorld(68,budget);w.offseasonPlan.draftPool=[0,1].map(i=>({id:`increment-${i}`,name:'新人',age:18,pos:'捕手',salary:420}));
  const state=toAnnualState(w),preview=createAnnualRookiePreview(state),pool=state.draftContext.draftPool;
  const context=n=>({...state.draftContext,draftPool:pool.map((p,i)=>i<n?{...p,_drafted:true,_r1winner:0}:p)});
  const proposals=n=>pool.slice(0,n).map(p=>rookieProposalFor(`inc-${p.id}`,0,p,w.year));
  const first=preview.quoteIncremental(context(0),context(1),proposals(1));expect(first.ok,first.error).toBe(true);
  for(const [before,after] of [[1,2],[1,0],[0,1]]){
    const actual=preview.quoteIncremental(context(before),context(after),proposals(after)),full=preview.quote(context(after),proposals(after));
    expect(actual).toEqual(full);
  }
  expect(state.spending.reservations).toHaveLength(0);
});

it('incremental reuse rechecks changed ownership, registration and duplicate proposal IDs',()=>{
  const w=boundaryWorld(1),state=toAnnualState(w),preview=createAnnualRookiePreview(state),player={...state.draftContext.draftPool[0],isIkusei:false,salary:420};
  const empty={...state.draftContext,draftPool:[player]},a={...empty,draftPool:[{...player,_drafted:true,_r1winner:0}]};
  const p=rookieProposalFor('reuse',0,player,w.year);expect(preview.quoteIncremental(empty,a,[p]).ok).toBe(true);
  const owner={...a,draftPool:[{...a.draftPool[0],_r1winner:1}]},kind={...a,draftPool:[{...a.draftPool[0],isIkusei:true}]};
  for(const [next,proposals] of [[owner,[p]],[kind,[p]],[a,[p,p]]]) {
    const actual=preview.quoteIncremental(a,next,proposals),full=preview.quote(next,proposals);
    expect(actual).toEqual(full);expect(actual.ok).toBe(false);
  }
});

it('a fresh incremental cache falls back to the full next assignment on changed terms',()=>{
  const state=toAnnualState(boundaryWorld(1)),preview=createAnnualRookiePreview(state),player={...state.draftContext.draftPool[0],isIkusei:false,salary:420};
  const previous={...state.draftContext,draftPool:[{...player,_drafted:true,_r1winner:0}]},next={...previous,draftPool:[{...player,_drafted:true,_r1winner:1}]};
  const proposals=[rookieProposalFor('fresh',1,player,state.season)];
  expect(preview.quoteIncremental(previous,next,proposals)).toEqual(preview.quote(next,proposals));
  expect(preview.quote(next,proposals).ok).toBe(true);
});

it('resumes an older later-round save without a lottery view instead of restarting round one',()=>{
  const w=draftFixture();w.offseasonPlan.draftPool[0]={...w.offseasonPlan.draftPool[0],_drafted:true,_r1winner:0};
  w.offseasonPlan.draftViews={draft:{pickIdx:0,drafted:{},log:[]}};
  const p=ok(act(w,'prepare'));expect(act(p,'start').ok).toBe(false);
  const n=ok(act(p,'resume'));expect(n.offseasonPlan.draftPool[0]._r1winner).toBe(0);
  expect(n.offseasonPlan.draftViews.lottery.phase).toBe('done');validateEconomySave(n);
});
