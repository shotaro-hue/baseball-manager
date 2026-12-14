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
async function setup(world = realWorld()) {
  expect((await saveGame(world, { skipCompression: true })).ok).toBe(true);
  function Harness() {
    gs = useGameState();
    return null;
  }
  await act(async () => { view = create(React.createElement(Harness)); });
  act(() => expect(gs.hydrateSavedWorld(world, { progressToken: gs.getProgressToken(), sessionToken: gs.getProgressSessionToken() })).toBe(true));
  act(() => gs.setScreen('hub'));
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
