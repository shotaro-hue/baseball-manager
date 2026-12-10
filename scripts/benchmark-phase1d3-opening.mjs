import {createServer} from 'vite';
import {isDeepStrictEqual} from 'node:util';
import {writeFile} from 'node:fs/promises';
if(!process.argv[2])throw Error('Usage: node scripts/benchmark-phase1d3-opening.mjs BASELINE_WORKTREE [OUTPUT_JSON]');
const roots=[process.argv[2],process.cwd()],servers=[],modules=[];
try {
 for(const root of roots){const s=await createServer({root,configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});servers.push(s);modules.push(await s.ssrLoadModule('/src/engine/annualGameProgress.js'));}
 const {initialWorld}=await servers[0].ssrLoadModule('/scripts/annual-played/path.js');const w=initialWorld(20261129),times={};
 for(const count of [1,5]) {
  times[count]=[[],[]];let prior;
  for(let i=0;i<3;i++)for(let k=0;k<2;k++) {const b=structuredClone(w),m=modules[k],t=performance.now();const r=m.produceAnnualGames({snapshot:b,request:m.annualGameRequest(b,count),archiveRunId:'same'});times[count][k].push(performance.now()-t);
   if(k===0)prior=r.nextState;else if(!isDeepStrictEqual(prior,r.nextState))throw Error(`outcome differs ${count}`);
  }
 }
 const result={node:process.version,timesMs:times,equal:true,maxRSSKiB:process.resourceUsage().maxRSS};await writeFile(process.argv[3]??'/tmp/phase1d3-opening-comparison.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
} finally {for(const s of servers)await s.close();}
