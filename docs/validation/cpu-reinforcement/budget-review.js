// npx vite-node docs/validation/cpu-reinforcement/budget-review.js <world.json> <result.json> <reviewed-evaluator.js>
// git show 096ee3b2:src/engine/annualCpuReinforcement.js > /tmp/reviewed-evaluator.js
// Generate the immutable input with CPU_REINFORCEMENT_SOURCE=<world.json> and
// tests/cpu-reinforcement.integration.test.js at the reviewed HEAD.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {toAnnualState} from '../../../src/engine/contractEconomy';
import {evaluateCpuReinforcements} from '../../../src/engine/annualCpuReinforcement';
import {applyAnnualTransaction} from '../../../src/engine/annualTransactions';
import {quoteAnnualSpendingPlan} from '../../../src/engine/annualSpending';
const reviewedHead='096ee3b2b4c53ac04fedd9ecfbc814229dde0dbe';
const worldText=readFileSync(process.argv[2],'utf8'),world=JSON.parse(worldText),state=toAnnualState(world);
const source=readFileSync(process.argv[4],'utf8');
const engine=resolve(dirname(fileURLToPath(import.meta.url)),'../../../src/engine');
const dir=mkdtempSync(resolve(tmpdir(),'cpu567-review-'));
try {
 // Keep the reviewed evaluator body exactly; relocate only its imports to the
 // same unchanged engine dependencies used by the repaired evaluator.
 const baseline=source.replace(/from '([^']+)'/g,(match,path)=>path.startsWith('.')?`from '${resolve(engine,path)}'`:match);
 const baselinePath=resolve(dir,'baseline.js');writeFileSync(baselinePath,baseline);
 const old=await import(baselinePath),results={};
 const commonRows=quoteAnnualSpendingPlan(state.spending);
 for(const [name,evaluate] of [['before',old.evaluateCpuReinforcements],['after',evaluateCpuReinforcements]]) {
  const start=performance.now(),r=evaluate(state,{humanTeamId:world.myId});if(!r.ok)throw Error(r.error);
  const elapsedMs=performance.now()-start;
  const teams=[];
  for(const t of r.teams){
   // Every planned proposal goes through the official offer path, in a private
   // state that is never saved, accepted or used by another club's plan.
   let shadow=state;
   for(const p of t.plan.proposals){
    const applied=applyAnnualTransaction(shadow,{id:JSON.stringify(['budget-review',p.id]),type:'offer-fa',proposal:p});
    if(!applied.ok)throw Error(`${name} team ${t.teamId}: ${applied.error}`);shadow=applied.state;
   }
   const count=key=>t.candidates.reduce((acc,c)=>(acc[c[key]]=(acc[c[key]]??0)+1,acc),{});
   teams.push({teamId:t.teamId,controlledCount:t.roster.controlledCount,developmentCount:t.roster.developmentCount,
    planCount:t.plan.playerIds.length,proposalTerms:t.plan.proposals.map(p=>({playerId:p.contract.playerId,name:state.faPool.find(x=>x.id===p.contract.playerId)?.name,
     salary:p.contract.annualSalaryManYen,years:p.contract.termYears})),candidateStatuses:count('status'),
    candidateConstraintReasons:[...new Set(t.candidates.filter(c=>c.status==='constrained').flatMap(c=>c.reasons))],
    skippedReasons:t.plan.skipped.reduce((acc,c)=>(acc[c.reason]=(acc[c.reason]??0)+1,acc),{}),
    beforeRows:commonRows.filter(row=>row.teamId===t.teamId),afterRows:quoteAnnualSpendingPlan(shadow.spending).filter(row=>row.teamId===t.teamId)});
  }
  results[name]={elapsedMs,teams};
 }
 if(JSON.stringify(world)!==worldText)throw Error('world changed');
 writeFileSync(process.argv[3],JSON.stringify({reviewedHead,sourceSha256:createHash('sha256').update(worldText).digest('hex'),
  reviewedEvaluatorSha256:createHash('sha256').update(source).digest('hex'),marketSize:state.faPool.length,...results},null,2)+'\n');
 console.log(JSON.stringify(Object.fromEntries(Object.entries(results).map(([key,r])=>[key,{elapsedMs:r.elapsedMs,teams:r.teams.map(t=>({id:t.teamId,controlled:t.controlledCount,plan:t.planCount,skipped:t.skippedReasons}))}])),null,2));
}finally{rmSync(dir,{recursive:true,force:true});}
