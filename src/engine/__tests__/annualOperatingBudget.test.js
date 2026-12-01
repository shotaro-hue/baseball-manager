import { it, expect } from 'vitest';
import { createInitialTeams } from '../bootstrapTeams';
import { createFarmRng } from '../farmSchedule';
import { createAnnualNewGameWorld, toAnnualState } from '../contractEconomy';
import { forecastNextAnnualBudget } from '../annualBudgetForecast';
import { quoteAnnualSpendingPlan } from '../annualSpending';
import { validateEconomySave } from '../economyPersistence';
import { generateSeasonSchedule } from '../scheduleGen';
import { forecastClubFinance } from '../clubFinance';
const module = () => import('../annualBudgetForecast');
const settings = teams => ({policyVersion:'operating-surplus-v1',allocationPercent:100,smoothingYears:1,maxChangePercent:null,
 supports:teams.map(t=>({teamId:t.id,supportManYen:0}))});
function teams() { const old=Math.random;Math.random=createFarmRng(['cpu-reinforcement',20261130]);try{return createInitialTeams();}finally{Math.random=old;} }
function create(t,q) {return createAnnualNewGameWorld({teams:t,faPool:[],myId:0,saveId:'operating-budget',season:2026,policy:q,
 randomRoot:{algorithmVersion:1,seed:'operating-budget'}});}
it('generates revenue-backed initial approvals instead of the million fixture and carries the same rule to next year',async()=>{
 const {forecastInitialAnnualBudget:initial}=await module();expect(initial).toBeTypeOf('function');
 const t=teams(),before=structuredClone(t),r=initial(t,2026,settings(t)),w=create(t,r.quote);
 w.schedule=generateSeasonSchedule(w.year,w.teams);
 expect(r.quote.authorizations).toHaveLength(96);
 for(const team of t){
  const source=forecastClubFinance(team,w.schedule).operatingSurplus.min;
  expect(r.quote.authorizations.find(a=>a.teamId===team.id&&a.season===2026).approvedManYen).toBe(Math.max(0,source));
 }
 const next=forecastNextAnnualBudget(w);
 expect(next.quote.budgetPolicies.filter(p=>p.season===2027).map(p=>p.approvedManYen))
  .toEqual(r.quote.budgetPolicies.filter(p=>p.season===2026).map(p=>p.approvedManYen));
 const restored=JSON.parse(JSON.stringify(w));expect(validateEconomySave(restored)).toBe('annual');expect(forecastNextAnnualBudget(restored)).toEqual(next);expect(t).toEqual(before);
});
it('keeps the real SB guarantee and initial funding deficit visible under the candidate',async()=>{
 const {forecastInitialAnnualBudget:initial}=await module();expect(initial).toBeTypeOf('function');
 const t=teams(),w=create(t,initial(t,2026,settings(t)).quote),s=toAnnualState(w);
 const sb=quoteAnnualSpendingPlan(s.spending).find(r=>r.teamId===6&&r.season===2026);
 expect(sb.salaryManYen).toBe(723150);expect(sb.remainingManYen).toBeLessThan(0);
 expect(s.spending.ledger.records.filter(r=>r.initialTeamId===6&&r.contract.endSeason>2026)
  .reduce((n,r)=>n+r.contract.annualSalaryManYen,0)).toBe(370000);
});
it('allows explicit unrestricted changes to recover from zero without reinterpreting numeric change limits',async()=>{
 const {quoteAnnualBudgetPolicy:quote}=await import('../annualBudgetPolicy');
 const {budgetForecastWorld}=await import('./fixtures/budgetForecast');const w=budgetForecastWorld();
 const policy={...settings(w.teams),forecasts:w.teams.flatMap(t=>Array.from({length:8},(_,i)=>({teamId:t.id,season:2026+i,
  source:'profile',operatingSurplusesManYen:[i===0?-100:10000],supportManYen:0,previousApprovedManYen:null})))};
 const r=quote(w,policy);expect(r.authorizations.find(r=>r.teamId===0&&r.season===2027).approvedManYen).toBe(10000);
 const old=quote(w,{...policy,maxChangePercent:100});expect(old.authorizations.find(r=>r.teamId===0&&r.season===2027).approvedManYen).toBe(0);
 expect(quote(w,{...policy,forecasts:policy.forecasts.map(f=>({...f,operatingSurplusesManYen:[-100]}))}).authorizations.every(r=>r.approvedManYen===0)).toBe(true);
});
it.each(['missing-policy','incomplete','bad-year','unsupported-smoothing','invalid-percent','duplicate','missing-support'])('refuses %s initial observations without repairing the source',async kind=>{
 const {forecastInitialAnnualBudget:initial}=await module();expect(initial).toBeTypeOf('function');
 let t=teams(),season=2026,p=settings(t);if(kind==='missing-policy')p=undefined;if(kind==='incomplete')t=t.slice(1);
 if(kind==='bad-year')season=0;if(kind==='unsupported-smoothing')p.smoothingYears=3;if(kind==='invalid-percent')p.maxChangePercent=101;if(kind==='duplicate')t=[t[0],...t.slice(0,-1)];if(kind==='missing-support')p.supports.pop();
 const before=structuredClone(t);expect(()=>initial(t,season,p)).toThrow();expect(t).toEqual(before);
});

it('does not cap recovery or retain invented funding after a revenue collapse under the new explicit setting',async()=>{
 const {quoteAnnualBudgetPolicy:quote}=await import('../annualBudgetPolicy');
 const {budgetForecastWorld}=await import('./fixtures/budgetForecast');const w=budgetForecastWorld();
 const policy={...settings(w.teams),forecasts:w.teams.flatMap(t=>Array.from({length:8},(_,i)=>({teamId:t.id,season:2026+i,
  source:'profile',operatingSurplusesManYen:[i===0?100:i===1?10000:1],supportManYen:0,previousApprovedManYen:null})))};
 const a=quote(w,policy).authorizations.filter(a=>a.teamId===0).map(a=>a.approvedManYen);
 expect(a.slice(0,3)).toEqual([100,10000,1]);
 expect(quote(w,{...policy,maxChangePercent:100}).authorizations.filter(a=>a.teamId===0).slice(0,3).map(a=>a.approvedManYen)).toEqual([100,200,1]);
});
