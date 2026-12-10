// Test setup only: generated real rosters and the product producer for every round.
// UI/CAS/cold-load acceptance is owned by the browser cases, not this setup.
import { createServer } from 'vite';
import { mkdir,writeFile } from 'node:fs/promises';
const out=process.argv[2];if(!out)throw Error('fixture output directory required');
await mkdir(out,{recursive:true});
const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try {
 const {initialWorld}=await server.ssrLoadModule('/scripts/annual-played/path.js');
 const {produceAnnualGames,annualGameRequest}=await server.ssrLoadModule('/src/engine/annualGameProgress.js');
 let w=initialWorld(20261129);
 const play=count=>{w=produceAnnualGames({snapshot:w,request:annualGameRequest(w,count),archiveRunId:'browser-setup'}).nextState;};
 const put=label=>writeFile(`${out}/${label}.json`,JSON.stringify(w));
 while(w.gameDay<w.allStarTriggerDay)play(Math.min(11,w.allStarTriggerDay-w.gameDay));
 await put('special');play(5);
 while(w.gameDay<143)play(Math.min(11,143-w.gameDay));
 await put('final');play(1);await put('postseason');play(5);await put('ps-mid');
 console.log(JSON.stringify({round:w.gameDay,phase:w.offseasonPlan.playoff.phase,maxRSSKiB:process.resourceUsage().maxRSS}));
} finally {await server.close();}
