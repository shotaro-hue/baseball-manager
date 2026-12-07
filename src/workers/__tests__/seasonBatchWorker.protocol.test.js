import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createSeasonProgressProtocol } from '../seasonProgressProtocol';
import { generateSeasonSchedule } from '../../engine/scheduleGen';
import { initialWorld } from '../../../scripts/annual-played/path';

let worker;
beforeAll(async () => {
  worker = { postMessage: vi.fn() }; vi.stubGlobal('self', worker);
  await import('../seasonBatchWorker');
});
afterAll(() => vi.unstubAllGlobals());
function run(payload) {
  worker.postMessage.mockClear(); worker.onmessage({ data: { type: 'START', payload } });
  return worker.postMessage.mock.calls.map(([message]) => message);
}
function request() {
  const snapshot = JSON.parse(gunzipSync(readFileSync(new URL('../../../e2e/fixtures/new-game.json.gz', import.meta.url))));
  Object.assign(snapshot, { saveId: 'worker-save', gameDay: 1, allStarDone: true });
  snapshot.schedule = generateSeasonSchedule(snapshot.year, snapshot.teams);
  return { taskId: 'worker-task', snapshot, count: 1, archiveRunId: 'worker-archive',
    protocol: createSeasonProgressProtocol(snapshot, { taskId: 'worker-task', sessionToken: 1 }) };
}

it.each(['batch', 'singleDay'])('runs the actual %s Worker with identity on progress, chunks and completion', mode => {
  const p = request(); p.mode = mode;
  if (mode === 'singleDay') {
    const matchup = p.snapshot.schedule[1].matchups.find(m => m.homeId === p.snapshot.myId || m.awayId === p.snapshot.myId);
    const isHome = matchup.homeId === p.snapshot.myId;
    p.gameContext = { selectedOpponentId: isHome ? matchup.awayId : matchup.homeId, isHome, useDh: true };
  }
  const before = structuredClone(p.snapshot);
  const messages = run(p);
  expect(messages.at(-1).type).toBe('DONE');
  expect(new Set(messages.map(m => m.type))).toEqual(new Set(['PROGRESS', 'ARCHIVE_CHUNK', 'DONE']));
  for (const m of messages) expect(m.payload).toMatchObject({ taskId: p.taskId, protocol: p.protocol });
  expect(messages.at(-1).payload.result.nextState.gameDay).toBe(2);
  expect(p.snapshot).toEqual(before);
});

it.each(['missing', 'unknown', 'saveId', 'revision', 'mode'])('rejects %s START without progress or chunks', kind => {
  const p = request();
  if (kind === 'missing') delete p.protocol;
  if (kind === 'unknown') p.protocol.protocolVersion = 99;
  if (kind === 'saveId') p.snapshot.saveId = 'other';
  if (kind === 'revision') p.snapshot.saveRevision = p.protocol.baseRevision + 1;
  if (kind === 'mode') p.mode = 'unknown';
  expect(run(p)).toEqual([expect.objectContaining({ type: 'ERROR' })]);
});

it.each(['batch', 'singleDay'])('produces formal real annual %s with no legacy fallback', mode => {
  const snapshot = initialWorld(20261129);
  const before = structuredClone(snapshot);
  const p = { taskId: 'annual-task', mode, snapshot, count: 1, archiveRunId: 'annual-archive',
    protocol: createSeasonProgressProtocol(snapshot, { taskId: 'annual-task', sessionToken: 2 }) };
  const messages = run(p);
  expect(messages.at(-1).type).toBe('DONE');
  expect(messages.every(m => JSON.stringify(m.payload.protocol) === JSON.stringify(p.protocol))).toBe(true);
  const w = messages.at(-1).payload.result.nextState;
  expect(w.gameDay).toBe(2); expect(w.contractEconomy.revision).toBe(snapshot.contractEconomy.revision+1);
  expect(w.teams.every(t=>t.wins+t.losses+t.draws===1)).toBe(true);
  expect(snapshot).toEqual(before);
});
