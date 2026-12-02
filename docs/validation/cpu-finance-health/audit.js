// npx vite-node docs/validation/cpu-roster-health/audit.js <output.json> [seed ...]
// Compare #568's fixture with an explicit revenue-backed initial/next policy. No match Worker.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createFarmRng} from '../../../src/engine/farmSchedule';
import {createInitialTeams} from '../../../src/engine/bootstrapTeams';
import {forecastInitialAnnualBudget,OPERATING_SURPLUS_BUDGET_SETTINGS} from '../../../src/engine/annualBudgetForecast';
import {generateSeasonSchedule} from '../../../src/engine/scheduleGen';
import {ownedDraftCurrent} from '../../../src/engine/draftReports';
import {closedPostseasonWorld,closeNativePostseason} from '../../../src/engine/__tests__/fixtures/openOffseason';
import {openOffseasonRequest,reduceOpenOffseasonRequest} from '../../../src/engine/annualOpenOffseason';
import {yearEndRetirementCandidates,yearEndRetirementsId} from '../../../src/engine/annualYearEndRetirements';
import {growthCommand} from '../../../src/engine/__tests__/fixtures/yearEndGrowth';
import {wrap} from '../../../src/engine/__tests__/fixtures/annualRetirements';
import {reduceOffseasonPostingRequest,offseasonPostingRequest} from '../../../src/engine/humanPosting';
import {createAnnualNewGameWorld,reduceEconomyCommand,toAnnualState} from '../../../src/engine/contractEconomy';
import {cpuContractsRequest} from '../../../src/engine/annualCpuContracts';
import {evaluateCpuReinforcements} from '../../../src/engine/annualCpuReinforcement';
import {quoteAnnualSpendingPlan} from '../../../src/engine/annualSpending';
import {contractEmploymentAt} from '../../../src/engine/contractLedger';
import {isIkuseiPlayer} from '../../../src/engine/rosterCapacity';
import {roleOf} from '../../../src/engine/rosterPlanning';
const assert=r=>{if(!r.ok)throw Error(r.error);return r.world;};
const results=[];
const candidate=process.env.OPERATING_BUDGET==='1';
const inputKeys=['id','teamId','name','age','pos','subtype','isPitcher','salary','isIkusei','育成','ikuseiYears','potential','batting','pitching','stats','contractYearsLeft','contractSignedYear','contractId','personality','trust','hometown','serviceYears'];
for(const seed of process.argv.slice(3).map(Number)) {
 const old=Math.random;Math.random=createFarmRng(['cpu-reinforcement',seed]);
 try {
  const stages=[];
  const capture=(stage,w)=>{
   const s=toAnnualState(w),future=contractEmploymentAt(s.spending.ledger,`${w.year+1}-02-01`);
   stages.push({stage,marketSize:s.faPool.length,teams:s.teams.filter(t=>t.id!==w.myId).map(t=>{
    const all=[...t.players,...t.farm],controlled=all.filter(p=>!isIkuseiPlayer(p));
    const futurePlayers=future.filter(e=>e.teamId===t.id).map(e=>all.find(p=>p.id===e.contract.playerId)).filter(Boolean);
    return {teamId:t.id,name:t.name,controlled:controlled.length,development:all.length-controlled.length,
     positions:controlled.reduce((a,p)=>(a[roleOf(p)]=(a[roleOf(p)]??0)+1,a),{}),
     nextControlled:future.filter(e=>e.teamId===t.id&&e.registrationType!=='development').length,
     futurePlayers:futurePlayers.map(p=>({id:p.id,age:p.age,development:isIkuseiPlayer(p),role:roleOf(p),ability:ownedDraftCurrent(p),potential:p.potential})),
     finance:t.clubFinance,
     salary:all.reduce((n,p)=>n+p.salary,0),budgetRows:quoteAnnualSpendingPlan(s.spending).filter(r=>r.teamId===t.id)};
   })});
  };
  const teams=createInitialTeams();let w,initialEvidence;
  if(candidate){
   const initial=forecastInitialAnnualBudget(teams,2026,{...OPERATING_SURPLUS_BUDGET_SETTINGS,supports:teams.map(t=>({teamId:t.id,supportManYen:0}))});
   initialEvidence=initial.evidence;
   w=createAnnualNewGameWorld({teams,faPool:[],myId:0,saveId:'budget-forecast',season:2026,policy:initial.quote,randomRoot:{algorithmVersion:1,seed:'budget-forecast'}});
   w.schedule=generateSeasonSchedule(w.year,w.teams);w=closeNativePostseason(w);
  }else w=closedPostseasonWorld(teams);
  capture('closed-season',w);
  w=assert(reduceOpenOffseasonRequest(w,openOffseasonRequest(w)));capture('open-budget',w);
  const decisions=yearEndRetirementCandidates(toAnnualState(w),w.myId).filter(p=>p.teamId===w.myId).map(p=>({playerId:p.playerId,choice:'accept'}));
  w=assert(reduceEconomyCommand(w,wrap(w,{id:yearEndRetirementsId(w.year),type:'prepare-year-end-retirements',humanTeamId:w.myId,decisions})));capture('retired',w);
  w=assert(reduceEconomyCommand(w,growthCommand(w)));capture('demands',w);
  const pre=toAnnualState(w),inputs=pre.teams.filter(t=>t.id!==w.myId).flatMap(t=>[...t.players,...t.farm].map(p=>({teamId:t.id,...p})));
  w=assert(reduceOffseasonPostingRequest(w,offseasonPostingRequest(w)));capture('posted',w);
  w=assert(reduceEconomyCommand(w,cpuContractsRequest(w)));capture('cpu-contracts-and-market',w);
  const s=toAnnualState(w),evaluation=evaluateCpuReinforcements(s,{humanTeamId:w.myId});if(!evaluation.ok)throw Error(evaluation.error);
  const receipt=s.transactions.find(t=>t.cpuContracts).cpuContracts;
  results.push({seed,candidate,initialEvidence,stages,departures:{retirements:s.retirementReservations,posting:s.postingDepartures},
   players:receipt.rows.map(r=>({input:Object.fromEntries(Object.entries(inputs.find(p=>p.id===r.playerId)).filter(([k])=>inputKeys.includes(k))),...r})),
   evaluation:evaluation.teams.map(t=>({teamId:t.teamId,roster:t.roster,needs:t.needs,plan:t.plan,candidateReasons:t.candidates.reduce((a,c)=>(c.reasons.forEach(r=>a[r]=(a[r]??0)+1),a),{}),candidateStatuses:t.candidates.reduce((a,c)=>(a[c.status]=(a[c.status]??0)+1,a),{})}))});
  const output=JSON.stringify(results,null,2)+'\n';
  writeFileSync(process.argv[2],process.argv[2].endsWith('.gz')?gzipSync(output):output);
  console.log(JSON.stringify({seed,teams:stages.at(-1).teams.map(t=>({id:t.teamId,n:t.nextControlled,salary:t.budgetRows[0].salaryManYen,left:t.budgetRows[0].remainingManYen,plan:evaluation.teams.find(e=>e.teamId===t.teamId).plan.playerIds.length}))}));
 }finally{Math.random=old;}
}
