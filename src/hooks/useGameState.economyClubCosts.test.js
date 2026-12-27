import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { useGameState } from './useGameState';
import { saveGame, loadGame, getSaveQueueSnapshot } from '../engine/saveload';
import { initialWorld } from '../../scripts/annual-played/path';

let gs, view, storage;
const primary = 'baseball_manager_v1';
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', { getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) });
  vi.stubGlobal('indexedDB', new IDBFactory()); vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  for (const level of ['log', 'warn', 'error', 'table']) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(async () => {
  if (view) act(() => view.unmount()); view = null;
  for (let i = 0; i < 150 && getSaveQueueSnapshot().isSaving; i++) await new Promise(r => setTimeout(r, 10));
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const realWorld = () => ({ ...initialWorld(20261129), myId: 1 });
async function setup(world = realWorld(), {screen='hub',cold=false} = {}) {
  expect((await saveGame(world, { skipCompression: true })).ok).toBe(true);
  function Harness() {
    gs = useGameState();
    return null;
  }
  await act(async () => { view = create(React.createElement(Harness)); });
  const hydrated=cold?await loadGame():world;
  act(() => expect(gs.hydrateSavedWorld(hydrated, { progressToken: gs.getProgressToken(), sessionToken: gs.getProgressSessionToken() })).toBe(true));
  if(screen!=='title')act(() => gs.setScreen(screen));
}
async function run(operation) {
  let result, done = false, task;
  act(() => { task = Promise.resolve(operation()).then(r => { done = true; result = r; }); });
  for (let i = 0; i < 150 && !done; i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  await task; await act(async () => {}); return result;
}

it('invests through the Hook, saves/cold-loads, and replays a retained callback once', async () => {
  await setup();
  const callback = gs.handleStadiumUpgrade, before = gs.myTeam.budget;
  let duplicate;
  expect(await run(() => { const task = callback(); duplicate = callback(); return task; })).toMatchObject({ ok: true });
  expect(await duplicate).toMatchObject({ ok: false, reason: 'economy_commit_pending' });
  expect(gs.myTeam.stadiumLevel).toBe(1);
  expect(gs.myTeam.budget).toBe(before - 100000);
  expect(await run(callback)).toMatchObject({ ok: true, replayed: true });
  const cold = await loadGame();
  expect(cold.teams[1].stadiumLevel).toBe(1);
  expect(cold.contractEconomy.engine.spending.oneOffCosts).toHaveLength(1);
  expect((await saveGame(cold)).ok).toBe(true);
  expect(await run(() => gs.handleStadiumUpgrade())).toMatchObject({ ok: true });
  const second = await loadGame();
  expect(second.teams[1].stadiumLevel).toBe(2);
  expect(second.teams[1].budget).toBe(before - 350000);
}, 60000);
it('keeps root and live world on failed investment, then retries without duplicate cost', async () => {
  await setup();
  const root = storage.get(primary), before = structuredClone(gs.teams), economy = structuredClone(gs.contractEconomy);
  const write = localStorage.setItem;
  localStorage.setItem = (k,v) => { if (k === primary) throw Error('quota'); write(k,v); };
  expect(await run(() => gs.handleStadiumUpgrade())).toMatchObject({ ok: false });
  expect(storage.get(primary)).toBe(root); expect(gs.teams).toEqual(before); expect(gs.contractEconomy).toEqual(economy);
  localStorage.setItem = write;
  expect(await run(() => gs.handleStadiumUpgrade())).toMatchObject({ ok: true });
  expect((await loadGame()).contractEconomy.engine.spending.oneOffCosts).toHaveLength(1);
}, 60000);
it('recovers a published investment without charging again', async () => {
  await setup(); const before = gs.myTeam.budget, read = localStorage.getItem; let interrupted = false;
  localStorage.getItem = key => {
    if (key === primary && gs.contractEconomy?.revision === 1 && !interrupted) { interrupted = true; throw Error('ack'); }
    return read(key);
  };
  expect(await run(() => gs.handleStadiumUpgrade())).toMatchObject({ ok: false, reason: 'economy_adoption_required' });
  localStorage.getItem = read; const root = storage.get(primary);
  expect(await run(() => gs.recoverEconomyCommand())).toMatchObject({ ok: true });
  expect(storage.get(primary)).toBe(root); expect(gs.myTeam.stadiumLevel).toBe(1); expect(gs.myTeam.budget).toBe(before - 100000);
}, 60000);
it('rejects retained callbacks across legacy/annual hydration', async () => {
  const legacy = initialWorld(20261129); delete legacy.contractEconomy;
  await setup(legacy); const callback = gs.handleStadiumUpgrade;
  const annual = initialWorld(20261129); act(() => gs.setScreen('title'));
  act(() => expect(gs.hydrateSavedWorld(annual, { progressToken: gs.getProgressToken(), sessionToken: gs.getProgressSessionToken() })).toBe(true));
  const before = structuredClone(gs.teams);
  expect(await run(callback)).toMatchObject({ ok: false }); expect(gs.teams).toEqual(before);
}, 60000);

it('hires and fires real annual staff through CAS with prepaid salary retained and cold projections matching',async()=>{
 await setup({...initialWorld(20261129,{preseason:true}),myId:1});
 const hire=gs.hireCoach,before=gs.myTeam.budget;
 const def={type:'batting'},grade={g:1};let duplicate;
 expect(await run(()=>{const task=hire(def,grade);duplicate=hire(def,grade);return task;})).toMatchObject({ok:true});
 expect(await duplicate).toMatchObject({ok:false,reason:'economy_commit_pending'});
 expect(await run(()=>hire(def,grade))).toMatchObject({ok:true,replayed:true});
 expect(gs.myTeam.coaches[0]).toMatchObject({salary:800,season:2026,bonus:1});
 expect(await run(()=>gs.hireCoach(def,{g:4}))).toMatchObject({ok:false,error:expect.stringContaining('同じ職種')});
 const cold=await loadGame();expect(cold.contractEconomy.staffContracts).toHaveLength(1);expect(cold.teams[1].budget).toBe(before-800);
 expect(await run(()=>gs.fireCoach(0))).toMatchObject({ok:true});expect(gs.myTeam.coaches).toEqual([]);expect(gs.myTeam.budget).toBe(before-800);
 const fired=await loadGame();expect(fired.contractEconomy.staffContracts[0].endedBy).toBeTruthy();expect(fired.teams[1].coaches).toEqual([]);
},60000);
it('keeps the source and saved root on staff write failure and retries with one contract',async()=>{
 await setup({...initialWorld(20261129,{preseason:true}),myId:1});
 const root=storage.get(primary),before=structuredClone(gs.teams),economy=structuredClone(gs.contractEconomy),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>gs.hireCoach({type:'defense'},{g:2}))).toMatchObject({ok:false});
 expect(storage.get(primary)).toBe(root);expect(gs.teams).toEqual(before);expect(gs.contractEconomy).toEqual(economy);
 localStorage.setItem=write;expect(await run(()=>gs.hireCoach({type:'defense'},{g:2}))).toMatchObject({ok:true});
 const cold=await loadGame();expect(cold.contractEconomy.staffContracts).toHaveLength(1);expect(cold.teams[1].coaches[0]).toMatchObject({type:'defense',salary:1200});
},60000);

it('starts a real native initial season with failed CAS retry, cold read and stale replay only once',async()=>{
 await setup({...initialWorld(20261129,{preseason:true}),myId:0});
 expect(await run(()=>gs.hireCoach({type:'batting'},{g:1}))).toMatchObject({ok:true});
 const {springTransitionRequest}=await import('../engine/annualSpring');
 const request={...springTransitionRequest(gs),goal:'cs'},session=gs.getProgressSessionToken();
 const before=await loadGame(),root=storage.get(primary),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>gs.commitStartAnnualSeasonRequest(request,session))).toMatchObject({ok:false});
 expect(storage.get(primary)).toBe(root);expect(gs.contractEconomy.revision).toBe(before.contractEconomy.revision);
 localStorage.setItem=write;
 expect(await run(()=>gs.commitStartAnnualSeasonRequest(request,session))).toMatchObject({ok:true});
 const cold=await loadGame();expect(cold.contractEconomy.staffContracts).toEqual(before.contractEconomy.staffContracts);
 expect(cold.contractEconomy.cycle.transitionReceipts.filter(r=>r.kind==='annual-season-start')).toHaveLength(1);
 const published=storage.get(primary);
 expect(await run(()=>gs.commitStartAnnualSeasonRequest(request,session))).toMatchObject({ok:true,replayed:true});
 expect(storage.get(primary)).toBe(published);
},60000);

it('answers a real native interview via CAS, keeps failure/retry and cold replay effects once',async()=>{
 const w=initialWorld(20261129),option={text:'次の試合へ',popMod:2,moraleMod:4};
 w.news=[{id:'interview-native',type:'interview',headline:'試合後',options:[option]}];await setup(w);
 const callback=gs.handleInterview,before=await loadGame(),root=storage.get(primary),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
 expect(await run(()=>callback('interview-native',option))).toBe(false);expect(storage.get(primary)).toBe(root);expect(gs.news[0].answered).not.toBe(true);
 localStorage.setItem=write;expect(await run(()=>callback('interview-native',option))).toBe(true);
 const after=await loadGame(),team=after.teams.find(t=>t.id===w.myId),old=before.teams.find(t=>t.id===w.myId);
 expect(after.news[0].answered).toBe(true);expect(team.popularity).toBe(Math.min(100,old.popularity+2));expect(team.players[0].morale).toBe(Math.min(100,(old.players[0].morale||60)+4));
 expect(team.farm).toEqual(old.farm);const published=storage.get(primary);
 expect(await run(()=>callback('interview-native',option))).toBe(false);expect(storage.get(primary)).toBe(published);
 const {reduceAnnualInterview,annualInterviewRequest}=await import('../engine/annualInterview');
 expect(reduceAnnualInterview(after,annualInterviewRequest(before,'interview-native',option))).toMatchObject({ok:true,replayed:true});
 expect(reduceAnnualInterview(after,annualInterviewRequest(before,'interview-native',{...option,popMod:99}))).toMatchObject({ok:false});
},60000);

it('recovers an acknowledged interview publication and refuses a callback from a prior session',async()=>{
 const w=initialWorld(20261129),option={text:'次の試合へ',popMod:2,moraleMod:4};w.news=[{id:'ack-interview',type:'interview',options:[option]}];await setup(w);
 const callback=gs.handleInterview,read=localStorage.getItem;let interrupted=false;
 localStorage.getItem=key=>{if(key===primary&&gs.contractEconomy?.revision===1&&!interrupted){interrupted=true;throw Error('ack');}return read(key);};
 expect(await run(()=>callback('ack-interview',option))).toBe(false);localStorage.getItem=read;const root=storage.get(primary);
 expect(await run(()=>gs.recoverEconomyCommand())).toMatchObject({ok:true});expect(storage.get(primary)).toBe(root);expect((await loadGame()).news[0].answered).toBe(true);
 const cold=await loadGame();act(()=>gs.setScreen('title'));act(()=>expect(gs.hydrateSavedWorld(cold,{progressToken:gs.getProgressToken(),sessionToken:gs.getProgressSessionToken()})).toBe(true));
 expect(await run(()=>callback('ack-interview',option))).toBe(false);expect(storage.get(primary)).toBe(root);
},60000);

it('saves a monthly press answer with failure retry and cold match-history fields',async()=>{
 const {economyFixture}=await import('../engine/__tests__/fixtures/economyWorld');const{pickQuestion}=await import('../engine/pressConference');
 const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;w.pressEvent=pickQuestion(27);
 await setup(w);const callback=gs.handlePressAnswer,root=storage.get(primary),write=localStorage.setItem;
 localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};expect(await run(()=>callback(2))).toBe(false);expect(storage.get(primary)).toBe(root);
 localStorage.setItem=write;expect(await run(()=>callback(2))).toBe(true);const cold=await loadGame();expect(cold.lastPressDay).toBe(27);expect(cold.pressEvent).toBe(null);expect(cold.teams[0].popularity).toBe(52);
 const published=storage.get(primary);expect(await run(()=>callback(2))).toBe(false);expect(storage.get(primary)).toBe(published);
},60000);

it('recovers a published monthly press answer without applying its effects twice',async()=>{
 const{economyFixture}=await import('../engine/__tests__/fixtures/economyWorld');const{pickQuestion}=await import('../engine/pressConference');
 const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;w.pressEvent=pickQuestion(27);await setup(w);
 const read=localStorage.getItem;let interrupted=false;
 localStorage.getItem=key=>{if(key===primary&&gs.contractEconomy?.revision===1&&!interrupted){interrupted=true;throw Error('ack');}return read(key);};
 expect(await run(()=>gs.handlePressAnswer(2))).toBe(false);expect(gs.isEconomyRecoveryPending).toBe(true);localStorage.getItem=read;const root=storage.get(primary);
 expect(await run(()=>gs.recoverEconomyCommand())).toMatchObject({ok:true});expect(storage.get(primary)).toBe(root);expect(gs.pressEvent).toBe(null);expect(gs.myTeam.popularity).toBe(52);expect((await loadGame()).lastPressDay).toBe(27);
},60000);

it('shows an annual due question on clean hydration without dirtying or publishing, then saves its answer once',async()=>{
 const {economyFixture}=await import('../engine/__tests__/fixtures/economyWorld');const {pickQuestion}=await import('../engine/pressConference');
 const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;w.pressEvent=null;
 await setup(w,{cold:true});
 for(let i=0;i<50&&!gs.pressEvent;i++)await act(async()=>{await new Promise(r=>setTimeout(r,10));});
 expect(gs.pressEvent).toEqual(pickQuestion(27));
 expect(gs.getMatchHistorySnapshot().pressEvent).toBeNull();
 expect(gs.saveDirty).toBe(false);
 const root=storage.get(primary),write=localStorage.setItem;let writes=0;
 localStorage.setItem=(k,v)=>{if(k===primary)writes++;write(k,v);};
 const callback=gs.handlePressAnswer;
 expect(await run(()=>callback(2))).toBe(true);
 expect(writes).toBe(1);expect(storage.get(primary)).not.toBe(root);
 const cold=await loadGame();expect(cold.pressEvent).toBeNull();expect(cold.lastPressDay).toBe(27);expect(cold.teams[0].popularity).toBe(52);
 expect(gs.pressEvent).toBeNull();expect(await run(()=>callback(2))).toBe(false);expect(writes).toBe(1);
},60000);

it('keeps unrelated dirty data in a separate base save and recovers a derived answer without replay',async()=>{
 const {economyFixture}=await import('../engine/__tests__/fixtures/economyWorld');
 const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;w.pressEvent=null;
 await setup(w,{screen:'title'});expect(gs.pressEvent).toBeTruthy();
 const news={id:'unsaved-news',type:'game',headline:'保持するニュース'};
 act(()=>gs.setNews([news]));expect(gs.saveDirty).toBe(true);expect(gs.news).toContainEqual(news);
 const answerRevision=gs.contractEconomy.revision+1;
 const write=localStorage.setItem,read=localStorage.getItem;let writes=0,interrupted=false;
 localStorage.setItem=(k,v)=>{if(k===primary)writes++;write(k,v);};
 localStorage.getItem=k=>{if(k===primary&&gs.contractEconomy?.revision===answerRevision&&!interrupted){interrupted=true;throw Error('ack');}return read(k);};
 const callback=gs.handlePressAnswer;
 expect(await run(()=>callback(2))).toBe(false);expect(interrupted).toBe(true);
 expect(gs.isEconomyRecoveryPending).toBe(true);expect(writes).toBe(2);
 localStorage.getItem=read;const published=storage.get(primary);
 expect(await run(()=>gs.recoverEconomyCommand())).toMatchObject({ok:true});
 expect(storage.get(primary)).toBe(published);expect(writes).toBe(2);
 const cold=await loadGame();expect(cold.news).toContainEqual(news);expect(cold.lastPressDay).toBe(27);
 expect(cold.teams[0].popularity).toBe(52);expect(gs.pressEvent).toBeNull();
},60000);

it('honors an exact old stored question and rejects a stale or altered display choice',async()=>{
 const {economyFixture}=await import('../engine/__tests__/fixtures/economyWorld');
 const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;
 w.pressEvent={id:'old-question',question:'保存済みの質問',choices:[{label:'旧回答',text:'旧回答',popMod:3,moraleMod:1}]};
 await setup(w,{screen:'title'});expect(gs.pressEvent).toEqual(w.pressEvent);
 const old=gs.handlePressAnswer;act(()=>gs.setPressEvent({...w.pressEvent, choices:[{...w.pressEvent.choices[0],popMod:5}]}));
 const root=storage.get(primary);expect(await run(()=>old(0))).toBe(false);expect(storage.get(primary)).toBe(root);
 act(()=>gs.setPressEvent(w.pressEvent));
 expect(await run(()=>gs.handlePressAnswer(0))).toBe(true);
 const cold=await loadGame();expect(cold.teams[0].popularity).toBe(53);expect(cold.lastPressDay).toBe(27);
},60000);
