// Validation only: actual Worker handler via Node message shim, real full-format
// save/strict readback/CAS with fake-IDB. No long-lived owner, source overlay,
// or browser/React latency claim. Compare separate checkouts and processes.
import { createServer } from 'vite';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const [rootArg, input, output, mode, yearsArg] = process.argv.slice(2);
const root = resolve(rootArg), years = Number(yearsArg);
assert(['flat','worker-only'].includes(mode) && [0, 5].includes(years));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = v => Buffer.byteLength(JSON.stringify(v));
const storage = new Map();
globalThis.localStorage = {getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
globalThis.indexedDB = new IDBFactory(); globalThis.IDBKeyRange = IDBKeyRange;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:(_n,fn)=>Promise.resolve().then(fn)}}});
const vite = await createServer({root,configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]},
  server:{middlewareMode:true,watch:null},plugins:[{name:'no-websocket',configureServer(s){s.ws.listen=()=>{};}}]});
try {
  const {saveGame,loadGame,commitEconomyCandidate} = await vite.ssrLoadModule('/src/engine/saveload.js');
  const {matchHistoryForSave,nextSeasonMatchHistory} = await vite.ssrLoadModule('/src/engine/matchHistory.js');
  const {canonicalHash,fingerprintWorld} = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
  const {annualGameRequest,validateAnnualGameCandidate} = await vite.ssrLoadModule('/src/engine/annualGameProgress.js');
  const {createSeasonProgressProtocol,validateSeasonProgressReply} = await vite.ssrLoadModule('/src/workers/seasonProgressProtocol.js');
  const {createBattedBallReceiptRun,flushBattedBallReceipts} = await vite.ssrLoadModule('/src/engine/battedBallReceipts.js');
  const {seeded} = await vite.ssrLoadModule('/scripts/annual-played/path.js');
  const prepare = mode==='worker-only' ? (await vite.ssrLoadModule('/src/workers/annualWorkerHistory.js')).prepareAnnualWorkerHistory : ()=>null;
  let source = await readFile(input); assert.equal(sha(source),'d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9');
  let full = JSON.parse(source); source=null;
  let unit = nextSeasonMatchHistory(full,full.year,full.schedule,full.myId).scheduleArchive.at(-1);
  full.scheduleArchive = Array.from({length:years},(_,i)=>matchHistoryForSave({scheduleArchive:[{...structuredClone(unit),year:full.year-years+i}]}).scheduleArchive[0]); unit=null;
  assert((await saveGame(full)).ok); full=await loadGame(); assert(full);
  const before=fingerprintWorld(full).hash, archiveHash=canonicalHash(full.scheduleArchive);
  const request=annualGameRequest(full,1), protocol=createSeasonProgressProtocol(full,{taskId:'worker-only-probe',sessionToken:1});
  const run=createBattedBallReceiptRun({saveId:full.saveId,runId:'worker-only-probe-run',previousReceipt:full.battedBallReceipt??null});
  let done;
  globalThis.self={postMessage(msg){const copy=structuredClone(msg);validateSeasonProgressReply(copy.payload,protocol);
    if(copy.type==='ARCHIVE_CHUNK')run.append(copy.payload.chunk);else if(['DONE','ERROR'].includes(copy.type))done=copy;}};
  await vite.ssrLoadModule('/src/workers/seasonBatchWorker.js');
  globalThis.gc?.();
  const t=performance.now(), plan=prepare(full);
  if(mode==='worker-only')assert.equal(!!plan,years>0);
  const start={type:'START',payload:{taskId:protocol.taskId,protocol,snapshot:plan?.snapshot??full,archiveRunId:run.runId,mode:'singleDay',count:1}};
  const realNow=Date.now;Date.now=()=>1800000000000;
  try{seeded(20261129,'worker-only-final',()=>self.onmessage({data:structuredClone(start)}));}finally{Date.now=realNow;}
  const afterWorker=performance.now();assert.equal(done?.type,'DONE',done?.payload?.message);
  let result=done.payload.result;plan?.verify(result);
  const receipt=await run.seal(result.archiveRun);assert.notEqual(receipt.coverage,'incomplete');
  result={...result,nextState:{...result.nextState,battedBallReceipt:receipt}};
  if(plan)result=plan.restore(result);
  validateAnnualGameCandidate(full,request,result);
  const afterSealValidate=performance.now();
  let live=full;
  const expected={saveId:full.saveId,epoch:full.contractEconomy.epoch,baseRevision:full.contractEconomy.revision,sessionToken:1,progressToken:0};
  const bindings={readCurrent:()=>({world:live,sessionToken:1,progressToken:0}),adopt:async(w,_ack,canAdopt)=>{assert(canAdopt());live=w;return true;}};
  const commit=await commitEconomyCandidate(result.nextState,expected,bindings,{dirtyScopes:['matchHistory','seasonHistory','news','mailbox']});
  assert(commit.ok,JSON.stringify(commit));run.adopt(); await flushBattedBallReceipts(live.battedBallReceipt,{saveId:live.saveId});
  const finish=performance.now();
  const afterMemory=process.memoryUsage();globalThis.gc?.();const retainedHeap=process.memoryUsage().heapUsed;
  const fingerprint=fingerprintWorld(live), cold=await loadGame();assert(cold);assert.equal(fingerprintWorld(cold).hash,fingerprint.hash);
  assert.equal(canonicalHash(cold.scheduleArchive),archiveHash);assert.equal(canonicalHash(full.scheduleArchive),archiveHash);
  const record={mode,years,fixtureSha256:'d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9',
    snapshotBefore:before,resultHash:fingerprint.hash,components:Object.keys(fingerprint.components).length,archiveHash,
    workerInputJsonBytes:bytes(start),workerReplyJsonBytes:bytes(done),workerMs:afterWorker-t,sealAndValidationMs:afterSealValidate-afterWorker,
    commitAndFlushMs:finish-afterSealValidate,totalMs:finish-t,retainedHeap,afterMemory,maxRSSKiB:process.resourceUsage().maxRSS,
    limitations:'Actual final-round fixture + repeated (synthetic) past seasons. Node transport and fake-IDB, synchronous adoption bindings, not native browser or real multi-year play.'};
  await writeFile(output,JSON.stringify(record,null,2)+'\n');console.log(JSON.stringify(record));
}finally{delete globalThis.self;await vite.close();}
