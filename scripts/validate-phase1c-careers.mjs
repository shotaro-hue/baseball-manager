// Synthetic formal FA/release -> same-club signing -> atomic spring save.
// Export exact storage so resume-phase1c runs in an independent process.
import {createServer} from 'vite';
import {IDBFactory} from 'fake-indexeddb';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const out=process.argv[2]??'/tmp/phase1c-career-cold';
const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false}});
try {
 const {departedSpring,findSpringPlayer}=await vite.ssrLoadModule('/src/engine/__tests__/fixtures/springCareers.js');
 const {saveGame,loadGame,commitEconomyCandidate,loadPlayerCareerLogById}=await vite.ssrLoadModule('/src/engine/saveload.js');
 const {springTransitionRequest,reduceSpringTransitionRequest}=await vite.ssrLoadModule('/src/engine/annualSpring.js');
 const {readCareerGeneration}=await vite.ssrLoadModule('/src/engine/saveGenerations.js');
 const {openBaseballManagerDb}=await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:(_key,f)=>Promise.resolve().then(f)}}});
 const report=[];
 for(const options of [{kind:'fa'},{kind:'release'},{kind:'release',development:true},{kind:'dismissal'}]) {
   const label=options.kind+(options.development?'-development':''),dir=`${out}/${label}`;mkdirSync(dir,{recursive:true});
   globalThis.indexedDB=new IDBFactory();const storage=new Map();
   globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
   let before=departedSpring(options);
   assert.equal((await saveGame(before,{skipCompression:true})).ok,true);
   // Load the fixture through normal migration before taking the comparison base.
   before=await loadGame();assert.ok(before);const request=springTransitionRequest(before);
   const result=reduceSpringTransitionRequest(before,request);assert.equal(result.ok,true,result.error);
   const session={world:before,sessionToken:1,progressToken:1};
   const committed=await commitEconomyCandidate(result.world,{saveId:before.saveId,epoch:before.contractEconomy.epoch,baseRevision:before.contractEconomy.revision,sessionToken:1,progressToken:1},
     {readCurrent:()=>session,adopt:(world,_ack,canAdopt)=>{if(!canAdopt())return false;session.world=world;session.progressToken++;return true;}},
     {careerEntries:result.careerEntries,skipCompression:true});
   assert.equal(committed.ok,true,JSON.stringify(committed));
   const player=findSpringPlayer(session.world),entries=await loadPlayerCareerLogById(player.id,before.saveId);
   assert.deepEqual(entries,player.recentCareerLog);assert.equal(entries.length,1);
   assert.equal(entries[0].teamId,0);assert.equal(entries[0].stats.H,5);assert.equal(entries[0].playoffStats.H,2);
   assert.equal(player.careerLogSummary.totalHits,5);assert.equal(player.serviceYears,options.development?8:9);
   assert.equal(player.ikuseiYears,options.development?3:0);
   assert.deepEqual(session.world.contractEconomy.budgetPolicies,before.contractEconomy.budgetPolicies);
   const careers=(await readCareerGeneration(session.world)).players.map(([playerId,careerEntries])=>({playerId,careerEntries}));
   writeFileSync(`${dir}/spring.checkpoint.json`,JSON.stringify({world:session.world,careers,request}));
   const db=await openBaseballManagerDb(),dump={storage:[...storage],stores:{}};
   for(const name of db.objectStoreNames)dump.stores[name]=await new Promise((resolve,reject)=>{
     const tx=db.transaction(name,'readonly'),store=tx.objectStore(name),values=store.getAll(),keys=store.getAllKeys();
     tx.oncomplete=()=>resolve({keyPath:store.keyPath,keys:keys.result,values:values.result});tx.onerror=()=>reject(tx.error);
   });db.close();writeFileSync(`${dir}/storage.json`,JSON.stringify(dump));
   report.push({label,playerId:player.id,entry:entries[0],careerLogSummary:player.careerLogSummary,serviceYears:player.serviceYears,ikuseiYears:player.ikuseiYears});
 }
 writeFileSync(`${out}/report.json`,JSON.stringify(report,null,2));console.log('Formal synthetic career saves passed (4 cases); run resume-phase1c per directory');
} finally {await vite.close();}
