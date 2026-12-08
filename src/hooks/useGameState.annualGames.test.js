import React from 'react';
import { act, create } from 'react-test-renderer';
import { beforeAll, beforeEach, afterEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { useGameState } from './useGameState';
import { initialWorld } from '../../scripts/annual-played/path';
import { annualGameRequest, produceAnnualGames } from '../engine/annualGameProgress';
import { saveGame, loadGame } from '../engine/saveload';
import { createBattedBallReceiptRun } from '../engine/battedBallReceipts';
let gs, view, rows, prepared, realWorld, playedWorld;
beforeAll(()=>{realWorld=initialWorld(20261129);playedWorld=produceAnnualGames({snapshot:realWorld,request:annualGameRequest(realWorld,1),archiveRunId:'fixture'}).nextState;});
beforeEach(async context=>{
 rows=new Map();vi.stubGlobal('localStorage',{getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)});
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);
 for(const level of ['log','warn','error','table'])vi.spyOn(console,level).mockImplementation(()=>{});
 prepared=await setup(context.task.name.includes('continues the next')?playedWorld:realWorld);
});
afterEach(()=>{if(view)act(()=>view.unmount());view=null;vi.restoreAllMocks();vi.unstubAllGlobals();});
async function setup(startWorld){
 expect((await saveGame(structuredClone(startWorld))).ok).toBe(true);
 function Harness(){gs=useGameState();return null;}
 act(()=>{view=create(React.createElement(Harness));});
 const w=await loadGame();act(()=>expect(gs.hydrateSavedWorld(w,{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()})).toBe(true));
 return w;
}
async function calculate(base,request){
 const archive=createBattedBallReceiptRun({saveId:base.saveId,runId:`run-${base.gameDay}`,previousReceipt:base.battedBallReceipt??null});
 const r=produceAnnualGames({snapshot:base,request,archiveRunId:archive.runId,onArchiveChunk:c=>archive.append(c)});
 r.nextState.battedBallReceipt=await archive.seal(r.archiveRun);
 return {...r,archiveResource:archive};
}
async function settle(task){
 let done=false;task.finally(()=>{done=true;});
 for(let i=0;i<400&&!done;i++)await act(async()=>{await new Promise(r=>setTimeout(r,5));});
 return task;
}
function start(request,reduce=calculate){let task;act(()=>{task=gs.commitAnnualGameRequest(request,reduce,gs.getProgressSessionToken());});return task;}
it('holds the calculation barrier, atomically saves/adopts and reloads the saved game',async()=>{
 const w=prepared,request=annualGameRequest(w,1);
 let release, entered;const waiting=new Promise(r=>{entered=r;});
 const task=start(request,async(b,r)=>{entered();await new Promise(resolve=>{release=resolve;});return calculate(b,r);});
 await waiting;
 act(()=>{gs.setGameDay(90);gs.setTeams([]);});
 expect(gs.gameDay).toBe(1);expect(gs.teams).toHaveLength(12);
 expect(await gs.commitAnnualGameRequest(request,calculate,gs.getProgressSessionToken())).toMatchObject({ok:false,reason:'economy_commit_pending'});
 release();expect(await settle(task)).toMatchObject({ok:true});
 expect(gs.gameDay).toBe(2);expect(gs.getGameResultsMap()[1]).toBeTruthy();
 const loaded=await loadGame();expect(loaded.gameDay).toBe(2);expect(loaded.contractEconomy).toEqual(gs.contractEconomy);
 act(()=>expect(gs.hydrateSavedWorld(loaded,{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()})).toBe(true));
 expect(gs.gameDay).toBe(2);expect(gs.getGameResultsMap()[1]).toEqual(loaded.gameResultsMap[1]);
});
it('keeps the published base on write failure and retries identical outcomes without double counting',async()=>{
 const w=prepared,request=annualGameRequest(w,1),raw=rows.get('baseball_manager_v1');
 const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==='baseball_manager_v1')throw Error('fixture write failure');set(k,v);};
 let failed;
 const r=await settle(start(request,async(b,c)=>{failed=await calculate(b,c);return failed;}));
 expect(r.ok).toBe(false);expect(rows.get('baseball_manager_v1')).toBe(raw);expect(gs.gameDay).toBe(1);
 localStorage.setItem=set;
 const retry=await settle(start(request));expect(retry.ok,retry.reason).toBe(true);
 expect(gs.teams).toEqual(failed.nextState.teams);expect(gs.gameDay).toBe(2);
 expect(gs.teams.every(t=>t.wins+t.losses+t.draws===1)).toBe(true);
});
it('discards a sealed resource if the owner unmounts before the operation fence',async()=>{
 const w=prepared,resource={adopt:vi.fn(),discard:vi.fn(async()=>{})};
 const task=start(annualGameRequest(w,1),async(b,c)=>{
  const candidate=await calculate(b,c);
  await candidate.archiveResource.discard();
  act(()=>{view.unmount();view=null;});
  return {...candidate,archiveResource:resource};
 });
 expect((await task).ok).toBe(false);expect(resource.discard).toHaveBeenCalledTimes(1);expect(resource.adopt).not.toHaveBeenCalled();
 expect((await loadGame()).gameDay).toBe(1);
});
it('recovers a published game after interrupted acknowledgement without replay or another write',async()=>{
 const w=prepared,get=localStorage.getItem;let interrupted=false;
 localStorage.getItem=k=>{if(k==='baseball_manager_v1'&&gs.contractEconomy?.revision===w.contractEconomy.revision+1&&!interrupted){interrupted=true;throw Error('ack fixture');}return get(k);};
 const r=await settle(start(annualGameRequest(w,1)));
 expect(r).toMatchObject({ok:false,reason:'economy_adoption_required'});
 localStorage.getItem=get;
 const published=rows.get('baseball_manager_v1');
 let task;act(()=>{task=gs.recoverEconomyCommand();});
 expect(await settle(task)).toMatchObject({ok:true});expect(rows.get('baseball_manager_v1')).toBe(published);
 expect(gs.gameDay).toBe(2);expect((await loadGame()).gameDay).toBe(2);
});

it('continues the next game from a formally saved and hydrated played world',async()=>{
 const w=prepared;expect(w.gameDay).toBe(2);
 expect(await settle(start(annualGameRequest(w,1)))).toMatchObject({ok:true});
 expect(gs.gameDay).toBe(3);const loaded=await loadGame();expect(loaded.gameDay).toBe(3);expect(Object.keys(loaded.gameResultsMap)).toHaveLength(2);
});

it('publishes an admitted CPU exchange through the common CAS and cold-loads contracts, ownership and history',async()=>{
 const {applyAnnualCpuTrade}=await import('../engine/annualGameProgress');
 const {commitEconomyCandidate}=await import('../engine/saveload');
 const w=prepared,buyer=w.teams[1],seller=w.teams[2];let admitted;
 for(const a of [...buyer.players,...buyer.farm].filter(p=>!p.isIkusei).slice(0,8)) {
  for(const b of [...seller.players,...seller.farm].filter(p=>!p.isIkusei&&p.isPitcher===a.isPitcher).slice(0,8)) {
   admitted=applyAnnualCpuTrade(w,{buyerId:buyer.id,sellerId:seller.id,sellerGets:a,buyerGets:b},'saved-fixture');
   if(admitted.ok)break;
  }
  if(admitted?.ok)break;
 }
 expect(admitted?.ok,admitted?.error).toBe(true);
 let current={world:w,sessionToken:1,progressToken:1};
 const r=await commitEconomyCandidate(admitted.world,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,sessionToken:1,progressToken:1},{readCurrent:()=>current,
  adopt:async(world,ack,canAdopt)=>{if(!canAdopt())return false;current={...current,world,progressToken:2};return true;}});
 expect(r.ok,r.reason).toBe(true);const restored=await loadGame();
 expect(restored.contractEconomy).toEqual(admitted.world.contractEconomy);
 expect(restored.teams.map(t=>[t.id,t.players.map(p=>p.id),t.farm.map(p=>p.id),t.budget])).toEqual(admitted.world.teams.map(t=>[t.id,t.players.map(p=>p.id),t.farm.map(p=>p.id),t.budget]));
 expect(restored.seasonHistory.transfers.at(-1)).toEqual(admitted.world.seasonHistory.transfers.at(-1));
});
