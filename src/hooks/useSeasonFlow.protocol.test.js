import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSeasonFlow } from './useSeasonFlow';
import { economyClockFor } from '../engine/economyCalendar';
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

function annualHarness(world=initialWorld(20261129)) {
 world.contractEconomy.clock=economyClockFor({season:world.year,phase:'season',schedule:world.schedule,gameDay:world.gameDay});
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

it.each([
 ['all-star', 5, /オールスター/],
 ['regular-season-complete', 5, /全143試合/],
 ['decision', 5, /契約回答.*判断/],
 [null, 5, null],
])('preserves the annual requested count and notifies %s only after saving', async (stopReason, requestedCount, message) => {
 const world=initialWorld(20261129);
 if(stopReason==='all-star') {
  world.gameDay=world.allStarTriggerDay-3;
  world.teams.forEach(t=>{t.wins=world.gameDay-1;t.losses=0;t.draws=0;});
 }
 if(stopReason==='regular-season-complete') {
  world.allStarDone=true;world.gameDay=141;
  world.teams.forEach(t=>{t.wins=140;t.losses=0;t.draws=0;});
 }
 const h=annualHarness(world);
 act(()=>api.handleBatchSim(requestedCount));
 const worker=workers.at(-1);
 expect(h.commit.mock.calls[0][0].count).toBe(requestedCount);
 expect(worker.message.payload.count).toBe(requestedCount);
 expect(h.gs.notify).not.toHaveBeenCalled();
 const completedCount=stopReason==='regular-season-complete' ? 3 : stopReason ? 2 : 5;
 await act(async()=>send(worker,'DONE',{result:{...result(h),stoppedAtBoundary:!!stopReason,
  gameProgress:{requestedCount,executableCount:stopReason==='decision'?5:completedCount,completedCount,stopReason}}}));
 expect(h.gs.setScreen).toHaveBeenCalledWith('batch_result');
 if(message) {
  expect(h.gs.notify).toHaveBeenCalledWith(expect.stringMatching(message),'warn');
  expect(h.gs.notify).toHaveBeenCalledWith(expect.stringContaining('正式保存済み'),'warn');
 } else expect(h.gs.notify).not.toHaveBeenCalled();
});
it('rejects a final-round request with inconsistent saved progress before calculation',()=>{
 const world=initialWorld(20261129);world.allStarDone=true;world.gameDay=143;
 world.teams.forEach(t=>{t.wins=141;t.losses=0;t.draws=0;});
 const h=annualHarness(world);act(()=>api.handleBatchSim(5));
 expect(h.commit).not.toHaveBeenCalled();expect(workers).toHaveLength(0);
 expect(h.gs.notify).toHaveBeenCalledWith(expect.stringMatching(/進行位置/),'warn');
});
it('preserves the season request while the annual engine retains its safe ceiling',()=>{
 const h=annualHarness();act(()=>api.handleSeasonSim());
 expect(h.commit.mock.calls[0][0].count).toBe(143);
 expect(workers.at(-1).message.payload.count).toBe(143);
});

it('does not claim a boundary result was saved when formal publication fails', async()=>{
 const h=annualHarness();
 h.commit.mockImplementationOnce(async(request,calculate)=>{await calculate(h.gs,request);return {ok:false,error:'保存失敗テスト'};});
 act(()=>api.handleBatchSim(5));const worker=workers.at(-1);
 await act(async()=>send(worker,'DONE',{result:{...result(h),gameProgress:{requestedCount:5,executableCount:2,completedCount:2,stopReason:'all-star'}}}));
 expect(h.gs.setScreen).not.toHaveBeenCalledWith('batch_result');
 expect(h.gs.notify).toHaveBeenCalledWith('保存失敗テスト','warn');
 expect(h.gs.notify.mock.calls.some(([text])=>text.includes('正式保存済み'))).toBe(false);
 expect(h.commit).toHaveBeenCalledTimes(1);
});

it('keeps a refused PS calculation on the series screen with its reason and no saved-result claim',async()=>{
 const message='休養だけでは開催できません。編成を確認してください。';
 const commit=vi.fn(async()=>({ok:false,reason:'economy_command_invalid',error:message}));
 const h=setup({...initialWorld(20261129),gameDay:144,commitAnnualGameRequest:commit});
 let r;await act(async()=>{r=await api.advanceAnnualPostseason(1);});
 expect(r).toEqual({ok:false,message});expect(h.gs.setScreen).not.toHaveBeenCalled();
 expect(h.gs.notify).toHaveBeenCalledWith(message,'warn');expect(workers).toHaveLength(0);
});

it('calculates the formerly blocked special boundary through the formal Worker', () => {
 const world=initialWorld(20261129);world.gameDay=world.allStarTriggerDay-1;
 world.teams.forEach(t=>{t.wins=world.gameDay-1;t.losses=0;t.draws=0;});
 const h=annualHarness(world);act(()=>api.handleBatchSim(5));
 expect(h.commit).toHaveBeenCalledTimes(1);expect(workers.at(-1).message.payload.count).toBe(5);
});
