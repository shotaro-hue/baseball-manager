import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { useGameState } from './useGameState';
import { useOffseason } from './useOffseason';
import { saveGame, loadGame, loadPlayerCareerLogById } from '../engine/saveload';
import { departedSpring, findSpringPlayer } from '../engine/__tests__/fixtures/springCareers';
import { readySpringFixture } from '../engine/__tests__/fixtures/springWorld';
let gs,os,view,rows;
beforeEach(()=>{
 rows=new Map();vi.stubGlobal('localStorage',{getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)});
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);
 for(const k of ['log','warn','error','table'])vi.spyOn(console,k).mockImplementation(()=>{});
});
afterEach(()=>{if(view)act(()=>view.unmount());view=null;vi.restoreAllMocks();vi.unstubAllGlobals();});
async function setup(w=readySpringFixture()){
 expect((await saveGame(w,{skipCompression:true})).ok).toBe(true);
 function Harness(){gs=useGameState();os=useOffseason(gs);return null;}
 await act(async()=>{view=create(React.createElement(Harness));});
 act(()=>expect(gs.hydrateSavedWorld(w,{progressToken:gs.getProgressToken(),sessionToken:gs.getProgressSessionToken()})).toBe(true));return w;
}
async function finish(op){let task;act(()=>{task=op();});for(let i=0;i<150&&gs.year!==2027;i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});const r=await task;await act(async()=>{});return r;}
it('keeps the old root on save failure, retries exactly once, and restores complete spring from cold',async()=>{
 const w=await setup(),root=rows.get('baseball_manager_v1');
 const storage=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==='baseball_manager_v1')throw Error('quota');return storage(k,v);};
 let r;await act(async()=>{r=await os.handleSpringTransition();});expect(r.ok).toBe(false);expect(gs.year).toBe(2026);expect(rows.get('baseball_manager_v1')).toBe(root);
 localStorage.setItem=storage;
 r=await finish(()=>os.handleSpringTransition());expect(r,JSON.stringify(r)).toMatchObject({ok:true});expect(gs.year).toBe(2027);expect(gs.screen).toBe('new_season');
 const cold=await loadGame();expect(cold.year).toBe(2027);expect(cold.contractEconomy).toEqual(gs.contractEconomy);expect(cold.schedule).toEqual(gs.schedule);
 const career=await loadPlayerCareerLogById('v-0',w.saveId);expect(career.filter(e=>e.year===2026)).toHaveLength(1);
 expect(gs.getMatchHistorySnapshot().scheduleArchive).toEqual(cold.scheduleArchive);
 const replay=await finish(()=>gs.commitSpringTransitionRequest({saveId:w.saveId,epoch:w.contractEconomy.epoch,season:w.year,baseRevision:w.contractEconomy.revision},gs.getProgressSessionToken()));
 expect(replay).toMatchObject({ok:true,replayed:true});expect(gs.year).toBe(2027);
});
it('recovers an interrupted post-publication acknowledgement and persists the season opening',async()=>{
 const w=await setup(),get=localStorage.getItem;let interrupted=false;
 localStorage.getItem=k=>{if(k==='baseball_manager_v1'&&gs.year===2027&&!interrupted){interrupted=true;throw Error('interrupt ack');}return get(k);};
 const r=await finish(()=>os.handleSpringTransition());expect(r).toMatchObject({ok:false,reason:'economy_adoption_required'});localStorage.getItem=get;
 const root=rows.get('baseball_manager_v1');let recovery;await act(async()=>{recovery=await gs.recoverEconomyCommand();});expect(recovery.ok).toBe(true);expect(gs.screen).toBe('new_season');expect(rows.get('baseball_manager_v1')).toBe(root);
 let task;act(()=>{task=os.handleStartAnnualSeason('pennant');});for(let i=0;i<150&&gs.offseasonPlan;i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});
 expect(await task).toMatchObject({ok:true});expect(gs.screen).toBe('hub');expect(gs.offseasonPlan).toBe(null);
 const cold=await loadGame();expect(cold.offseasonPlan).toBe(null);expect(cold.teams[0].ownerGoal).toBe('pennant');expect(cold.year).toBe(2027);
 expect((await loadPlayerCareerLogById('v-0',w.saveId)).filter(e=>e.year===2026)).toHaveLength(1);
});

it.each(['fa','release'])('preserves %s same-club career through save failure, retry, adoption recovery and cold replay',async kind=>{
 const w=await setup(departedSpring({kind})),oldRoot=rows.get('baseball_manager_v1');
 const set=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k==='baseball_manager_v1')throw Error('quota');return set(k,v);};
 let failed;await act(async()=>{failed=await os.handleSpringTransition();});
 expect(failed.ok).toBe(false);expect(rows.get('baseball_manager_v1')).toBe(oldRoot);expect(gs.year).toBe(2026);
 const oldCold=await loadGame();expect(findSpringPlayer(oldCold)).toBeUndefined();
 expect(oldCold.contractEconomy.engine.acquisitions[0].player).toEqual(w.contractEconomy.engine.acquisitions[0].player);
 expect(await loadPlayerCareerLogById('v-0',w.saveId)).toEqual([]);
 localStorage.setItem=set;
 const get=localStorage.getItem;let interrupted=false;
 localStorage.getItem=k=>{if(k==='baseball_manager_v1'&&gs.year===2027&&!interrupted){interrupted=true;throw Error('interrupt ack');}return get(k);};
 expect(await finish(()=>os.handleSpringTransition())).toMatchObject({ok:false,reason:'economy_adoption_required'});
 localStorage.getItem=get;const root=rows.get('baseball_manager_v1');
 let recovered;await act(async()=>{recovered=await gs.recoverEconomyCommand();});expect(recovered.ok).toBe(true);expect(rows.get('baseball_manager_v1')).toBe(root);
 const cold=await loadGame(),p=findSpringPlayer(cold),careers=await loadPlayerCareerLogById('v-0',w.saveId);
 expect(careers.filter(c=>c.year===2026)).toEqual(p.recentCareerLog);
 expect(careers[0]).toMatchObject({teamId:0,stats:{PA:20,H:5},playoffStats:{PA:4,H:2}});
 expect(p.careerLogSummary).toMatchObject({totalHits:5,totalPlateAppearances:20});expect(p.serviceYears).toBe(9);expect(p.stats.PA).toBe(0);
 const replay=await finish(()=>gs.commitSpringTransitionRequest({saveId:w.saveId,epoch:w.contractEconomy.epoch,season:2026,baseRevision:w.contractEconomy.revision},gs.getProgressSessionToken()));
 expect(replay).toMatchObject({ok:true,replayed:true});expect(rows.get('baseball_manager_v1')).toBe(root);
 expect((await loadGame()).contractEconomy).toEqual(cold.contractEconomy);
 expect(await loadPlayerCareerLogById('v-0',w.saveId)).toEqual(careers);
});
