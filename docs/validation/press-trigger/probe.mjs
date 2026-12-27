// Diagnostic: real React hook / save / CAS and fake-IDB, no browser latency claim.
import { createServer } from 'vite';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
const [rootArg,input,output,mode,kind='derived',route='hub'] = process.argv.slice(2);
assert(['baseline','trial'].includes(mode) && ['derived','stored'].includes(kind) && ['hub','direct'].includes(route));
const root=resolve(rootArg), primary='baseball_manager_v1', rows=new Map();
let writes=0, measure=false, view, gs;
globalThis.localStorage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>{if(measure&&k===primary)writes++;rows.set(k,String(v));},removeItem:k=>rows.delete(k)};
globalThis.indexedDB=new IDBFactory();globalThis.IDBKeyRange=IDBKeyRange;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks:{request:(_n,fn)=>Promise.resolve().then(fn)}}});
const vite=await createServer({root,configFile:false,logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null},plugins:[{name:'no-websocket',configureServer(s){s.ws.listen=()=>{};}}]});
try{
 const {useGameState}=await vite.ssrLoadModule('/src/hooks/useGameState.js');
 const {saveGame,loadGame}=await vite.ssrLoadModule('/src/engine/saveload.js');
 const {pickQuestion}=await vite.ssrLoadModule('/src/engine/pressConference.js');
 const {fingerprintWorld}=await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
 let raw=await readFile(input);const fixtureSha256=createHash('sha256').update(raw).digest('hex');
 assert.equal(fixtureSha256,'d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9');
 let w=JSON.parse(raw);raw=null;assert.equal(w.pressEvent??null,null);
 assert.equal(w.gameDay,143);assert.equal(w.lastPressDay,0);
 if(kind==='stored')w.pressEvent=structuredClone(pickQuestion(w.gameDay));
 assert((await saveGame(w)).ok); w=await loadGame();assert(w);
 const before=fingerprintWorld(w);
 function Harness(){gs=useGameState();return null;}
 await act(async()=>{view=create(React.createElement(Harness));});
 measure=true;const hydrateStart=performance.now();
 await act(async()=>{assert(gs.hydrateSavedWorld(w,{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()}));});
 if(route==='hub')await act(async()=>{gs.setScreen('hub');});
 for(let i=0;i<100&&!gs.pressEvent;i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});
 assert.deepEqual(gs.pressEvent,pickQuestion(w.gameDay));
 const hydrateToQuestionMs=performance.now()-hydrateStart;
 const dirty=gs.saveDirty, persistedPending=gs.getMatchHistorySnapshot().pressEvent!=null;
 assert.equal(persistedPending,kind==='stored'||mode==='baseline');
 const expectExtra=mode==='baseline'&&kind==='derived';
 if(route==='hub'){
    if(expectExtra){
      const until=performance.now()+120000;
      while((writes<1||gs.saveDirty||gs.saveQueueState.isSaving)&&performance.now()<until)
        await act(async()=>{await new Promise(r=>setTimeout(r,5));});
    }
    assert.equal(gs.saveDirty,false);assert.equal(gs.saveQueueState.isSaving,false);
    assert(expectExtra?writes>=1:writes===0);
 }else{assert.equal(dirty,expectExtra);assert.equal(writes,0);}
 const readyMs=performance.now()-hydrateStart,preAnswerWrites=writes;
 globalThis.gc?.();
 const t=performance.now();let done=false,result;
 let task;act(()=>{task=Promise.resolve(gs.handlePressAnswer(2)).then(r=>{result=r;done=true;});});
 while(!done && performance.now()-t<120000)await act(async()=>{await new Promise(r=>setTimeout(r,5));});
 assert(done,'diagnostic did not settle');await task;await act(async()=>{});
 const answerMs=performance.now()-t;measure=false;assert.equal(result,true);assert.equal(gs.pressEvent,null);
 assert.equal(writes-preAnswerWrites,(route==='direct'&&expectExtra)?2:1);
 const cold=await loadGame();assert(cold);assert.equal(cold.pressEvent,null);assert.equal(cold.lastPressDay,w.gameDay);
 const expected=pickQuestion(w.gameDay).choices[2],oldTeam=w.teams.find(t=>t.id===w.myId),team=cold.teams.find(t=>t.id===w.myId);
 assert.equal(team.popularity, Math.min(100,Math.max(0,(oldTeam.popularity??50)+expected.popMod)));
 assert.deepEqual(team.players.map(p=>p.morale),oldTeam.players.map(p=>Math.min(100,Math.max(0,(p.morale??70)+expected.moraleMod))));
 const fp=fingerprintWorld(cold);
 const record={mode,kind,route,fixtureSha256,startFingerprint:before.hash,dirty,persistedPending,writes,preAnswerWrites,answerMs,readyMs,hydrateToQuestionMs,totalMs:readyMs+answerMs,
   resultHash:fp.hash,components:fp.components,saveRevision:cold.saveRevision,economyRevision:cold.contractEconomy.revision,
   maxRSSKiB:process.resourceUsage().maxRSS};
 await writeFile(output,JSON.stringify(record,null,2)+'\n');
 console.log(JSON.stringify({...record,components:Object.keys(fp.components).length}));
}finally{if(view)act(()=>view.unmount());await vite.close();}
