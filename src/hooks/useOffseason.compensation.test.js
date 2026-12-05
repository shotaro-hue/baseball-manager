import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { useGameState } from './useGameState';
import { useOffseason } from './useOffseason';
import { saveGame, loadGame } from '../engine/saveload';
import { compensationWorld, offerAndAnswer } from '../engine/__tests__/fixtures/faCompensationWorld';
import { toAnnualState } from '../engine/contractEconomy';
import { compensationRequest, faCompensationProgress, faPersonnelCandidates } from '../engine/annualFaCompensation';
let gs,os,view,storage;
const primary='baseball_manager_v1';
beforeEach(()=>{
 storage=new Map();vi.stubGlobal('localStorage',{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)});
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);
 for(const level of ['log','warn','error','table'])vi.spyOn(console,level).mockImplementation(()=>{});
});
afterEach(()=>{if(view)act(()=>view.unmount());view=null;vi.restoreAllMocks();vi.unstubAllGlobals();});
async function setup(world){
 expect((await saveGame(world,{skipCompression:true})).ok).toBe(true);
 function Harness(){gs=useGameState();os=useOffseason(gs);return null;}
 await act(async()=>{view=create(React.createElement(Harness));});
 act(()=>expect(gs.hydrateSavedWorld(world,{progressToken:gs.getProgressToken(),sessionToken:gs.getProgressSessionToken()})).toBe(true));
}
async function run(op){let result,done=false,task;act(()=>{task=Promise.resolve(op()).then(r=>{result=r;done=true;});});
 for(let i=0;i<150&&!done;i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});await task;await act(async()=>{});return result;}
async function cold(){const w=await loadGame();act(()=>expect(gs.hydrateSavedWorld(w,{progressToken:gs.getProgressToken(),sessionToken:gs.getProgressSessionToken()})).toBe(true));return w;}
it('saves formal offer/replies and protection/personnel via hooks; cold restarts and failed publish keep both clubs atomic',async()=>{
 await setup(offerAndAnswer(compensationWorld({humanTeamId:1,count:30})));
 await cold();
 expect(await run(()=>os.handleFaCompensation({type:'process-cpu'}))).toMatchObject({ok:true});
 await cold();const c=faCompensationProgress(toAnnualState(gs)).pending[0], candidate=faPersonnelCandidates(toAnnualState(gs),c.proposalId).find(c=>c.ok);
 const action={type:'personnel',teamId:0,selections:[{proposalId:c.proposalId,teamId:1,playerId:candidate.player.id}]};
 const request=compensationRequest(gs,action), callback=os.handleFaCompensation, before=JSON.stringify(gs.contractEconomy),root=storage.get(primary),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>callback(action))).toMatchObject({ok:false});expect(JSON.stringify(gs.contractEconomy)).toBe(before);expect(storage.get(primary)).toBe(root);
 localStorage.setItem=write;
 expect(await run(()=>callback(action))).toMatchObject({ok:true});const saved=await cold();
 expect(saved.contractEconomy.engine.faPersonnelMoves).toHaveLength(1);
 expect(await run(()=>gs.commitCompensationRequest(request,gs.getProgressSessionToken()))).toMatchObject({ok:false});
 expect(await run(()=>callback(action))).toMatchObject({ok:false,reason:'economy_session_conflict'});
 expect(faCompensationProgress(toAnnualState(gs)).complete).toBe(true);
 expect(await run(()=>os.handleFaCompensation({type:'process-cpu'}))).toMatchObject({ok:true,replayed:true});
 act(()=>os.handleNextYear());expect(gs.year).toBe(2026);
});
it('does not publish a human protection list on failure; cold pending claim remains actionable',async()=>{
 await setup(offerAndAnswer(compensationWorld()));const c=faCompensationProgress(toAnnualState(gs)).pending[0],write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>os.handleFaCompensation({type:'protection',proposalId:c.proposalId,protectedPlayerIds:[]}))).toMatchObject({ok:false});
 expect(gs.contractEconomy.engine.faProtectionLists).toHaveLength(0);localStorage.setItem=write;await cold();
 expect(await run(()=>os.handleFaCompensation({type:'protection',proposalId:c.proposalId,protectedPlayerIds:[]}))).toMatchObject({ok:true});
 const saved=await cold();expect(saved.contractEconomy.engine.faProtectionLists).toHaveLength(1);
});
it('persists reconsidered CPU conflict decisions once and cold-replays without double settlement',async()=>{
 const {competingCompensationWorld}=await import('../engine/__tests__/fixtures/faCompensationWorld');
 await setup(competingCompensationWorld());
 const first=await run(()=>os.handleFaCompensation({type:'process-cpu'}));expect(first.ok).toBe(true);expect(first.blockers).toEqual([]);expect(faCompensationProgress(toAnnualState(gs)).complete).toBe(true);
 const saved=await cold(), transactions=JSON.stringify(saved.contractEconomy.engine.transactions);const second=await run(()=>os.handleFaCompensation({type:'process-cpu'}));expect(second).toMatchObject({ok:true,replayed:true,blockers:first.blockers});expect(JSON.stringify(gs.contractEconomy.engine.transactions)).toBe(transactions);
});
it('keeps two human nominations atomic through failed save, retry and cold restart',async()=>{
 const {preparedHumanCompensationWorld}=await import('../engine/__tests__/fixtures/faCompensationWorld');
 await setup(preparedHumanCompensationWorld());
 const action={type:'personnel',teamId:1,selections:[{proposalId:'bid0',teamId:2,playerId:'1-28'},{proposalId:'bid1',teamId:2,playerId:'1-29'}]},
   before=JSON.stringify(gs.contractEconomy),root=storage.get(primary),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>os.handleFaCompensation(action))).toMatchObject({ok:false});expect(storage.get(primary)).toBe(root);expect(JSON.stringify(gs.contractEconomy)).toBe(before);
 localStorage.setItem=write;expect(await run(()=>os.handleFaCompensation(action))).toMatchObject({ok:true});
 const saved=await cold();expect(saved.contractEconomy.engine.faPersonnelMoves).toHaveLength(2);
 expect(await run(()=>os.handleFaCompensation({type:'process-cpu'}))).toMatchObject({ok:true,replayed:true});
});
it('cold-loads and resaves old compensation and standings without projecting display filters into history',async()=>{
 const {historicalCompensationWorld}=await import('../engine/__tests__/fixtures/faCompensationWorld');
 const w=historicalCompensationWorld();await setup(w);const saved=await cold();
 expect(saved.contractEconomy.engine.spending).toEqual(w.contractEconomy.engine.spending);
 expect(saved.contractEconomy.engine.transactions).toEqual(w.contractEconomy.engine.transactions);
 expect(saved.contractEconomy.engine.faCompensationStandings).toEqual(w.contractEconomy.engine.faCompensationStandings);
 expect(await run(()=>os.handleFaCompensation({type:'process-cpu'}))).toMatchObject({ok:true,replayed:true});
 expect((await cold()).contractEconomy.engine.transactions).toEqual(w.contractEconomy.engine.transactions);
});
