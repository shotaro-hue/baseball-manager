// Test setup only: generated real rosters and the product producer for every round.
// UI/CAS/cold-load acceptance is owned by the browser cases, not this setup.
import { createServer } from 'vite';
import { mkdir,writeFile } from 'node:fs/promises';
const out=process.argv[2];if(!out)throw Error('fixture output directory required');
await mkdir(out,{recursive:true});
const server=await createServer({configFile:false,cacheDir:`${out}/vite-cache`,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try {
 const {initialWorld}=await server.ssrLoadModule('/scripts/annual-played/path.js');
 const {produceAnnualGames,annualGameRequest}=await server.ssrLoadModule('/src/engine/annualGameProgress.js');
 let w=initialWorld(20261129);
 if(process.argv[3]==='--unavailable-only') {
 const unavailable=structuredClone(w),pair=unavailable.schedule[1].matchups.find(m=>[m.homeId,m.awayId].includes(w.myId));
 unavailable.teams.filter(t=>[pair.homeId,pair.awayId].includes(t.id)).forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injuryDaysLeft=2;p.injury='受入用の負傷';}));
 await writeFile(`${out}/unavailable.json`,JSON.stringify(unavailable));
 const human=structuredClone(w);
 const club=human.teams.find(t=>t.id===w.myId);
 [...club.players,...club.farm].forEach(p=>{p.injuryDaysLeft=2;p.injury='受入用の負傷';});
 await writeFile(`${out}/unavailable-human.json`,JSON.stringify(human));
 } else {
 const play=count=>{w=produceAnnualGames({snapshot:w,request:annualGameRequest(w,count),archiveRunId:'browser-setup'}).nextState;};
 const put=label=>writeFile(`${out}/${label}.json`,JSON.stringify(w));
 while(w.gameDay<w.allStarTriggerDay)play(Math.min(11,w.allStarTriggerDay-w.gameDay));
 await put('special');play(5);
 while(w.gameDay<143)play(Math.min(11,143-w.gameDay));
 await put('final');play(1);await put('postseason');play(5);await put('ps-mid');
 console.log(JSON.stringify({round:w.gameDay,phase:w.offseasonPlan.playoff.phase,maxRSSKiB:process.resourceUsage().maxRSS}));
 }
} finally {await server.close();}
