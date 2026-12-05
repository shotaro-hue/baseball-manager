// Read-only real played-season checkpoint inspection. Never force FA supply.
import { createServer } from 'vite';
import { readFileSync,writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
const [input,output='/tmp/phase1a-real-compensation.json']=process.argv.slice(2);
if(!input)throw Error('checkpoint path required');
const raw=readFileSync(input), checkpoint=JSON.parse(raw);
const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false}});
try{
 const {toAnnualState}=await vite.ssrLoadModule('/src/engine/contractEconomy.js');
 const {validateEconomySave}=await vite.ssrLoadModule('/src/engine/economyPersistence.js');
 const {compensationRequest,reduceCompensationRequest,faCompensationProgress}=await vite.ssrLoadModule('/src/engine/annualFaCompensation.js');
 const w=checkpoint.world;validateEconomySave(w);const progress=faCompensationProgress(toAnnualState(w));
 const start=performance.now(),r=reduceCompensationRequest(w,compensationRequest(w));if(!r.ok)throw Error(r.error);
 const e=w.contractEconomy;
 const result={realPlayed:true,seed:checkpoint.seed,checkpointStage:checkpoint.stage,inputSha256:createHash('sha256').update(raw).digest('hex'),
  node:process.version,marketPlayers:w.faPool.length,formalOffers:e.decisions.filter(d=>d.kind==='cpu-acquisition').length,
  formalAccepted:e.decisions.filter(d=>d.kind==='cpu-acquisition'&&d.status==='accepted').length,
  compensationCases:progress.cases.length,pending:progress.pending.length,complete:progress.complete,replayed:r.replayed,
  unchanged:r.world===w,compensationMs:performance.now()-start,
  standingsRows:e.engine.faCompensationStandings.find(s=>s.season===w.year)?.teams.length??0,
  standingsBoundToOpening:e.cycle.transitionReceipts.some(t=>t.kind==='open-offseason'&&t.compensationStandings),
  seasonTransitions:0,limitation:'No nonempty real compensation is claimed. Nonempty contract/compensation paths use explicitly synthetic fixtures.'};
 writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await vite.close();}
