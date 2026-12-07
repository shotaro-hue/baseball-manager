import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSeasonFlow } from './useSeasonFlow';
import { initialWorld } from '../../scripts/annual-played/path';
const { workers, archive } = vi.hoisted(() => ({ workers: [], archive: {
  append: vi.fn(), seal: vi.fn(async () => null), adopt: vi.fn(), discard: vi.fn(async () => {}),
} }));
vi.mock('../workers/seasonBatchWorker?worker', () => ({ default: class {
  constructor() { workers.push(this); } postMessage(message) { this.message = message; } terminate() { this.terminated = true; }
} }));
vi.mock('../engine/battedBallReceipts', () => ({ createBattedBallReceiptRun: () => archive }));
let view, api;
beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { act(() => view?.unmount()); workers.length = 0; vi.clearAllMocks(); vi.restoreAllMocks(); });
function setup(world = {}) {
  const teams = [0, 1].map(id => ({ id, wins: 0, losses: 0, draws: 0, players: [], farm: [] }));
  let token = 1, session = 1;
  const gs = { saveId: 'protocol-save', myId: 0, gameDay: 1, year: 2027, saveRevision: 0, teams,
    schedule: [null, { matchups: [{ homeId: 0, awayId: 1 }] }], ...world,
    getGameResultsMap: () => ({}), getSeasonHistory: () => ({}), getNewsBySelector: () => [], getMailboxBySelector: () => [], getScheduleArchive: () => [],
    getProgressToken: () => token, getProgressSessionToken: () => session,
    setIsAutoSaveSuspended: vi.fn(), setScreen: vi.fn(), notify: vi.fn(), setPregameError: vi.fn(),
    setNews: vi.fn(), setMailbox: vi.fn(), setSeasonHistory: vi.fn(), setFaPool: vi.fn(),
    setSaveRevision: vi.fn(), setSaveExists: vi.fn(), applyProgressCandidate: vi.fn(() => true),
    applyMatchResultPatch: vi.fn(() => ({})), handleSave: vi.fn(async () => ({ ok: true })),
  };
  gs.myTeam = gs.teams.find(t => t.id === gs.myId);
  function Harness() { api = useSeasonFlow(gs); return null; }
  act(() => { view = create(React.createElement(Harness)); });
  return { gs, stale() { token++; }, reload() { session++; }, start() { act(() => api.handleBatchSim(1)); return workers.at(-1); } };
}
function send(worker, type, extra = {}, protocol = worker.message.payload.protocol) {
  worker.onmessage({ data: { type, payload: { taskId: worker.message.payload.taskId, protocol, ...extra } } });
}
const result = h => ({ nextState: { ...h.gs, gameDay: 2, news: [], mailbox: [], seasonHistory: {}, faPool: [] },
  batchResults: [], batchMeta: {} });

it.each(['PROGRESS', 'ARCHIVE_CHUNK', 'DONE', 'CANCEL', 'ERROR'])('rejects a mismatched %s before history staging or state adoption', async type => {
  const h = setup(), worker = h.start(), protocol = { ...worker.message.payload.protocol, saveId: 'other' };
  await act(async () => { send(worker, type, { chunk: {}, result: result(h) }, protocol); });
  expect(archive.append).not.toHaveBeenCalled(); expect(archive.seal).not.toHaveBeenCalled();
  expect(h.gs.applyProgressCandidate).not.toHaveBeenCalled(); expect(h.gs.handleSave).not.toHaveBeenCalled();
  expect(worker.terminated).toBe(true);
});

it('rejects the old unversioned Worker protocol without adopting or saving', async () => {
  const h = setup(), worker = h.start();
  await act(async () => { send(worker, 'DONE', { result: result(h) }, null); });
  expect(h.gs.applyProgressCandidate).not.toHaveBeenCalled(); expect(h.gs.handleSave).not.toHaveBeenCalled();
});

it.each(['stale', 'reload'])('discards matching chunks and results after %s', async change => {
  const h = setup(), worker = h.start(); h[change]();
  await act(async () => { send(worker, 'ARCHIVE_CHUNK', { chunk: {} }); send(worker, 'DONE', { result: result(h) }); });
  expect(archive.append).not.toHaveBeenCalled(); expect(archive.seal).not.toHaveBeenCalled();
  expect(h.gs.applyProgressCandidate).not.toHaveBeenCalled();
});

it('settles once and ignores chunks and delayed DONE after completion', async () => {
  const h = setup(), worker = h.start();
  await act(async () => {
    send(worker, 'DONE', { result: result(h) });
    send(worker, 'ARCHIVE_CHUNK', { chunk: {} }); send(worker, 'DONE', { result: result(h) });
  });
  expect(archive.append).not.toHaveBeenCalled(); expect(archive.seal).toHaveBeenCalledTimes(1);
  expect(h.gs.applyProgressCandidate).toHaveBeenCalledTimes(1); expect(h.gs.handleSave).toHaveBeenCalledTimes(1);
});

it('drops late chunks and results after cancellation', async () => {
  const h = setup(), worker = h.start();
  await act(async () => { send(worker, 'CANCEL'); send(worker, 'ARCHIVE_CHUNK', { chunk: {} }); send(worker, 'DONE', { result: result(h) }); });
  expect(archive.append).not.toHaveBeenCalled(); expect(archive.seal).not.toHaveBeenCalled();
  expect(h.gs.applyProgressCandidate).not.toHaveBeenCalled(); expect(h.gs.handleSave).not.toHaveBeenCalled();
});

it('blocks unconnected annual tactical/callback and direct legacy trade mail before any mutation', async () => {
  const world = initialWorld(20261129), before = structuredClone(world), h = setup(world);
  await act(async () => {
    api.handleModeSelect('tactical');
    await api.handleAutoSimEnd({ score: { my: 1, opp: 0 } });
    await api.handleTacticalGameEnd({ score: { my: 1, opp: 0 } });
    api.tryGenerateCpuOffer();
  });
  expect(workers).toHaveLength(0); expect(archive.append).not.toHaveBeenCalled();
  expect(h.gs.applyProgressCandidate).not.toHaveBeenCalled(); expect(h.gs.setScreen).not.toHaveBeenCalled();
  expect(h.gs.notify).toHaveBeenCalledWith(expect.stringMatching(/新契約制度.*通常試合/), 'warn');
  expect(world).toEqual(before);
});

function annualHarness() {
 const world=initialWorld(20261129);
 const commit=vi.fn(async(request,calculate)=>{try {await calculate(world,request);return {ok:true};}catch(error){return {ok:false,error:error.message};}});
 archive.seal.mockResolvedValue({version:1,saveId:world.saveId,coverage:'legacy_unverified',head:null});
 const h=setup({...world,commitAnnualGameRequest:commit});
 return {...h,commit};
}
it.each(['PROGRESS','ARCHIVE_CHUNK','DONE','CANCEL','ERROR'])('rejects annual mismatched %s before sealing or publication',async type=>{
 const h=annualHarness(),worker=h.start();
 await act(async()=>{send(worker,type,{chunk:{},result:result(h)},{...worker.message.payload.protocol,baseRevision:999});});
 expect(archive.append).not.toHaveBeenCalled();expect(archive.seal).not.toHaveBeenCalled();
 expect(h.gs.setScreen).toHaveBeenCalledWith('hub');expect(worker.terminated).toBe(true);
});
it('closes the annual receiver on Worker crash, ignoring its delayed chunks and DONE',async()=>{
 const h=annualHarness(),worker=h.start();
 await act(async()=>{worker.onerror();send(worker,'ARCHIVE_CHUNK',{chunk:{}});send(worker,'DONE',{result:result(h)});});
 expect(archive.append).not.toHaveBeenCalled();expect(archive.seal).not.toHaveBeenCalled();expect(h.gs.setScreen).toHaveBeenCalledWith('hub');
});
it('rechecks annual session after history seal and never publishes the stale candidate',async()=>{
 const h=annualHarness(),worker=h.start();let release;
 archive.seal.mockImplementationOnce(()=>new Promise(r=>{release=r;}));
 await act(async()=>{send(worker,'DONE',{result:result(h)});});
 expect(archive.seal).toHaveBeenCalledTimes(1);h.reload();
 await act(async()=>{release({version:1,saveId:h.gs.saveId,coverage:'complete',head:null});send(worker,'ARCHIVE_CHUNK',{chunk:{}});});
 expect(archive.append).not.toHaveBeenCalled();expect(h.gs.setScreen).not.toHaveBeenCalled();expect(archive.discard).toHaveBeenCalled();
});
