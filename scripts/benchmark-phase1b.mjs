// Run alternating, sequential processes against --root main/current. The seed
// and logical output hashes prove equivalent generation/evaluation inputs.
import { createServer } from 'vite';
import { createHash } from 'node:crypto';
import { performance } from 'node:perf_hooks';
const root=process.argv[2]??process.cwd(),sample=Number(process.argv[3]??0);
const vite=await createServer({root,cacheDir:'/tmp/phase1b-benchmark-'+createHash('sha256').update(root).digest('hex').slice(0,12),optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,ws:false}});
try {
  const {createInitialTeams}=await vite.ssrLoadModule('/src/engine/bootstrapTeams.js');
  const {createFarmRng}=await vite.ssrLoadModule('/src/engine/farmSchedule.js');
  const {initDraftPool}=await vite.ssrLoadModule('/src/engine/draft.js');
  const {ensureDraftEvaluation}=await vite.ssrLoadModule('/src/engine/draftReports.js');
  const {chooseDraftProspect}=await vite.ssrLoadModule('/src/engine/draftRules.js');
  const original=Math.random;Math.random=createFarmRng(['phase1b-baseline','teams']);let teams;
  try{teams=createInitialTeams();}finally{Math.random=original;}
  const context={random:createFarmRng(['phase1b-baseline','draft'])};Math.random=context.random;
  let t=performance.now(),pool;try{pool=initDraftPool(undefined,context);}finally{Math.random=original;}
  const generationMs=performance.now()-t;t=performance.now();
  const evaluation=ensureDraftEvaluation({teams,pool,year:2026,myId:0});const observationMs=performance.now()-t;t=performance.now();
  const picks=teams.map(team=>chooseDraftProspect(team,pool,1,[],{teams,draftPool:pool,rules:{version:2,maxPicks:10},evaluation})?.id??null);
  console.log(JSON.stringify({root,sample,candidates:pool.length,generationMs,observationMs,allTeamsEvaluationMs:performance.now()-t,
    poolHash:createHash('sha256').update(JSON.stringify(pool)).digest('hex'),evaluationHash:createHash('sha256').update(JSON.stringify(evaluation)).digest('hex'),
    picksHash:createHash('sha256').update(JSON.stringify(picks)).digest('hex'),rss:process.memoryUsage().rss,maxRss:process.resourceUsage().maxRSS*1024}));
}finally{await vite.close();}
