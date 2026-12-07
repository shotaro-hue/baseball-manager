// Exact root + logical IndexedDB restoration into a fresh process/factory.
import {createServer} from 'vite';
import {IDBFactory} from 'fake-indexeddb';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=process.argv[2],dump=JSON.parse(readFileSync(`${dir}/storage.json`)),checkpoint=JSON.parse(readFileSync(`${dir}/spring.checkpoint.json`));
const vite=await createServer({server:{middlewareMode:true,hmr:false,ws:false}});
try {
 globalThis.indexedDB=new IDBFactory();const rows=new Map(dump.storage);globalThis.localStorage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)};
 const {openBaseballManagerDb}=await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');const db=await openBaseballManagerDb();
 for(const [name,data]of Object.entries(dump.stores))await new Promise((resolve,reject)=>{const tx=db.transaction(name,'readwrite'),store=tx.objectStore(name);data.values.forEach((v,i)=>data.keyPath?store.put(v):store.put(v,data.keys[i]));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});db.close();
 const {loadGame}=await vite.ssrLoadModule('/src/engine/saveload.js');const {readCareerGeneration}=await vite.ssrLoadModule('/src/engine/saveGenerations.js');
 const {reduceSpringTransitionRequest}=await vite.ssrLoadModule('/src/engine/annualSpring.js');
 const {fingerprintWorld,assertSameWorld}=await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
 const t=performance.now(),w=await loadGame();if(!w)throw Error('cold load failed');const restoreMs=performance.now()-t;
 assertSameWorld(fingerprintWorld(checkpoint.world),fingerprintWorld(w),'phase1c separate-process');
 const actual=(await readCareerGeneration(w)).players.map(([playerId,careerEntries])=>({playerId,careerEntries}));
 const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');if(hash(actual)!==hash(checkpoint.careers))throw Error('career mismatch');
 const people=world=>new Map([...world.teams.flatMap(t=>[...t.players,...t.farm].map(p=>[String(p.id),{player:p,teamId:t.id}])),
   ...world.faPool.map(p=>[String(p.id),{player:p,teamId:null}])]);
 const expectedPeople=people(checkpoint.world),actualPeople=people(w),careerById=new Map(actual.map(r=>[r.playerId,r.careerEntries]));
 let checkedPlayers=0;
 for(const [id,expected]of expectedPeople) {
   const restored=actualPeople.get(id),entries=careerById.get(id)??[];
   if(!restored||restored.teamId!==expected.teamId||JSON.stringify(restored.player.careerLogSummary)!==JSON.stringify(expected.player.careerLogSummary)
     ||JSON.stringify(restored.player.recentCareerLog)!==JSON.stringify(expected.player.recentCareerLog))throw Error(`cold player career/club mismatch:${id}`);
   for(const row of restored.player.recentCareerLog??[])if(!entries.some(e=>hash(e)===hash(row)))throw Error(`cold compact/IDB mismatch:${id}:${row.year}`);
   checkedPlayers++;
 }
 const replay=reduceSpringTransitionRequest(w,checkpoint.request);if(!replay.ok||!replay.replayed||replay.world!==w)throw Error('cold replay failed');
 writeFileSync(`${dir}/resume.json`,JSON.stringify({year:w.year,restoreMs,fullWorldMatches:true,fullCareersMatch:true,playerCareersAndClubsChecked:checkedPlayers,replayUnchanged:true,peakRssBytes:process.resourceUsage().maxRSS*1024},null,2));
 console.log('Separate-process exact-root cold resume passed');
}finally{await vite.close();}
