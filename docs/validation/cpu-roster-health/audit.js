// npx vite-node docs/validation/cpu-roster-health/audit.js <output.json> [seed ...]
// Same real roster and partial annual producers as PR #567; no match Worker.
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createFarmRng} from '../../../src/engine/farmSchedule';
import {createInitialTeams} from '../../../src/engine/bootstrapTeams';
import {closedPostseasonWorld} from '../../../src/engine/__tests__/fixtures/openOffseason';
import {openOffseasonRequest,reduceOpenOffseasonRequest} from '../../../src/engine/annualOpenOffseason';
import {yearEndRetirementCandidates,yearEndRetirementsId} from '../../../src/engine/annualYearEndRetirements';
import {growthCommand} from '../../../src/engine/__tests__/fixtures/yearEndGrowth';
import {wrap} from '../../../src/engine/__tests__/fixtures/annualRetirements';
import {reduceOffseasonPostingRequest,offseasonPostingRequest} from '../../../src/engine/humanPosting';
import {reduceEconomyCommand,toAnnualState} from '../../../src/engine/contractEconomy';
import {cpuContractsRequest} from '../../../src/engine/annualCpuContracts';
import {evaluateCpuReinforcements} from '../../../src/engine/annualCpuReinforcement';
import {quoteAnnualSpendingPlan} from '../../../src/engine/annualSpending';
import {contractEmploymentAt} from '../../../src/engine/contractLedger';
import {isIkuseiPlayer} from '../../../src/engine/rosterCapacity';
import {roleOf} from '../../../src/engine/rosterPlanning';
const assert=r=>{if(!r.ok)throw Error(r.error);return r.world;};
const results=[];
const inputKeys=['id','teamId','name','age','pos','subtype','isPitcher','salary','isIkusei','育成','ikuseiYears','potential','batting','pitching','stats','contractYearsLeft','contractSignedYear','contractId','personality','trust','hometown','serviceYears'];
for(const seed of process.argv.slice(3).map(Number)) {
 const old=Math.random;Math.random=createFarmRng(['cpu-reinforcement',seed]);
 try {
  const stages=[];
  const capture=(stage,w)=>{
   const s=toAnnualState(w),future=contractEmploymentAt(s.spending.ledger,`${w.year+1}-02-01`);
   stages.push({stage,marketSize:s.faPool.length,teams:s.teams.filter(t=>t.id!==w.myId).map(t=>{
    const all=[...t.players,...t.farm],controlled=all.filter(p=>!isIkuseiPlayer(p));
    return {teamId:t.id,name:t.name,controlled:controlled.length,development:all.length-controlled.length,
     positions:controlled.reduce((a,p)=>(a[roleOf(p)]=(a[roleOf(p)]??0)+1,a),{}),
     nextControlled:future.filter(e=>e.teamId===t.id&&e.registrationType!=='development').length,
     salary:all.reduce((n,p)=>n+p.salary,0),budgetRows:quoteAnnualSpendingPlan(s.spending).filter(r=>r.teamId===t.id)};
   })});
  };
  let w=closedPostseasonWorld(createInitialTeams());capture('closed-season',w);
  w=assert(reduceOpenOffseasonRequest(w,openOffseasonRequest(w)));capture('open-budget',w);
  const decisions=yearEndRetirementCandidates(toAnnualState(w),w.myId).filter(p=>p.teamId===w.myId).map(p=>({playerId:p.playerId,choice:'accept'}));
  w=assert(reduceEconomyCommand(w,wrap(w,{id:yearEndRetirementsId(w.year),type:'prepare-year-end-retirements',humanTeamId:w.myId,decisions})));capture('retired',w);
  w=assert(reduceEconomyCommand(w,growthCommand(w)));capture('demands',w);
  const pre=toAnnualState(w),inputs=pre.teams.filter(t=>t.id!==w.myId).flatMap(t=>[...t.players,...t.farm].map(p=>({teamId:t.id,...p})));
  w=assert(reduceOffseasonPostingRequest(w,offseasonPostingRequest(w)));capture('posted',w);
  w=assert(reduceEconomyCommand(w,cpuContractsRequest(w)));capture('cpu-contracts-and-market',w);
  const s=toAnnualState(w),evaluation=evaluateCpuReinforcements(s,{humanTeamId:w.myId});if(!evaluation.ok)throw Error(evaluation.error);
  const receipt=s.transactions.find(t=>t.cpuContracts).cpuContracts;
  results.push({seed,stages,departures:{retirements:s.retirementReservations,posting:s.postingDepartures},
   players:receipt.rows.map(r=>({input:Object.fromEntries(Object.entries(inputs.find(p=>p.id===r.playerId)).filter(([k])=>inputKeys.includes(k))),...r})),
   evaluation:evaluation.teams.map(t=>({teamId:t.teamId,roster:t.roster,needs:t.needs,plan:t.plan,candidateStatuses:t.candidates.reduce((a,c)=>(a[c.status]=(a[c.status]??0)+1,a),{})}))});
  const output=JSON.stringify(results,null,2)+'\n';
  writeFileSync(process.argv[2],process.argv[2].endsWith('.gz')?gzipSync(output):output);
  console.log(JSON.stringify({seed,teams:stages.at(-1).teams.map(t=>({id:t.teamId,n:t.nextControlled,salary:t.budgetRows[0].salaryManYen,left:t.budgetRows[0].remainingManYen,plan:evaluation.teams.find(e=>e.teamId===t.teamId).plan.playerIds.length}))}));
 }finally{Math.random=old;}
}
