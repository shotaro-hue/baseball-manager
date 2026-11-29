import { expect, it } from 'vitest';
import { faWinter } from './fixtures/faDeclarations';
import { economyPolicy } from './fixtures/economyWorld';
import { cpuContractsRequest } from '../annualCpuContracts';
import { createAnnualNewGameWorld, reduceEconomyCommand, fromAnnualState, toAnnualState } from '../contractEconomy';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';

function qualifiedCpuWinter() {
 const w=faWinter();w.myId=1;
 for(const a of w.contractEconomy.engine.spending.authorizations)if(a.teamId===0&&a.season>=2027)a.approvedManYen=0;
 for(const a of w.contractEconomy.budgetPolicies)if(a.teamId===0&&a.season>=2027)a.approvedManYen=0;
 return fromAnnualState(w,toAnnualState(w));
}
it('CPU budget failure declares qualified domestic FA with formal ranks, market and history after reload',()=>{
 const w=qualifiedCpuWinter(),before=structuredClone(w);
 const r=reduceEconomyCommand(w,cpuContractsRequest(w));expect(r.ok,r.error).toBe(true);
 const n=JSON.parse(JSON.stringify(r.world));expect(validateEconomySave(n)).toBe('annual');expect(w).toEqual(before);
 const g=n.contractEconomy.engine.transactions.at(-1).cpuContracts;
 expect(g.rows).toHaveLength(12);expect(g.rows.every(r=>r.outcome==='domestic-fa'&&r.reason&&r.attempts.length<=6)).toBe(true);
 expect(n.contractEconomy.engine.spending.reservations).toHaveLength(0);
 const departures=n.contractEconomy.engine.faDeclarations;expect(departures).toHaveLength(12);
 expect(n.teams[0].players).toHaveLength(0);expect(n.teams[0].farm).toHaveLength(0);expect(n.teams[0].history).toHaveLength(12);
 for(const p of n.faPool){
  expect(p).toMatchObject({isFA:true,isWaiverReleased:false,departureReason:'domestic-fa',marketEntry:{kind:'domestic-fa',originTeamId:0}});
  expect(p.marketEntry.compensationRank).toBe(p.id<=2?'A':p.id<=9?'B':'C');
  expect(departures.find(d=>d.player.id===p.id)?.marketEntry).toEqual(p.marketEntry);
  expect(n.teams[0].history.find(h=>h.id===p.id)?.faDeclarationId).toBe(p.faDeclarationId);
 }
 expect(n.teams[1]).toEqual(w.teams[1]);expect(n.contractEconomy.engine.spending.ledger).toEqual(w.contractEconomy.engine.spending.ledger);
 expect(economyOverwriteIssue(w,n)).toBeNull();
 expect(reduceEconomyCommand(n,cpuContractsRequest(w))).toMatchObject({ok:true,replayed:true,world:n});
});
it.each([[2,3],[9,10]])('CPU FA boundary tie %s/%s completes the batch with formal evidence', (a,b)=>{
 const w=qualifiedCpuWinter(),records=w.contractEconomy.engine.spending.ledger.records;
 records.find(r=>r.contract.playerId===b).contract.annualSalaryManYen=records.find(r=>r.contract.playerId===a).contract.annualSalaryManYen;
 const source=fromAnnualState(w,toAnnualState(w)),before=structuredClone(source);
 const result=reduceEconomyCommand(source,cpuContractsRequest(source));expect(result.ok,result.error).toBe(true);expect(source).toEqual(before);
 const n=JSON.parse(JSON.stringify(result.world));expect(validateEconomySave(n)).toBe('annual');
 expect(n.contractEconomy.engine.faDeclarations).toHaveLength(12);
 expect(n.faPool.find(p=>p.id===a).marketEntry.compensationRank).toBe(a===2?'A':'B');
 expect(n.faPool.find(p=>p.id===b).marketEntry.compensationRank).toBe(a===2?'B':'C');
 expect(n.contractEconomy.engine.spending.ledger).toEqual(source.contractEconomy.engine.spending.ledger);expect(n.teams[1]).toEqual(source.teams[1]);
 expect(reduceEconomyCommand(n,cpuContractsRequest(source))).toMatchObject({ok:true,replayed:true,world:n});
});
it('missing FA ranking information rejects the whole CPU batch without publishing earlier children',()=>{
 const source=qualifiedCpuWinter();
 // Club salary rank information for player 11 is needed even when declaring 0.
 const p=source.teams[0].farm.find(p=>p.id===11);delete p.age;
 const before=structuredClone(source),result=reduceEconomyCommand(source,cpuContractsRequest(source));
 expect(result).toMatchObject({ok:false,replayed:false,world:source});expect(result.error).toContain('根拠');expect(source).toEqual(before);
 expect(source.contractEconomy.engine.transactions.some(t=>t.cpuContracts||JSON.parse(t.id)[0]==='cpu-contract-child')).toBe(false);
 expect(validateEconomySave(source)).toBe('annual');
});

it('settles all eleven CPU clubs with three-plus ties and rejects a late-club defect atomically',()=>{
 const template=faWinter().teams;
 const teams=[template[1],...Array.from({length:11},(_,i)=>({id:i+2,name:'CPU '+i,players:template[0].players.slice(0,4).map((p,j)=>({...p,id:`cpu-${i}-${j}`,salary:1000})),farm:[]}))];
 let w=createAnnualNewGameWorld({teams,myId:1,faPool:[],saveId:'eleven-tied-clubs',season:2026,policy:economyPolicy(teams,2026,1000000),randomRoot:{algorithmVersion:1,seed:'eleven'}});
 w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:0};w.contractEconomy.engine.spending.budgetSeason=2027;
 for(const rows of [w.contractEconomy.engine.spending.authorizations,w.contractEconomy.budgetPolicies])for(const a of rows)if(a.teamId!==1&&a.season>=2027)a.approvedManYen=0;
 w=fromAnnualState(w,toAnnualState(w));const before=structuredClone(w),req=cpuContractsRequest(w),r=reduceEconomyCommand(w,req);
 expect(r.ok,r.error).toBe(true);expect(w).toEqual(before);
 const n=JSON.parse(JSON.stringify(r.world));expect(validateEconomySave(n)).toBe('annual');expect(n.faPool).toHaveLength(44);
 expect(n.contractEconomy.engine.faDeclarationContexts).toHaveLength(11);
 expect(new Set(n.contractEconomy.engine.transactions.at(-1).cpuContracts.rows.map(r=>r.teamId)).size).toBe(11);
 expect(n.teams[0]).toEqual(w.teams[0]);expect(n.contractEconomy.engine.spending.ledger).toEqual(w.contractEconomy.engine.spending.ledger);
 for(let i=0;i<11;i++)for(let j=0;j<4;j++)expect(n.faPool.find(p=>p.id===`cpu-${i}-${j}`).marketEntry.compensationRank).toBe(j<3?'A':'B');
 expect(economyOverwriteIssue(w,n)).toBeNull();expect(reduceEconomyCommand(n,req)).toMatchObject({ok:true,replayed:true,world:n});
 delete w.teams.at(-1).players[3].age;const broken=structuredClone(w);
 expect(reduceEconomyCommand(w,req)).toMatchObject({ok:false,world:w});expect(w).toEqual(broken);
});
