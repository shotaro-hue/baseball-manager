// Same serialized synthetic input for both implementations. The old run may
// remain pending: its lower time is not successful completion performance.
// node scripts/benchmark-fa-compensation-recovery.mjs ROOT OUTPUT [INPUT]
import { createServer } from 'vite';
import { readFileSync,writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
const [rootArg,outArg,inputArg]=process.argv.slice(2),root=resolve(rootArg??'.'),out=resolve(outArg??'/tmp/fa-recovery.json');
const hash=x=>createHash('sha256').update(x).digest('hex');
const vite=await createServer({root,server:{middlewareMode:true,hmr:false,ws:false}});
try{
 const {toAnnualState}=await vite.ssrLoadModule('/src/engine/contractEconomy.js');
 const {compensationRequest,reduceCompensationRequest,faCompensationProgress}=await vite.ssrLoadModule('/src/engine/annualFaCompensation.js');
 let w;
 if(inputArg)w=JSON.parse(readFileSync(inputArg,'utf8'));
 else{
  const {competingCompensationWorld}=await vite.ssrLoadModule('/src/engine/__tests__/fixtures/faCompensationWorld.js');
  w=competingCompensationWorld({clubs:12,sourceCount:65,recipientCount:65,standings:'tie'});
  writeFileSync(out+'.fixture.json',JSON.stringify(w));
 }
 const fingerprint=hash(JSON.stringify(w));toAnnualState(w);
 const started=performance.now(),r=reduceCompensationRequest(w,compensationRequest(w)),elapsedMs=performance.now()-started;
 if(!r.ok)throw Error(r.error);
 const cold=JSON.parse(JSON.stringify(r.world)),beforeCount=cold.contractEconomy.engine.transactions.length;
 const again=reduceCompensationRequest(cold,compensationRequest(cold));if(!again.ok)throw Error(again.error);
 const result={synthetic:true,node:process.version,fixtureSha256:fingerprint,clubs:w.teams.length,
  currentPlayers:w.teams.flatMap(t=>[...t.players,...t.farm]).length,sourcePlayers:w.teams[1].farm.length,
  obligations:w.contractEconomy.engine.spending.faCompensations.length,
  sourceSha256:hash(['annualFaCompensation.js','annualTransactions.js','faPersonnel.js'].map(p=>readFileSync(resolve(root,'src/engine',p),'utf8')).join('\n')),
  elapsedMs,pending:faCompensationProgress(toAnnualState(r.world)).pending.length,blockers:r.blockers?.length??0,
  reconsideredPlans:r.reconsiderations?.length??0,
  settled:r.world.contractEconomy.engine.spending.faCompensations.map(c=>({proposalId:c.proposalId,resolution:c.resolution})),
  coldReplay:again.replayed,repeatChangedTransactions:again.world.contractEconomy.engine.transactions.length!==beforeCount,
  rootGrowthBytes:Buffer.byteLength(JSON.stringify(r.world))-Buffer.byteLength(JSON.stringify(w)),maximumRssBytes:process.resourceUsage().maxRSS*1024};
 writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await vite.close();}
