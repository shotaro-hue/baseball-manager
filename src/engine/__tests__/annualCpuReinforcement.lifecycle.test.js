import {it,expect} from 'vitest';
import {evaluateCpuReinforcements} from '../annualCpuReinforcement';
import {toAnnualState,reduceEconomyCommand,fromAnnualState} from '../contractEconomy';
import {faWinter,declaration} from './fixtures/faDeclarations';
import {overseasMarket,overseasDeparture} from './fixtures/overseasDepartures';
import {inSeasonWorld} from './fixtures/inSeasonDepartures';
import {reserve,finish,winter} from './fixtures/annualRetirements';
import {prepareEconomyMigration} from '../economyMigration';
import {fixture,free,player,report,success,json} from './fixtures/cpuReinforcement';
import {applyAnnualTransaction} from '../annualTransactions';
import {quoteAnnualSpendingPlan} from '../annualSpending';
const reduce=(w,c)=>{const r=reduceEconomyCommand(w,c);expect(r.ok,r.error).toBe(true);return r.world;};
const evaluate=(w,humanTeamId=1)=>{const r=evaluateCpuReinforcements(toAnnualState(w),{humanTeamId});expect(r.ok,r.error).toBe(true);return r;};
it('excludes official FA declaration and overseas departure, preserving rank and histories',()=>{
 const w=faWinter(),declared=reduce(w,declaration(w));
 expect(evaluate(declared).teams[0].roster.playerIds).not.toContain(0);
 let off=overseasMarket();off=reduce(off,overseasDeparture(off));const before=JSON.stringify(off);
 expect(evaluate(off).teams[0].roster.playerIds).not.toContain(0);expect(JSON.stringify(off)).toBe(before);
});
it('excludes finalized retirement but keeps its guaranteed liabilities charged',()=>{
 let w=inSeasonWorld({years:3});w=reduce(w,reserve(w));w=winter(w);w=reduce(w,finish(w));
 const s=toAnnualState(w),before=JSON.stringify(s),r=evaluateCpuReinforcements(s,{humanTeamId:1});expect(r.ok,r.error).toBe(true);
 expect(r.teams[0].roster.playerIds).not.toContain(0);
 expect(quoteAnnualSpendingPlan(s.spending).find(r=>r.teamId===0&&r.season===2027).guaranteeManYen).toBeGreaterThan(0);
 expect(JSON.stringify(s)).toBe(before);
});
it('excludes release with future guarantees and does not restore it through the draft snapshot',()=>{
 let w=faWinter({years:3});w=reduce(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:{id:'release',type:'enter-market',teamId:0,playerId:0,contractId:w.teams[0].players[0].contractId,reason:'release'}});
 const s=toAnnualState(w),before=JSON.stringify(s);expect(evaluate(w).teams[0].roster.playerIds).not.toContain(0);
 expect(quoteAnnualSpendingPlan(s.spending).find(r=>r.teamId===0&&r.season===2027).guaranteeManYen).toBe(12000);expect(JSON.stringify(s)).toBe(before);
});
it('keeps foreign registration restrictions and rejects ineligible FA and missing compensation evidence',()=>{
 const foreigns=Array.from({length:4},(_,i)=>player(i,'左翼手',95,{isForeign:true}));
 const s=fixture(foreigns,[free('foreign','先発',85,{isForeign:true})]);
 expect(report(s).candidates[0]).toMatchObject({status:'skip',registrationReason:'active-registration-unavailable'});
 const bad=fixture([],[free('unqualified','先発',90,{marketEntry:{id:'bad',kind:'domestic-fa',enteredDate:'2026-12-01',originTeamId:0,compensationRank:'C'}})]);
 expect(report(bad).candidates[0].status).toBe('constrained');
 bad.faPool[0].daysOnActiveRoster=1200;bad.faPool[0].marketEntry.compensationRank='A';expect(report(bad).candidates[0].reasons).toContain('compensation-basis-missing');
});
it('preserves a legacy annual migration without requiring new fields or saving derived results',()=>{
 let w=faWinter(),teams=json(w.teams);while(teams.length<12)teams.push({id:teams.length,players:[],farm:[],budget:0});
 for(const t of teams)for(const p of [...t.players,...t.farm]){p.contractSignedYear=2024;p.contractYearsLeft=2;p.contractYears=2;}
 const m=prepareEconomyMigration({...w,teams,year:2025,phase:'season',contractEconomy:undefined},{season:2025,stage:'unstarted-offseason',legacyOffseasonStarted:false});expect(m.ok,JSON.stringify(m.issues)).toBe(true);
 w.contractEconomy.engine.spending.ledger=m.candidate.ledger;delete w.contractEconomy.engine.faExerciseOrigins;delete w.contractEconomy.faExerciseBirth;w=fromAnnualState(w,toAnnualState(w));
 const before=JSON.stringify(w);expect(evaluate(json(w))).toEqual(evaluate(w));expect(JSON.stringify(w)).toBe(before);
});
