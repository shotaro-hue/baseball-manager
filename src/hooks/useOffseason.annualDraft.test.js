import { rookieFixture } from '../engine/__tests__/fixtures/rookieWorld';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { useGameState } from './useGameState';
import { useOffseason } from './useOffseason';
import { saveGame, loadGame } from '../engine/saveload';
import { quoteAnnualSpendingPlan } from '../engine/annualSpending';
import { toAnnualState } from '../engine/contractEconomy';
import { draftFixture } from '../engine/__tests__/fixtures/annualDraftWorld';
import { annualRookieProgress } from '../engine/annualDraft';

let gs, os, view, storage;
const primary = 'baseball_manager_v1';
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal('localStorage', { getItem: k => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, String(v)), removeItem: k => storage.delete(k) });
  vi.stubGlobal('indexedDB', new IDBFactory()); vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  for (const level of ['log', 'warn', 'error', 'table']) vi.spyOn(console, level).mockImplementation(() => {});
});
afterEach(() => { if (view) act(() => view.unmount()); view = null; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function setup(world = draftFixture()) {
  expect((await saveGame(world, { skipCompression: true })).ok).toBe(true);
  function Harness() { gs = useGameState(); os = useOffseason(gs); return null; }
  await act(async () => { view = create(React.createElement(Harness)); });
  act(() => expect(gs.hydrateSavedWorld(world, { progressToken: gs.getProgressToken(), sessionToken: gs.getProgressSessionToken() })).toBe(true));
  act(() => gs.setScreen('draft_review'));
}
async function run(operation) {
  let result, done = false, task;
  act(() => { task = Promise.resolve(operation()).then(r => { done = true; result = r; }); });
  for (let i = 0; i < 150 && !done; i++) await act(async () => { await new Promise(r => setTimeout(r, 10)); });
  await task; await act(async () => {}); return result;
}


it('saves candidate, nomination, CPU contract and handoff with one revision per barrier and cold restoration', async () => {
  await setup();
  expect(await run(() => os.handleAnnualDraft({type:'prepare'}))).toMatchObject({ok:true});
  expect(await run(() => os.handleAnnualDraft({type:'start'}))).toMatchObject({ok:true});
  const old=os.handleAnnualDraft;
  const before=storage.get(primary),revision=gs.contractEconomy.revision;
  const write=localStorage.setItem;localStorage.setItem=(k,v)=>{if(k===primary)throw Error('quota');write(k,v);};
  expect(await run(() => os.handleAnnualDraft({type:'nominate',playerId:'rookie'}))).toMatchObject({ok:false});
  expect(gs.contractEconomy.revision).toBe(revision);expect(storage.get(primary)).toBe(before);
  localStorage.setItem=write;
  expect(await run(() => os.handleAnnualDraft({type:'nominate',playerId:'rookie'}))).toMatchObject({ok:true});
  for(let i=0;i<170&&!gs.offseasonPlan.draftResult;i++) {
    const type=gs.offseasonPlan.draftViews.lottery.phase==='lottery'?'draw':'end';
    expect(await run(() => os.handleAnnualDraft({type}))).toMatchObject({ok:true});
  }
  for(const entry of annualRookieProgress(gs).humanPending)expect(await run(() => os.handleReserveRookie(entry.player.id))).toMatchObject({ok:true});
  const rev=gs.contractEconomy.revision;
  expect(await run(() => os.handleAnnualDraft({type:'cpu-contracts'}))).toMatchObject({ok:true});
  expect(gs.contractEconomy.revision).toBe(rev+1);
  expect(await run(() => os.handleAnnualDraft({type:'handoff'}))).toMatchObject({ok:true});
  const saved=await loadGame();expect(saved.contractEconomy.cycle.stage).toBe('ready-for-spring');
  expect(annualRookieProgress(saved).complete).toBe(true);
  act(()=>gs.setScreen('title'));
  act(()=>expect(gs.hydrateSavedWorld(saved,{progressToken:gs.getProgressToken(),sessionToken:gs.getProgressSessionToken()})).toBe(true));
  expect(await run(() => old({type:'end'}))).toMatchObject({ok:false,reason:'economy_session_conflict'});
});

it('publishes actual CPU rookie child receipts in a single revision without human decisions',async()=>{
  await setup(rookieFixture());const revision=gs.contractEconomy.revision;
  expect(await run(()=>os.handleAnnualDraft({type:'cpu-contracts'}))).toMatchObject({ok:true});
  expect(gs.contractEconomy.revision).toBe(revision+1);
  expect(gs.contractEconomy.engine.spending.reservations).toHaveLength(1);
  expect(gs.contractEconomy.engine.spending.reservations[0].proposal.teamId).toBe(1);
  expect(annualRookieProgress(gs).humanPending).toHaveLength(2);
  const saved=await loadGame();expect(saved.contractEconomy.engine.spending.reservations).toHaveLength(1);
});

it.each(['unstarted', 'market-open', 'handoff-market-open'])('rejects %s at the public save barrier without publishing a candidate', async kind => {
  const w = draftFixture();
  if (kind !== 'unstarted') {
    w.contractEconomy.clock.offseasonTurn = 36;
    w.offseasonPlan.draftViews = { draft: { pickIdx: 0 } };
  }
  if (kind === 'handoff-market-open') {
    w.offseasonPlan.draftViews.lottery = { annualVersion: 1, phase: 'done' };
    w.offseasonPlan.draftResult = { pool: w.offseasonPlan.draftPool, drafted: {} };
  }
  await setup(w);
  const root = storage.get(primary), saved = await loadGame(), revision = gs.contractEconomy.revision;
  expect(await run(() => os.handleAnnualDraft({ type: kind === 'handoff-market-open' ? 'handoff' : 'resume' })))
    .toMatchObject({ ok: false, reason: 'economy_command_invalid', error: expect.stringMatching(kind === 'unstarted' ? /保存済み.*会議/ : /第37ターン/) });
  expect(storage.get(primary)).toBe(root);
  expect(await loadGame()).toEqual(saved);
  expect(gs.contractEconomy.revision).toBe(revision);
  expect(gs.offseasonPlan).toEqual(saved.offseasonPlan);
});

it('saves and cold-restores a zero-index legacy conference without replacing its class or rules', async () => {
  const w = draftFixture(); delete w.offseasonPlan.draftRules;
  w.offseasonPlan.draftViews = { draft: { pickIdx: 0, drafted: {}, log: [] } };
  await setup(w);
  const revision = gs.contractEconomy.revision;
  expect(await run(() => os.handleAnnualDraft({ type: 'resume' }))).toMatchObject({ ok: true });
  const saved = await loadGame();
  expect(saved.contractEconomy.revision).toBe(revision + 1);
  expect(saved.offseasonPlan.draftPool).toEqual(w.offseasonPlan.draftPool);
  expect(saved.offseasonPlan.draftRules).toBeUndefined();
  expect(saved.offseasonPlan.draftViews.lottery).toMatchObject({ annualVersion: 1, phase: 'done' });
  expect(gs.offseasonPlan).toEqual(saved.offseasonPlan);
});
