import {it,expect} from 'vitest';
import {createAnnualNewGameWorld,fromAnnualState,toAnnualState,reduceEconomyCommand} from '../contractEconomy';
import {economyPolicy} from './fixtures/economyWorld';
import {cpuContractsRequest} from '../annualCpuContracts';
import {contractEmploymentAt} from '../contractLedger';
import {validateEconomySave} from '../economyPersistence';
const player=(id,pos,salary=1000,extra={})=>({id,name:id,age:27,pos,salary,contractYearsLeft:1,potential:70,
 batting:Object.fromEntries(['contact','power','eye','speed','arm','defense','catching'].map(k=>[k,65])),stats:{},trust:90,hometown:'東京',
 personality:{money:80,winning:0,playing:0,hometown:0,loyalty:0,stability:20,future:0},...extra});
function winter(players,{budget=5000,required=4}={}) {
 const teams=[{id:0,name:'Human',city:'東京',league:'セ',players:[player('human','捕手')],farm:[]},
  {id:1,name:'CPU',city:'東京',league:'セ',players:players.filter(p=>!p.isIkusei),farm:players.filter(p=>p.isIkusei)}];
 const policy=economyPolicy(teams,2026,budget);for(const r of policy.rosterRequirements)r.requiredControlledCount=required;
 let w=createAnnualNewGameWorld({teams,faPool:[],myId:0,saveId:'roster-health',season:2026,policy,randomRoot:{algorithmVersion:1,seed:'health'}});
 w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:0};w.contractEconomy.engine.spending.budgetSeason=2027;
 for(const key of ['authorizations','rosterRequirements']){
  const rows=key==='authorizations'?w.contractEconomy.engine.spending[key]:w.contractEconomy.engine[key];
  rows.push(...rows.filter(r=>r.season===2033).map(r=>({...r,season:2034})));
 }
 w.contractEconomy.budgetPolicies.push(...w.contractEconomy.budgetPolicies.filter(r=>r.season===2033).map(r=>({...r,season:2034})));
 return fromAnnualState(w,toAnnualState(w));
}
const cheap=()=>[player('b-catcher','捕手'),player('c-catcher','捕手'),player('d-catcher','捕手'),player('e-short','遊撃手')];
const future=w=>contractEmploymentAt(toAnnualState(w).spending.ledger,'2027-02-01').filter(e=>e.teamId===1).map(e=>e.contract.playerId).sort();
function run(w){const r=reduceEconomyCommand(w,cpuContractsRequest(w));expect(r.ok,r.error).toBe(true);return r.world;}
it('funds affordable necessary roles before a redundant expensive low-ID renewal',()=>{
 const w=winter([player('a-expensive','捕手',4000),...cheap()]),before=structuredClone(w),n=run(w);
 expect(future(n)).toEqual(['b-catcher','c-catcher','d-catcher','e-short']);
 expect(n.faPool.map(p=>p.id)).toContain('a-expensive');expect(w).toEqual(before);expect(n.teams[0]).toEqual(w.teams[0]);
 expect(n.contractEconomy.engine.spending.authorizations.map(a=>a.approvedManYen)).toEqual(w.contractEconomy.engine.spending.authorizations.map(a=>a.approvedManYen));
 expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');
 expect(reduceEconomyCommand(JSON.parse(JSON.stringify(n)),cpuContractsRequest(w))).toMatchObject({ok:true,replayed:true});
});
it('does not spend operating-roster funding on an earlier development renewal',()=>{
 const n=run(winter([player('a-development','捕手',2000,{isIkusei:true,ikuseiYears:1}),...cheap()]));
 expect(future(n)).toEqual(['b-catcher','c-catcher','d-catcher','e-short']);
 expect(n.faPool.find(p=>p.id==='a-development')).toMatchObject({isIkusei:true,departureReason:'expiry'});
});
it('prioritizes a scarce role over extra depth and never invents employment after rejection',()=>{
 const n=run(winter([...cheap(),player('a-extra','捕手',1000)],{budget:3500}));
 expect(future(n)).toContain('e-short');expect(future(n)).toHaveLength(3);
 expect(n.contractEconomy.engine.transactions.at(-1).cpuContracts.rows.filter(r=>r.outcome==='expiry')).toHaveLength(2);
});
it.each([22,36])('keeps a funded near-limit roster and its existing history at age %i',age=>{
 const players=Array.from({length:69},(_,i)=>player(`owned-${i}`,i<6?'捕手':i<10?'遊撃手':'左翼手',500,{age}));
 const w=winter(players,{budget:100000,required:65}),oldRecords=structuredClone(w.contractEconomy.engine.spending.ledger.records);
 const n=run(w);expect(future(n)).toHaveLength(69);expect(n.faPool).toHaveLength(0);
 expect(n.contractEconomy.engine.spending.ledger.records.slice(0,oldRecords.length)).toEqual(oldRecords);
});
it('retains unaffordable guaranteed future promises and reports expiry without hiding the deficit',()=>{
 const w=winter([player('guaranteed','捕手',6000,{contractYearsLeft:3}),player('cheap','遊撃手',500)],{budget:5000,required:4});
 const record=structuredClone(w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId==='guaranteed'));
 const n=run(w);expect(future(n)).toEqual(['guaranteed']);
 expect(n.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId==='guaranteed')).toEqual(record);
 expect(n.teams[1].budget).toBeLessThan(0);expect(n.faPool.find(p=>p.id==='cheap')).toMatchObject({departureReason:'expiry'});
 expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');
});
