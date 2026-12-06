// Explicit synthetic 12-club benchmark; Node/fake-IDB is not iPhone performance.
import { createServer } from 'vite';
import { IDBFactory } from 'fake-indexeddb';
import { performance } from 'node:perf_hooks';
import { writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const out=process.argv[2]??'/tmp/phase1a-benchmark.json';
const root=resolve(process.env.FA_COMPENSATION_BENCH_ROOT??process.cwd());
const vite=await createServer({root,server:{middlewareMode:true,hmr:false,ws:false}});
const result={synthetic:true,node:process.version,clubs:12,playersPerClub:65,compression:false,metrics:[]};
const measure=(label,op)=>{const t=performance.now(),r=op();result.metrics.push({label,ms:performance.now()-t,rssBytes:process.memoryUsage().rss});return r;};
try{
 const {compensationWorld,offerAndAnswer,competingCompensationWorld}=await vite.ssrLoadModule('/src/engine/__tests__/fixtures/faCompensationWorld.js');
 const {toAnnualState}=await vite.ssrLoadModule('/src/engine/contractEconomy.js');
 const {reduceCompensationRequest,compensationRequest,faCompensationProgress,faPersonnelCandidates,suggestFaProtection}=await vite.ssrLoadModule('/src/engine/annualFaCompensation.js');
 const {validateEconomySave}=await vite.ssrLoadModule('/src/engine/economyPersistence.js');
 let w=measure('fixture-and-official-market',()=>offerAndAnswer(compensationWorld({clubs:12,count:65,humanTeamId:1})));
 result.fixtureSha256=createHash('sha256').update(JSON.stringify(w)).digest('hex');
 result.sourceSha256=createHash('sha256').update(['annualFaCompensation.js','annualTransactions.js','faPersonnel.js'].map(p=>readFileSync(resolve(root,'src/engine',p),'utf8')).join('\n')).digest('hex');
 const beforeBytes=Buffer.byteLength(JSON.stringify(w));
 const r=measure('cpu-protection-and-pending-human',()=>reduceCompensationRequest(w,compensationRequest(w)));
 if(!r.ok)throw Error(r.error);w=r.world;let s=toAnnualState(w),c=faCompensationProgress(s).pending[0];
 measure('protection-generation',()=>suggestFaProtection(s,c.proposalId));
 const candidates=measure('personnel-candidate-evaluation',()=>faPersonnelCandidates(s,c.proposalId));result.candidates=candidates.length;
 const pick=candidates.find(c=>c.ok);if(!pick)throw Error('expected viable candidate');
 const settled=measure('personnel-official-settlement',()=>reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:0,selections:[{proposalId:c.proposalId,teamId:1,playerId:pick.player.id}]})));
 if(!settled.ok)throw Error(settled.error);w=settled.world;
 measure('world-validation',()=>validateEconomySave(w));
 const multi=competingCompensationWorld({clubs:12,recipientCount:65,standings:'valid'});
 const multiple=measure('multiple-club-official-settlement',()=>reduceCompensationRequest(multi,compensationRequest(multi)));
 if(!multiple.ok || !faCompensationProgress(toAnnualState(multiple.world)).complete)throw Error(multiple.error??'multi pending');
 const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
 globalThis.indexedDB=new IDBFactory();
 const {saveGame,loadGame}=await vite.ssrLoadModule('/src/engine/saveload.js');
 let t=performance.now();const saved=await saveGame(w,{skipCompression:true});if(!saved.ok)throw Error(JSON.stringify(saved));result.metrics.push({label:'save-fake-idb',ms:performance.now()-t});
 t=performance.now();const cold=await loadGame();validateEconomySave(cold);result.metrics.push({label:'load-and-validate',ms:performance.now()-t});
 result.rootBeforeBytes=beforeBytes;result.rootAfterBytes=Buffer.byteLength(JSON.stringify(w));result.growthBytes=result.rootAfterBytes-beforeBytes;
 result.localStorageLogicalBytes=[...storage.values()].reduce((n,v)=>n+Buffer.byteLength(v),0);
 result.indexedDbLogicalBytes=0;
 for(const info of await indexedDB.databases()){
   const db=await new Promise((resolve,reject)=>{const q=indexedDB.open(info.name);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
   for(const name of db.objectStoreNames){
     const values=await new Promise((resolve,reject)=>{const q=db.transaction(name).objectStore(name).getAll();q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);});
     result.indexedDbLogicalBytes+=Buffer.byteLength(JSON.stringify(values));
   }db.close();
 }
 result.maximumRssBytes=process.resourceUsage().maxRSS*1024;
 result.complete=faCompensationProgress(toAnnualState(cold)).complete;
 writeFileSync(out,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}finally{await vite.close();}
