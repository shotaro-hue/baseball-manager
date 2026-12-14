import {createServer} from 'vite';
import {isDeepStrictEqual} from 'node:util';
import {readFile,writeFile} from 'node:fs/promises';
if(!process.argv[2])throw Error('Usage: node scripts/benchmark-phase1d3-opening.mjs BASELINE_WORKTREE [OUTPUT_JSON] [SNAPSHOT_JSON]');
const roots=[process.argv[2],process.cwd()],servers=[],modules=[];
const input=process.argv[4];
try {
 for(const [i,root] of roots.entries()){const s=await createServer({root,configFile:false,...(input?{cacheDir:`/tmp/phase1d3-benchmark-${process.pid}-${i}`} : {}),server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});servers.push(s);modules.push(await s.ssrLoadModule('/src/engine/annualGameProgress.js'));}
 // A JSON snapshot is sufficient only for this read-only compute comparison;
 // formal save/cold acceptance continues to use the complete DB checkpoint.
 const w=input?JSON.parse(await readFile(input,'utf8')):(await servers[0].ssrLoadModule('/scripts/annual-played/path.js')).initialWorld(20261129),times={};
 const run=(count,k)=>{const b=structuredClone(w),m=modules[k],t=performance.now();const r=m.produceAnnualGames({snapshot:b,request:m.annualGameRequest(b,count),archiveRunId:'same'});return {ms:performance.now()-t,world:r.nextState};};
 for(const count of [1,5]) {
  times[count]=[[],[]];
  if(input){const a=run(count,0),b=run(count,1);if(!isDeepStrictEqual(a.world,b.world))throw Error(`warmup differs ${count}`);}
  for(let i=0;i<3;i++) {const pair=[];
   for(const k of input&&i%2?[1,0]:[0,1]) {if(input)global.gc?.();const r=run(count,k);times[count][k].push(r.ms);pair[k]=r.world;}
   if(!isDeepStrictEqual(pair[0],pair[1]))throw Error(`outcome differs ${count}`);
  }
  if(input)console.log(`compared ${count} rounds`);
 }
 const result={node:process.version,...(input?{snapshotJson:input,warmupsPerCount:1,alternatingOrder:true,gc:Boolean(global.gc)}:{}),timesMs:times,equal:true,maxRSSKiB:process.resourceUsage().maxRSS};await writeFile(process.argv[3]??'/tmp/phase1d3-opening-comparison.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
} finally {for(const s of servers)await s.close();}
