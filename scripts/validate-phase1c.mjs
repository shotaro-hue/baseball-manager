// Actual played checkpoint suffix. No player/budget/capacity rewriting.
// Human nominations and rookie decisions are an explicit validation-only policy.
import { createServer } from 'vite';
import { readFileSync,writeFileSync,mkdirSync,readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { IDBFactory } from 'fake-indexeddb';
import { performance } from 'node:perf_hooks';
const input=process.argv[2],out=process.argv[3]??'/tmp/phase1c-suffix';mkdirSync(out,{recursive:true});
const vite=await createServer({cacheDir:'/tmp/phase1c-validation-vite',server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}});
try {
  const {reduceSpringTransitionRequest,springTransitionRequest,reduceStartAnnualSeasonRequest}=await vite.ssrLoadModule('/src/engine/annualSpring.js');
  const {reduceEconomyCommand}=await vite.ssrLoadModule('/src/engine/contractEconomy.js');
  const {readCareerGeneration}=await vite.ssrLoadModule('/src/engine/saveGenerations.js');
  const {commitEconomyCandidate}=await vite.ssrLoadModule('/src/engine/saveload.js');
  const {annualDraftRequest,reduceAnnualDraftRequest,annualRookieProgress}=await vite.ssrLoadModule('/src/engine/annualDraft.js');
  const {rookieRequest,reduceRookieRequest,snapshotRookieOperationWorld}=await vite.ssrLoadModule('/src/engine/rookieContracts.js');
  const {validateEconomySave}=await vite.ssrLoadModule('/src/engine/economyPersistence.js');
  const {saveGame,loadGame}=await vite.ssrLoadModule('/src/engine/saveload.js');
  const {readRootBody}=await vite.ssrLoadModule('/src/engine/saveRootBodies.js');
  const {openBaseballManagerDb}=await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
  const source=JSON.parse(readFileSync(input,'utf8'));let w=source.world;
  delete source.world;
  if(!['market-turn-37','ready-for-spring'].includes(source.stage)||!w)throw Error('requires actual played turn37 checkpoint');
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
  await persist(source.stage==='ready-for-spring'?'ready-import':'actual-market37');delete source.careers;
  if(source.stage!=='ready-for-spring') {
  // Validation-only explicit GM policy: unrenewed expired human contracts
  // enter the market through the existing formal transaction. No direct edits.
  const {postingApplicationViews}=await vite.ssrLoadModule('/src/engine/annualPostingApplications.js');
  const {postingDecisionRequest,reducePostingDecisionRequest}=await vite.ssrLoadModule('/src/engine/humanPosting.js');
  const humanPrefixStart=performance.now();
  report.policy.humanPosting='explicit reject each pending application (validation only)';
  for(const p of postingApplicationViews((await vite.ssrLoadModule('/src/engine/contractEconomy.js')).toAnnualState(w)).filter(p=>p.teamId===w.myId&&p.status==='pending')) {
    const r=reducePostingDecisionRequest(snapshotRookieOperationWorld(w),postingDecisionRequest(w,p.id,'reject'));if(!r.ok)throw Error(r.error);w=r.world;
  }
  const expired=w.teams.find(t=>t.id===w.myId).players.concat(w.teams.find(t=>t.id===w.myId).farm).filter(p=>p.contractYearsLeft===1);
  report.policy.humanExpiries='explicit enter-market/expiry for all unrenewed expiries (validation only)';
  for(const p of expired) {
    console.log(`formal human expiry:${p.id}`);
    const r=reduceEconomyCommand(snapshotRookieOperationWorld(w),{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,
      transaction:{id:JSON.stringify(['validation-human-expiry',w.year,p.id]),type:'enter-market',teamId:w.myId,playerId:p.id,contractId:p.contractId,reason:'expiry'}});
    if(!r.ok)throw Error(r.error);w=r.world;
  }
  report.humanPrefixMs=performance.now()-humanPrefixStart;
  await persist('human-expiries');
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
  }
  writeFileSync(`${out}/ready.checkpoint.json`,JSON.stringify({stage:'ready-for-spring',seed:source.seed,world:w,careers:(await readCareerGeneration(w)).players.map(([playerId,careerEntries])=>({playerId,careerEntries}))}));
  const before=w,request=springTransitionRequest(w),start=performance.now();
  const candidate=reduceSpringTransitionRequest(w,request);if(!candidate.ok)throw Error(candidate.error);
  report.spring={...candidate.metrics,totalReduceMs:performance.now()-start,joins:candidate.world.contractEconomy.cycle.transitionReceipts.at(-1).joinIds.length};
  const session={world:w,sessionToken:1,progressToken:1};
  const commitStarted=performance.now();
  const committed=await commitEconomyCandidate(candidate.world,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,sessionToken:1,progressToken:1},
    {readCurrent:()=>session,adopt:(world,ack,canAdopt)=>{if(!canAdopt())return false;session.world=world;session.progressToken++;return true;}},{careerEntries:candidate.careerEntries,skipCompression:true});
  report.spring.commitMs=performance.now()-commitStarted;
  if(!committed.ok)throw Error('spring commit:'+JSON.stringify(committed));w=session.world;await persist('spring');
  if(!reduceSpringTransitionRequest(w,request).replayed)throw Error('spring replay failed');
  const same=v=>JSON.stringify(v);
  if(same(w.contractEconomy.budgetPolicies)!==same(before.contractEconomy.budgetPolicies))throw Error('budget approvals changed');
  report.comparison={beforeYear:before.year,afterYear:w.year,beforeRoster:before.teams.reduce((n,t)=>n+t.players.length+t.farm.length,0),afterRoster:w.teams.reduce((n,t)=>n+t.players.length+t.farm.length,0),
    rookieHolds:before.contractEconomy.engine.spending.reservations.filter(h=>h.kind==='rookie').length,remainingHolds:w.contractEconomy.engine.spending.reservations.length,
    budgetApprovalsUnchanged:true,careerPatches:candidate.careerEntries.length,scheduleDays:w.schedule.length,farmYear:w.farmCompetition.year,farmArchives:w.seasonHistory.farmArchives.length,
    matchArchives:w.scheduleArchive.length,clubRows:w.teams.map(t=>({teamId:t.id,roster:t.players.length+t.farm.length,budget:t.budget,rosterIssues:t.springRosterIssues}))};
  const startResult=reduceStartAnnualSeasonRequest(w,{...springTransitionRequest(w),goal:'cs'});if(!startResult.ok)throw Error(startResult.error);w=startResult.world;await persist('season-start');
  const careers=(await readCareerGeneration(w)).players.map(([playerId,careerEntries])=>({playerId,careerEntries}));
  writeFileSync(`${out}/spring.checkpoint.json`,JSON.stringify({stage:'spring',world:w,careers,request}));
  // Export the exact root and logical IDB rows for a separate-process cold read.
  const dumpDb=await openBaseballManagerDb(),dump={storage:[...storage],stores:{}};
  for(const name of dumpDb.objectStoreNames)dump.stores[name]=await new Promise((resolve,reject)=>{const tx=dumpDb.transaction(name,'readonly'),store=tx.objectStore(name),values=store.getAll(),keys=store.getAllKeys();tx.oncomplete=()=>resolve({keyPath:store.keyPath,keys:keys.result,values:values.result});tx.onerror=()=>reject(tx.error);});
  dumpDb.close();writeFileSync(`${out}/storage.json`,JSON.stringify(dump));
  const progress=annualRookieProgress(before);report.entries=progress.entries.map(e=>({teamId:e.teamId,playerId:e.player.id,status:e.status,salary:e.salary,development:e.development}));report.complete=progress.complete;
  report.candidates=before.offseasonPlan.draftPool.length;report.peakRssBytes=process.resourceUsage().maxRSS*1024;report.finalHash=hash(w);
  const db=await openBaseballManagerDb();report.logicalIdbBytes=await new Promise((resolve,reject)=>{const tx=db.transaction([...db.objectStoreNames],'readonly');let bytes=0;for(const name of db.objectStoreNames){const r=tx.objectStore(name).getAll();r.onsuccess=()=>bytes+=Buffer.byteLength(JSON.stringify(r.result));}tx.oncomplete=()=>resolve(bytes);tx.onerror=()=>reject(tx.error);});db.close();
  writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));writeFileSync(`${out}/final.json`,JSON.stringify(w));console.log(JSON.stringify({complete:report.complete,candidates:report.candidates,entries:report.entries.length,metrics:report.metrics}));
} finally {await vite.close();}
