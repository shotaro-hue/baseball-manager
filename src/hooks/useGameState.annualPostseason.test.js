import React from 'react';
import { act,create } from 'react-test-renderer';
import { beforeAll,beforeEach,afterEach,expect,it,vi } from 'vitest';
import { IDBFactory,IDBKeyRange } from 'fake-indexeddb';
import { initialWorld } from '../../scripts/annual-played/path';
import { annualGameRequest,produceAnnualGames } from '../engine/annualGameProgress';
import { economyClockFor } from '../engine/economyCalendar';
import { createBattedBallReceiptRun } from '../engine/battedBallReceipts';
import { saveGame,loadGame } from '../engine/saveload';
import { useGameState } from './useGameState';
let base,played,gs,view,rows;
beforeAll(()=>{
 const w=initialWorld(20261129);w.gameDay=143;w.allStarDone=true;w.teams.forEach(t=>{t.wins=142;t.losses=0;t.draws=0;});
 delete w.farmCompetition;delete w.farmCompetitionVersion;
 w.contractEconomy.clock=economyClockFor({season:2026,phase:'season',schedule:w.schedule,gameDay:143});
 base=produceAnnualGames({snapshot:w,request:annualGameRequest(w,1),archiveRunId:'setup'}).nextState;
 played=produceAnnualGames({snapshot:base,request:annualGameRequest(base,1),archiveRunId:'setup-ps'}).nextState;
});
beforeEach(async context=>{
 rows=new Map();vi.stubGlobal('localStorage',{getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)});
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);
 for(const level of ['log','warn','error','table'])vi.spyOn(console,level).mockImplementation(()=>{});
 expect((await saveGame(structuredClone(context.task.name.startsWith('continues')?played:base))).ok).toBe(true);
 function Harness(){gs=useGameState();return null;}
 act(()=>{view=create(React.createElement(Harness));});
 const w=await loadGame();act(()=>expect(gs.hydrateSavedWorld(w,{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()})).toBe(true));
});
afterEach(()=>{act(()=>view.unmount());vi.restoreAllMocks();vi.unstubAllGlobals();});
async function calculate(b,request){
 const run=createBattedBallReceiptRun({saveId:b.saveId,runId:`ps-${b.contractEconomy.revision}`,previousReceipt:b.battedBallReceipt??null});
 const r=produceAnnualGames({snapshot:b,request,archiveRunId:run.runId,onArchiveChunk:c=>run.append(c)});
 r.nextState.battedBallReceipt=await run.seal(r.archiveRun);return {...r,archiveResource:run};
}
async function commit(calculateCandidate=calculate){
 let result;await act(async()=>{result=await gs.commitAnnualGameRequest(annualGameRequest(gs,1),calculateCandidate,gs.getProgressSessionToken());});return result;
}
it('formally saves an in-progress series and cold-loads it',async()=>{
 expect((await commit()).ok).toBe(true);const first=await loadGame();
 expect(first.offseasonPlan.playoff.cs1_se.games).toHaveLength(1);
 act(()=>expect(gs.hydrateSavedWorld(first,{sessionToken:gs.getProgressSessionToken(),progressToken:gs.getProgressToken()})).toBe(true));
 expect(gs.offseasonPlan).toEqual(first.offseasonPlan);
});
it.each(['休養だけでは開催できません。編成を確認してください。','12月1日以降の開催・延期は未対応です。'])('keeps the calculation stop reason without claiming a storage failure: %s',async message=>{
 const raw=rows.get('baseball_manager_v1');
 expect(await commit(async()=>{throw Error(message);})).toMatchObject({ok:false,reason:'economy_command_invalid',error:message});
 expect(rows.get('baseball_manager_v1')).toBe(raw);
 expect(gs.saveResult?.ok).not.toBe(false);
 expect(gs.offseasonPlan.playoff.cs1_se.games).toHaveLength(0);
 expect((await loadGame()).offseasonPlan).toEqual(base.offseasonPlan);
});
it('continues the next operation from a saved and cold-loaded series',async()=>{
 const first=await loadGame();expect(first.offseasonPlan.playoff.cs1_se.games).toHaveLength(1);
 expect((await commit()).ok).toBe(true);const next=await loadGame();
 expect(next.offseasonPlan.playoff.cs1_se.games).toEqual(first.offseasonPlan.playoff.cs1_se.games);
 expect(next.offseasonPlan.playoff.cs1_pa.games).toHaveLength(1);
});
it('keeps the published PS base on save failure and retries the identical result once',async()=>{
 const raw=rows.get('baseball_manager_v1'),set=localStorage.setItem;let failed;
 localStorage.setItem=(k,v)=>{if(k==='baseball_manager_v1')throw Error('PS write fault');set(k,v);};
 expect((await commit(async(b,c)=>{failed=await calculate(b,c);return failed;})).ok).toBe(false);
 expect(rows.get('baseball_manager_v1')).toBe(raw);expect(gs.offseasonPlan.playoff.cs1_se.games).toHaveLength(0);
 localStorage.setItem=set;expect((await commit()).ok).toBe(true);
 expect(gs.offseasonPlan).toEqual(failed.nextState.offseasonPlan);expect(gs.teams).toEqual(failed.nextState.teams);
});
it('recovers a published series without recalculation or a second root write',async()=>{
 const get=localStorage.getItem;let interrupted=false;
 localStorage.getItem=k=>{if(k==='baseball_manager_v1'&&gs.contractEconomy?.revision===base.contractEconomy.revision+1&&!interrupted){interrupted=true;throw Error('PS ack fault');}return get(k);};
 expect(await commit()).toMatchObject({ok:false,reason:'economy_adoption_required'});localStorage.getItem=get;
 const raw=rows.get('baseball_manager_v1');let recovered;
 await act(async()=>{recovered=await gs.recoverEconomyCommand();});expect(recovered.ok).toBe(true);
 expect(rows.get('baseball_manager_v1')).toBe(raw);expect((await loadGame()).offseasonPlan.playoff.cs1_se.games).toHaveLength(1);
});
