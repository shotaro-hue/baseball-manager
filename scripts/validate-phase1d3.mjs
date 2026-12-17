// Optional real-roster acceptance. Product producer and formal CAS; no raw game CLI.
import { createServer } from 'vite';
import { mkdir, writeFile, readFile, rename } from 'node:fs/promises';
import { serialize, deserialize } from 'node:v8';
import { isDeepStrictEqual } from 'node:util';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
const out=process.argv[2]??'/tmp/phase1d3';await mkdir(out,{recursive:true});
const rows=new Map();globalThis.localStorage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)};
globalThis.indexedDB=new IDBFactory();globalThis.IDBKeyRange=IDBKeyRange;
const server=await createServer({configFile:false,cacheDir:`${out}/vite-cache`,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
try {
 const {initialWorld}=await server.ssrLoadModule('/scripts/annual-played/path.js');
 const {produceAnnualGames,annualGameRequest}=await server.ssrLoadModule('/src/engine/annualGameProgress.js');
 const {saveGame,loadGame,commitEconomyCandidate}=await server.ssrLoadModule('/src/engine/saveload.js');
 const {createBattedBallReceiptRun,readBattedBallReceipt,flushBattedBallReceipts}=await server.ssrLoadModule('/src/engine/battedBallReceipts.js');
 const {openOffseasonRequest,reduceOpenOffseasonRequest}=await server.ssrLoadModule('/src/engine/annualOpenOffseason.js');
 const {matchHistoryForSave}=await server.ssrLoadModule('/src/engine/matchHistory.js');
 const {openBaseballManagerDb}=await server.ssrLoadModule('/src/engine/baseballManagerDb.js');
 const {readCareerGeneration}=await server.ssrLoadModule('/src/engine/saveGenerations.js');
 const {createEmptyCareerLogSummary,getCareerEntryKey}=await server.ssrLoadModule('/src/engine/careerStats.js');
 const {canonicalNewValidationPlayers}=await import('./phase1d3-lifecycle.mjs');
 if(process.argv[3] && process.argv[3]!=='--lifecycle')throw Error('Generate from initial rosters; JSON-only imports omit archive DB resources.');
 let resume;
 if(process.env.PHASE1D3_RESUME_STORAGE) {
  const dump=deserialize(await readFile(process.env.PHASE1D3_RESUME_STORAGE)),db=await openBaseballManagerDb();
  for(const [name,s] of Object.entries(dump.stores))await new Promise((resolve,reject)=>{
   const tx=db.transaction(name,'readwrite'),store=tx.objectStore(name);
   s.values.forEach((v,i)=>store.keyPath?store.put(v):store.put(v,s.keys[i]));
   tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
  });
  db.close();for(const [k,v] of dump.storage)rows.set(k,v);resume=dump.lifecycle;
 }
 const management=process.env.PHASE1E_MANAGEMENT==='1'?await import('./phase1e-management-acceptance.mjs'):null;
 let w=resume?await loadGame():initialWorld(20261129,{preseason:Boolean(management)});
 if(management&&!resume)w=await management.initialize({server,world:w,out});if(!w)throw Error('checkpoint cold load failed');
 const pendingRuns=[];
 const timings=[],start=performance.now();let current={world:w,sessionToken:1,progressToken:1};
 const commit=async(candidate,resources={}, {inspectArchive=true,coldLoad=true}={})=>{
  const b=current.world;
  const r=await commitEconomyCandidate(candidate,{saveId:b.saveId,epoch:b.contractEconomy.epoch,baseRevision:b.contractEconomy.revision,
   sessionToken:current.sessionToken,progressToken:current.progressToken},{readCurrent:()=>current,adopt:async(world,ack,canAdopt)=>{
    if(!canAdopt())return false;current={...current,world,progressToken:current.progressToken+1};return true;
   }},{dirtyScopes:['matchHistory','seasonHistory','mailbox','news'],...resources});
  if(!r.ok)throw Error(JSON.stringify(r));
  // CAS adoption already reads the published root and strictly hydrates its
  // DB resources. Contract-only acceptance may compare that exact readback;
  // spring/start/games and independent process resumes still explicitly load.
  const cold=coldLoad?await loadGame():current.world;
  const previousIds=new Set([...b.teams.flatMap(t=>[...t.players,...t.farm]),...b.faPool].map(p=>p.id));
  for(const field of ['teams','faPool','contractEconomy','offseasonPlan','seasonHistory','farmCompetition']) {
   let expected=JSON.parse(JSON.stringify(candidate[field]));
   if(field==='teams'&&candidate.year===b.year+1)expected=expected.map(t=>({...t,
    players:canonicalNewValidationPlayers(t.players,previousIds,createEmptyCareerLogSummary()),
    farm:canonicalNewValidationPlayers(t.farm,previousIds,createEmptyCareerLogSummary())}));
   if(!isDeepStrictEqual(cold[field],expected)){await writeFile(`${out}/mismatch-expected-${field}.json`,JSON.stringify(expected));await writeFile(`${out}/mismatch-cold-${field}.json`,JSON.stringify(cold[field]));throw Error(`cold differs: ${field}`);}
  }
  if(resources.careerEntries?.length) {
   const careers=new Map((await readCareerGeneration(cold)).players);
   for(const {playerId,careerEntry} of resources.careerEntries) {
    const actual=careers.get(playerId)?.find(e=>getCareerEntryKey(e)===getCareerEntryKey(careerEntry));
    if(!isDeepStrictEqual(actual,careerEntry))throw Error(`cold career differs: ${playerId}`);
   }
  }
  if(!isDeepStrictEqual(matchHistoryForSave(cold),matchHistoryForSave(candidate)))throw Error('cold history differs');
  if(!inspectArchive&&(!isDeepStrictEqual(candidate.battedBallReceipt,b.battedBallReceipt)||!isDeepStrictEqual(cold.battedBallReceipt,b.battedBallReceipt)))throw Error('contract-only archive reference changed');
  if(inspectArchive&&cold.battedBallReceipt && (await readBattedBallReceipt(cold.battedBallReceipt)).status==='incomplete')throw Error('cold archive incomplete');
  current={...current,world:cold};return cold;
 };
 const checkpoint=async(lifecycle)=>{
  const db=await openBaseballManagerDb(),dump={storage:[...rows],stores:{},lifecycle};
  for(const name of db.objectStoreNames)dump.stores[name]=await new Promise((resolve,reject)=>{
   const tx=db.transaction(name,'readonly'),s=tx.objectStore(name),values=s.getAll(),keys=s.getAllKeys();
   tx.oncomplete=()=>resolve({keys:keys.result,values:values.result});tx.onerror=()=>reject(tx.error);
  });
  db.close();await writeFile(`${out}/checkpoint.tmp`,serialize(dump));await rename(`${out}/checkpoint.tmp`,`${out}/checkpoint.bin`);
 };
 async function play(count,persist=false,label='') {
  const b=w,request=annualGameRequest(b,count),t=performance.now();
  const run=createBattedBallReceiptRun({saveId:b.saveId,runId:`acceptance-${b.contractEconomy.revision}`,previousReceipt:b.battedBallReceipt??null});
  const r=produceAnnualGames({snapshot:b,request,archiveRunId:run?.runId??'acceptance',onArchiveChunk:c=>run?.append(c)});
  const computed=performance.now()-t;
  r.nextState.battedBallReceipt=await run.seal(r.archiveRun);pendingRuns.push(run);
  if(persist) {
   w=await commit(r.nextState);for(const resource of pendingRuns.splice(0))resource.adopt();
   // Browser workers leave the main event loop free for archive projection.
   // This SSR CLI must finish those same jobs before its next synchronous span.
   if(!(await flushBattedBallReceipts(w.battedBallReceipt)).ok)throw Error('archive projection did not finish');
   await writeFile(`${out}/${label}.json`,JSON.stringify(w));
   timings.push({label,computeMs:computed,saveColdMs:performance.now()-t-computed,bytes:Buffer.byteLength(JSON.stringify(w))});
  } else {w=r.nextState;current={...current,world:w};}
  console.log(`${label||'compute'}: round ${w.gameDay}, ${w.offseasonPlan?.playoff?.phase??''} ${(performance.now()-start).toFixed(0)}ms`);
  return r;
 }
 const trigger=w.allStarTriggerDay;
 if(!resume) {
 while(w.gameDay<trigger)await play(Math.min(11,trigger-w.gameDay));
 if(!(await saveGame(w)).ok)throw Error('initial boundary save failed');
 w=await loadGame();current={...current,world:w};await writeFile(`${out}/before.json`,JSON.stringify(w));
 if(w.gameDay<=trigger) {
 const request=annualGameRequest(w,5),a=produceAnnualGames({snapshot:w,request,archiveRunId:'retry'}),b=produceAnnualGames({snapshot:w,request,archiveRunId:'retry'});
 if(!isDeepStrictEqual(a,b))throw Error('retry differs');
 await play(5,true,'after');await play(1,true,'next');
 }
 while(w.gameDay<143)await play(Math.min(11,143-w.gameDay));
 // Persist the base before the final-round CAS; this is the real generated world.
 if(!(await saveGame(w)).ok)throw Error('final boundary base save failed');
 w=await loadGame();current={...current,world:w};await writeFile(`${out}/before-final.json`,JSON.stringify(w));
 await play(1,true,'after-final');
 await play(1,true,'ps-first');await play(5,true,'ps-mid');
 while(!w.offseasonPlan.playoff.champion)await play(40,true,'ps-complete');
 if(management)await checkpoint({needsOpen:true,oldYear:w.year,playoff:w.offseasonPlan.playoff,championships:w.seasonHistory.championships});
 const reduced=reduceOpenOffseasonRequest(w,openOffseasonRequest(w));if(!reduced.ok)throw Error(reduced.error);
 w=await commit(reduced.world);await writeFile(`${out}/offseason.json`,JSON.stringify(w));
 }
 if(resume?.needsOpen) {
  const reduced=reduceOpenOffseasonRequest(w,openOffseasonRequest(w));if(!reduced.ok)throw Error(reduced.error);
  w=await commit(reduced.world);await writeFile(`${out}/offseason.json`,JSON.stringify(w));resume={...resume,needsOpen:false};
 }
 let lifecycle;
 if(process.argv[3]==='--lifecycle') {
  const {validateLifecycle}=await import('./phase1d3-lifecycle.mjs');
  ({world:w,report:lifecycle}=await validateLifecycle({server,world:w,commit,out,checkpoint,resume,onStage:management?.onStage}));
 }
 if(process.env.PHASE1D3_HEALTHY_OPENING==='1'&&w.year>2026&&process.env.PHASE1D3_STOP_AFTER!=='season-start') {
  const {validateHealthyOpening}=await import('./phase1d3-healthy-opening.mjs');
  await validateHealthyOpening({server,getWorld:()=>w,play,out,report:lifecycle,checkpoint});
 }
 if(management)await management.finish({server,world:w,out});
 const archive=await readBattedBallReceipt(w.battedBallReceipt);
 const summary={archive,trigger,gameDay:w.gameDay,phase:w.contractEconomy.clock.phase,stage:w.contractEconomy.cycle.stage,
  seconds:(performance.now()-start)/1000,maxRSSKiB:process.resourceUsage().maxRSS,timings,...(lifecycle?{lifecycle}:{})};
 await writeFile(`${out}/summary.json`,JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
} finally {await server.close();}
