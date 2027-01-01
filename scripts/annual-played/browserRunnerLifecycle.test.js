import { it, expect, vi } from 'vitest';
import { readFile, writeFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { createValidationContext } from './validationContext.js';
import { reserveAttemptEvidence } from './attemptEvidence.js';
import { createSettlementProbe } from './operationGate.js';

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
    createSettlementProbe, readBrowserCompletion: () => {},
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
