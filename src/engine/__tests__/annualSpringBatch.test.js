import {it,expect} from 'vitest';
import {readySpringFixture} from './fixtures/springWorld';
import {toAnnualState,fromAnnualState,createAnnualNewGameWorld} from '../contractEconomy';
import {createAnnualSpringJoinBatch,applyAnnualTransaction,projectAnnualState} from '../annualTransactions';
import {contractEmploymentAt} from '../contractLedger';
import {projectEmploymentPlayer} from '../seasonContract';
import {reduceSpringTransitionRequest,springTransitionRequest,validateSpringYearChange} from '../annualSpring';
import {startClubFinance} from '../clubFinance';
import {validateEconomySave} from '../economyPersistence';
import {economyFixture,economyPolicy} from './fixtures/economyWorld';
import {nextSeasonForDepartureTest} from './fixtures/inSeasonDepartures';

it('keeps receipt-free pre-integration domain saves separate from formal and native year changes',()=>{
 const clubs=economyFixture().teams.map(t=>({...t,players:t.players.map(p=>({...p,contractYearsLeft:3}))}));
 const old=createAnnualNewGameWorld({teams:clubs,faPool:[],myId:0,saveId:'old-domain',season:2026,policy:economyPolicy(clubs),randomRoot:{algorithmVersion:1,seed:'old-domain'}});
 const next=nextSeasonForDepartureTest(old),compat={allowPreIntegrationDomain:true};
 expect(()=>validateSpringYearChange(old,next,compat)).not.toThrow();
 expect(()=>validateSpringYearChange(old,next)).toThrow(); // CAS stays strict.
 for(const change of [w=>{w.offseasonPlan={year:w.year};},w=>{w.contractEconomy.cycle.stage='postseason';},
  w=>{w.contractEconomy.cycle.transitionReceipts=[{kind:'open-offseason',season:w.year-1}];},
  w=>{w.contractEconomy.engine.transactions.push({id:'draft',annualDraft:true});}]) {
  const source=structuredClone(old);change(source);
  expect(()=>validateSpringYearChange(source,next,compat)).toThrow();
 }
 const ready=readySpringFixture();expect(()=>validateSpringYearChange(ready,{...next,offseasonPlan:null},compat)).toThrow();
 expect(()=>validateSpringYearChange(old,{...next,year:2028},compat)).toThrow();
});

function springState(w){
 const s=toAnnualState(w),jobs=new Map(contractEmploymentAt(s.spending.ledger,'2027-02-01').map(e=>[e.contract.playerId,e]));
 return projectAnnualState({...s,season:2027,phase:'preseason',date:'2027-02-01',gameDay:1,yearEndGrowthContext:undefined,
  teams:s.teams.map(t=>({...t,players:t.players.map(p=>projectEmploymentPlayer(p,jobs.get(p.id),2027)),farm:t.farm.map(p=>projectEmploymentPlayer(p,jobs.get(p.id),2027))}))});
}
function commands(s){return s.spending.reservations.filter(h=>h.kind==='rookie').map(h=>({id:`join-${h.proposal.id}`,type:'join-rookie',proposalId:h.proposal.id}));}
it('matches the full per-command oracle at the 70-player boundary and with development rookies',()=>{
 const s=springState(readySpringFixture({count:69})),ops=commands(s),batch=createAnnualSpringJoinBatch(s);let oracle=s;
 for(const c of ops){const r=applyAnnualTransaction(oracle,c);expect(r.ok,r.error).toBe(true);oracle=r.state;expect(batch.apply(c)).toEqual({ok:true});}
 expect(JSON.parse(JSON.stringify(batch.finish()))).toEqual(JSON.parse(JSON.stringify(oracle)));
 expect(batch.apply(ops[0]).ok).toBe(false);
});
it('isolates caller mutations, rejects duplicate/unsupported children, and leaves failed children unapplied',()=>{
 const s=structuredClone(springState(readySpringFixture())),ops=commands(s),batch=createAnnualSpringJoinBatch(s);
 s.spending.reservations[0].proposal.contract.annualSalaryManYen=1;
 expect(batch.apply({id:'not-allowed',type:'decline-rookie',teamId:0,playerId:'rookie'}).ok).toBe(false);
 expect(batch.apply(ops[0]).ok).toBe(true);expect(batch.apply(ops[0]).ok).toBe(false);
 expect(batch.apply(ops[1]).ok).toBe(true);expect(batch.finish().spending.reservations).toHaveLength(0);
});
it('uses the same FA/personnel joins and preserves transferred contracts',async()=>{
 const {claim,protect,settle,run}=await import('./faPersonnelFixtures');let w=readySpringFixture();let s=toAnnualState(w);
 s=claim(s);s=protect(s,'bid',[]);s=run(s,settle([{proposalId:'bid',teamId:1,playerId:'v-0'}]));w=fromAnnualState(w,s);s=springState(w);
 const ops=[...commands(s),{id:'join-fa',type:'join-fa',proposalId:'bid'},{id:'join-personnel',type:'join-fa-personnel',proposalId:'bid'}];
 const batch=createAnnualSpringJoinBatch(s);let oracle=s;
 for(const c of ops){const r=applyAnnualTransaction(oracle,c);expect(r.ok,r.error).toBe(true);oracle=r.state;expect(batch.apply(c).ok).toBe(true);}
 expect(JSON.parse(JSON.stringify(batch.finish()))).toEqual(JSON.parse(JSON.stringify(oracle)));
});
it('retains every recorded club finance and binds the archive to the source without changing approvals',()=>{
 const w=readySpringFixture();w.teams=w.teams.map(t=>startClubFinance(t,w.year));
 const r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.ok,r.error).toBe(true);
 const archive=r.world.seasonHistory.annualOffseasons[0];expect(archive.clubFinances).toEqual(w.teams.map(t=>({teamId:t.id,finance:t.clubFinance})));
 expect(r.world.contractEconomy.budgetPolicies).toEqual(w.contractEconomy.budgetPolicies);
 expect(validateEconomySave(JSON.parse(JSON.stringify(r.world)))).toBe('annual');
 const bad=structuredClone(r.world);bad.seasonHistory.annualOffseasons[0].clubFinances.pop();expect(()=>validateSpringYearChange(w,bad)).toThrow();expect(()=>validateEconomySave(bad)).toThrow();
 bad.seasonHistory.annualOffseasons[0].clubFinances[0].finance.year=2025;expect(()=>validateEconomySave(bad)).toThrow();
});

it('async spring preparation yields without changing the committed candidate or source',async()=>{
 const {reduceSpringTransitionRequestAsync}=await import('../annualSpring');const w=readySpringFixture(),before=JSON.stringify(w),request=springTransitionRequest(w);
 const sync=reduceSpringTransitionRequest(w,request),asyncResult=await reduceSpringTransitionRequestAsync(w,request);
 expect(asyncResult.ok,asyncResult.error).toBe(true);expect(asyncResult.world).toEqual(sync.world);expect(JSON.stringify(w)).toBe(before);
});

it('rejects missing financial archive evidence without treating a new receipt as an old save',()=>{
 const w=readySpringFixture(),r=reduceSpringTransitionRequest(w,springTransitionRequest(w));expect(r.ok).toBe(true);
 const bad=structuredClone(r.world);delete bad.contractEconomy.cycle.transitionReceipts[0].financeArchiveVersion;
 delete bad.contractEconomy.cycle.transitionReceipts[0].financeProof;delete bad.seasonHistory.annualOffseasons[0].clubFinances;
 expect(()=>validateEconomySave(bad)).toThrow();
});
