// Actual played checkpoint suffix. No player/budget/capacity rewriting.
// Human nominations and rookie decisions are an explicit validation-only policy.
import { createServer } from 'vite';
import { readFileSync,writeFileSync,mkdirSync,readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { performance } from 'node:perf_hooks';
const input=process.argv[2],out=process.argv[3]??'/tmp/phase1b-suffix';mkdirSync(out,{recursive:true});
const vite=await createServer({cacheDir:'/tmp/phase1b-validation-vite',server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}});
try {
  const {annualDraftRequest,reduceAnnualDraftRequest,annualRookieProgress}=await vite.ssrLoadModule('/src/engine/annualDraft.js');
  const {rookieRequest,reduceRookieRequest}=await vite.ssrLoadModule('/src/engine/rookieContracts.js');
  const {validateEconomySave}=await vite.ssrLoadModule('/src/engine/economyPersistence.js');
  const {saveGame,loadGame}=await vite.ssrLoadModule('/src/engine/saveload.js');
  const {readRootBody}=await vite.ssrLoadModule('/src/engine/saveRootBodies.js');
  const {openBaseballManagerDb}=await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
  const source=JSON.parse(readFileSync(input,'utf8'));let w=source.world;
  delete source.world;
  if(source.stage!=='market-turn-37'||!w)throw Error('requires actual played turn37 checkpoint');
  globalThis.indexedDB=new IDBFactory();const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:(_k,f)=>Promise.resolve().then(f)}}});
  const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
  console.log('loaded actual checkpoint');
  const sourceDigest=createHash('sha256');
  function hashSources(dir){for(const e of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const path=`${dir}/${e.name}`;if(e.isDirectory()&&e.name!=='__tests__')hashSources(path);else if(e.isFile()&&/\.(js|jsx|json)$/.test(e.name)&&!e.name.includes('.test.'))sourceDigest.update(path+'\0').update(readFileSync(path)).update('\0');}}
  hashSources('src');
  const report={source:input,node:process.version,productionSourceHash:sourceDigest.digest('hex'),seed:source.seed,policy:{humanDraft:'explicit full automatic nomination (validation only)',humanRookies:'reserve if official admission succeeds, otherwise explicitly decline (validation only)'},sourceHash:hash(w),metrics:[]};
  async function persist(label) {
    console.log(`persist:${label}`);
    const t=performance.now();validateEconomySave(w);const validated=performance.now();
    const saved=await saveGame(w,{skipCompression:true,...(report.metrics.length===0?{initialCareerLogs:source.careers}: {})});if(!saved.ok)throw Error(`${label}:save:${saved.reason}`);
    const serialized=performance.now(),cold=await loadGame();if(!cold)throw Error('cold load failed');
    if(hash(cold.offseasonPlan)!==hash(w.offseasonPlan)||hash(cold.contractEconomy)!==hash(w.contractEconomy))throw Error('cold canonical mismatch');
    w=cold;const rootPayloadBytes=Buffer.byteLength(await readRootBody(storage.get('baseball_manager_v1')));
    report.metrics.push({label,rootPayloadBytes,validationMs:validated-t,saveMs:serialized-validated,restoreMs:performance.now()-serialized,rootBytes:Buffer.byteLength(storage.get('baseball_manager_v1')??''),rss:process.memoryUsage().rss});
  }
  await persist('actual-market37');delete source.careers;
  for(const type of ['prepare','start','auto','cpu-contracts']) {
    console.log(`reduce:${type}`);
    const request=annualDraftRequest(w,{type}),retryBase=structuredClone(w),t=performance.now(),a=reduceAnnualDraftRequest(w,request),firstMs=performance.now()-t,second=performance.now(),b=reduceAnnualDraftRequest(retryBase,request),secondMs=performance.now()-second;
    if(!a.ok||!b.ok)throw Error(`${type}:${a.error??b.error}`);
    if(hash(a.world.offseasonPlan)!==hash(b.world.offseasonPlan)||hash(a.world.contractEconomy)!==hash(b.world.contractEconomy))throw Error('retry mismatch');
    w=a.world;report.metrics.push({label:type,samplesMs:[firstMs,secondMs],rss:process.memoryUsage().rss});await persist(type);
    const replay=reduceAnnualDraftRequest(w,request);if(!replay.ok||!replay.replayed)throw Error('replay failed');
  }
  for(const e of annualRookieProgress(w).humanPending) {
    let r=reduceRookieRequest(w,rookieRequest(w,{type:'reserve',playerId:e.player.id}));
    if(!r.ok)r=reduceRookieRequest(w,rookieRequest(w,{type:'decline',playerId:e.player.id}));
    if(!r.ok)throw Error(r.error);w=r.world;await persist(`human-${e.player.id}`);
  }
  const r=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'handoff'}));if(!r.ok)throw Error(r.error);w=r.world;await persist('handoff');
  const progress=annualRookieProgress(w);report.entries=progress.entries.map(e=>({teamId:e.teamId,playerId:e.player.id,status:e.status,salary:e.salary,development:e.development}));report.complete=progress.complete;
  report.candidates=w.offseasonPlan.draftPool.length;report.peakRssBytes=process.resourceUsage().maxRSS*1024;report.finalHash=hash(w);
  const db=await openBaseballManagerDb();report.logicalIdbBytes=await new Promise((resolve,reject)=>{const tx=db.transaction([...db.objectStoreNames],'readonly');let bytes=0;for(const name of db.objectStoreNames){const r=tx.objectStore(name).getAll();r.onsuccess=()=>bytes+=Buffer.byteLength(JSON.stringify(r.result));}tx.oncomplete=()=>resolve(bytes);tx.onerror=()=>reject(tx.error);});db.close();
  writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));writeFileSync(`${out}/final.json`,JSON.stringify(w));console.log(JSON.stringify({complete:report.complete,candidates:report.candidates,entries:report.entries,metrics:report.metrics}));
} finally {await vite.close();}
