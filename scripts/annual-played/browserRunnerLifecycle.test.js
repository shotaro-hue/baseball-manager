import { it, expect, vi } from 'vitest';
import { readFile, writeFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { createValidationContext } from './validationContext.js';
import { reserveAttemptEvidence } from './attemptEvidence.js';
import { createSettlementProbe } from './operationGate.js';
import { createStopEvidenceRecorder } from './stopEvidence.js';

// Exercise the actual runner functions with closed-page/filesystem boundaries
// replaced. No game/profile is mounted and no long-term operation is started.
const source = await readFile(process.env.VALIDATION_RUNNER_SOURCE ?? new URL('../validate-phase1f-browser.mjs', import.meta.url), 'utf8');
const finishStart = source.indexOf('function contextSettlementProbe()') >= 0
  ? source.indexOf('function contextSettlementProbe()') : source.indexOf('async function finishValidationContext()');
const finishSource = source.slice(finishStart, source.indexOf('\nasync function idle()', finishStart));
async function shutdown(verified) {
  const contextLifecycle = createValidationContext(), context = new EventEmitter(), writes = new Map();
  context.close = vi.fn(async () => context.emit('close'));
  contextLifecycle.beginLaunch(); contextLifecycle.opened(context);
  if (verified) await contextLifecycle.closeVerified(async () => ({ safe: true, reason: 'checkpoint-verified' }));
  else context.emit('close');
  const page = { evaluate: vi.fn(async () => { throw Error('Target page, context or browser has been closed'); }) };
  await runInNewContext(`(async()=>{${finishSource};await finishValidationContext();})()`, {
    process, contextLifecycle, context, page, contextClosed: true, years: 5,
    operationGate: { shutdownAction: null, settledId: 0, stopped: true, latch: vi.fn() },
    createSettlementProbe, createStopEvidenceRecorder, readBrowserCompletion: () => {},
    browserResourceStatus: async () => ({ diskFreeBytes: 2 * 1024 ** 3, memoryHeadroomBytes: 1024 ** 3 }),
    admission: { state: { formalOut: '/formal' } }, out: '/formal', report: { attempts: [{}], stages: [] },
    attempt: { directory: '/formal/attempt-uuid' }, attemptId: 'uuid', stopSequence: 0,
    terminalError: Error('STOP before relaunch'), existsSync: p => p === '/formal/STOP',
    writeFile: async (p, value) => writes.set(p, value), console,
    setTimeout: fn => { fn(); },
  });
  return { writes, page };
}
it('runner skips closed-page settlement and HOLD after verified close followed by STOP', async () => {
  const { writes, page } = await shutdown(true);
  expect(writes.has('/formal/HOLD.json')).toBe(false);
  expect(page.evaluate).not.toHaveBeenCalled();
  const record = [...writes].find(([p]) => p.includes('stop-'));
  expect(JSON.parse(record[1]).settlement.safe).toBe(true);
});
it('runner retains HOLD for unexpected termination with unconfirmed save state', async () => {
  const { writes } = await shutdown(false);
  expect(writes.has('/formal/HOLD.json')).toBe(true);
});
it('runner reservation cannot overwrite the earlier runner when report was never saved', async () => {
  const out = await mkdtemp(tmpdir() + '/runner-reservation-');
  try {
    const begin = source.indexOf('report.attempts??=[];'), end = source.indexOf('async function launch(', begin);
    const reservation = source.slice(begin, end).replaceAll('import.meta.url', "'file:///runner.mjs'");
    const create = runnerSource => runInNewContext(`(async()=>{${reservation};})()`, {
      URL, out, report: { stages: [] }, runnerSource, productTree: 'fixture', productDiffSha256: 'fixture',
      productChangeReview: null, batchCap: 5, years: 5, postseasonSingle: false,
      postseasonStepReason: null, batchCapReason: null, priorBatchCap: 5,
      execFileSync: () => 'fixture', createHash, reserveAttemptEvidence,
      readFile: async () => runnerSource,
      writeFile,
    });
    await create('first runner');
    const runners = async () => {
      const paths = [];
      for (const name of await readdir(out)) {
        if (name.endsWith('.mjs')) paths.push(out + '/' + name);
        else if (name.startsWith('attempt-')) paths.push(out + '/' + name + '/runner.mjs');
      }
      return paths;
    };
    const first = await runners(); expect(first).toHaveLength(1);
    await create('second runner'); // report still has no attempts
    expect(await readFile(first[0], 'utf8')).toBe('first runner');
    expect(await runners()).toHaveLength(2);
  } finally { await rm(out, { recursive: true, force: true }); }
});

it('runner retains one initial, one changed and one final stop record across repeated HOLD polls', async () => {
  const writes = new Map(), record = vi.fn(async (path, value) => { writes.set(path, value); });
  const state = { safe: false, reason: 'quiescence-unconfirmed', lastSample: {
    sampledAt: '2027-01-01T00:00:00Z', busy: true, resultVisible: false,
    queue: { isSaving: true, hasQueuedSave: false }, statuses: ['保存中'] } };
  let samples = 0;
  const lifecycle = { settlement: async () => { samples++;
    return samples > 100 ? { safe: true, reason: 'accepted-action-quiescent' }
      : { ...state, lastSample: { ...state.lastSample, sampledAt: new Date(samples * 1000).toISOString() } };
  }, closeVerified: vi.fn(async () => {}) };
  // Run only finishValidationContext to control the probe without page/GM input.
  const start = source.indexOf('async function finishValidationContext()');
  const finish = source.slice(start, source.indexOf('\nasync function idle()', start));
  await runInNewContext(`(async()=>{${finish};await finishValidationContext();})()`, {
    process, years: 5, context: {}, contextClosed: false,
    contextSettlementProbe: () => ({ observe: () => lifecycle.settlement() }),
    closeValidationContext: () => lifecycle.closeVerified(),
    operationGate: { shutdownAction: null, stopped: true, latch: vi.fn() },
    admission: { state: { formalOut: '/formal' } }, out: '/formal', report: { attempts: [{}], stages: [] },
    attempt: { directory: '/formal/attempt-uuid' }, attemptId: 'uuid', stopSequence: 0,
    terminalError: Error('original failure'), existsSync: () => true,
    createStopEvidenceRecorder, writeFile: async (path, value) => { if(path === '/formal/HOLD.json')throw Error('EEXIST');return record(path, value); }, console: {error:()=>{}}, setTimeout: fn => { fn(); },
  }, { importModuleDynamically: () => Promise.resolve({ rename: async () => {} }) });
  const stopRecords = [...writes].filter(([path]) => /\/stop-/.test(path)).map(([, value]) => JSON.parse(value));
  expect(stopRecords).toHaveLength(3);
  expect(stopRecords.map(value => value.event)).toEqual(['initial', 'change', 'final']);
  expect(stopRecords.at(-1)).toMatchObject({ exitPending: false, settlement: { safe: true } });
  expect(lifecycle.closeVerified).toHaveBeenCalledOnce();
});

it('runner bounds repeated stop-write warnings while trying the final failure receipt', async () => {
  let samples = 0;
  const warning = vi.fn(), attemptedStops = [];
  const state = { safe: false, reason: 'quiescence-unconfirmed', lastSample: {
    sampledAt: '2027-01-01T00:00:00Z', busy: true, resultVisible: false,
    queue: { isSaving: true, hasQueuedSave: false }, statuses: ['保存中'] } };
  const start = source.indexOf('async function finishValidationContext()');
  const finish = source.slice(start, source.indexOf('\nasync function idle()', start));
  await runInNewContext(`(async()=>{${finish};await finishValidationContext();})()`, {
    process, years: 5, context: {}, contextClosed: false,
    contextSettlementProbe: () => ({ observe: () => {
      samples++;
      return samples > 100 ? { safe: true, reason: 'accepted-action-quiescent' }
        : { ...state, lastSample: { ...state.lastSample, sampledAt: new Date(samples * 1000).toISOString() } };
    } }), closeValidationContext: vi.fn(async () => {}),
    operationGate: { shutdownAction: null, stopped: true, latch: vi.fn() },
    admission: { state: { formalOut: '/formal' } }, out: '/formal', report: { attempts: [{}], stages: [] },
    attempt: { directory: '/formal/attempt-uuid' }, attemptId: 'uuid', stopSequence: 0,
    terminalError: Error('original failure'), existsSync: () => true,
    createStopEvidenceRecorder, writeFile: async (path, value) => {
      if(path === '/formal/HOLD.json')throw Error('EEXIST');
      if(path.includes('/stop-')) { attemptedStops.push([path, JSON.parse(value)]); throw Error((samples>50?'EIO: ':'ENOSPC: ')+path); }
    }, console: { error: warning }, setTimeout: fn => { fn(); },
  });
  expect(new Set(attemptedStops.map(([path]) => path)).size).toBe(3);
  expect(attemptedStops.at(-1)[1]).toMatchObject({ event: 'final', exitPending: false });
  // Initial failure, changed write error, changed/final stop paths, existing HOLD.
  expect(warning).toHaveBeenCalledTimes(5);
  expect(attemptedStops).toHaveLength(102);
});
