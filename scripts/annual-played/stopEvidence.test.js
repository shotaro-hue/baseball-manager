import { it, expect, vi } from 'vitest';
import { createStopEvidenceRecorder } from './stopEvidence.js';
const held = () => ({ activeProfile: '/formal/profile', action: { id: 1, pending: false },
  settlement: { safe: false, reason: 'quiescence-unconfirmed', lastError: null, pendingRead: false,
    lastSample: { actionId: 1, sampledAt: '2027-01-01T00:00:00Z', busy: true,
      queue: { isSaving: true, hasQueuedSave: false }, statuses: ['保存中'], resultVisible: false } },
  exitPending: true, contextClosed: false, originalError: 'original failure' });
it('writes the initial state once across many unchanged HOLD polls and preserves an explicit final result', async () => {
  const write = vi.fn(async () => true), record = createStopEvidenceRecorder({ write });
  const first = held(); await record(first);
  for (let i = 0; i < 10000; i++) {
    const next = held(); next.settlement.lastSample.sampledAt = new Date(1000 * i).toISOString();
    await record(next);
  }
  expect(write).toHaveBeenCalledOnce();
  await record(held(), { final: true });
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls.map(([n, value]) => [n, value.event])).toEqual([[1, 'initial'], [2, 'final']]);
  expect(first.settlement.lastSample.sampledAt).toBe('2027-01-01T00:00:00Z');
});
it.each([
  ['queue', p => p.settlement.lastSample.queue.hasQueuedSave = true],
  ['busy', p => p.settlement.lastSample.busy = false],
  ['status', p => p.settlement.lastSample.statuses = ['保存結果を確認しています']],
  ['result', p => p.settlement.lastSample.resultVisible = true],
  ['reason', p => p.settlement.reason = 'read-failed'],
  ['error', p => p.settlement.lastError = 'storage read failed'],
  ['closed', p => p.contextClosed = true],
  ['unknown field', p => p.settlement.lastSample.extraEvidence = { count: 2 }],
])('records a real %s change and final unknown state without authorizing close', async (_, change) => {
  const write = vi.fn(async () => true), record = createStopEvidenceRecorder({ write });
  await record(held()); const next = held(); change(next); await record(next); await record(next);
  await record(next, { final: true });
  expect(write).toHaveBeenCalledTimes(3);
  expect(write.mock.calls[1][1].event).toBe('change');
  expect(write.mock.calls[2][1].event).toBe('final');
  expect(write.mock.calls[2][1].settlement.safe).toBe(false);
  expect(write.mock.calls[2][1].exitPending).toBe(true);
});
it('preserves the eventual safe result and original failure', async () => {
  const write = vi.fn(async () => true), record = createStopEvidenceRecorder({ write });
  await record(held()); const final = held();
  final.settlement = { safe: true, reason: 'accepted-action-quiescent' }; final.exitPending = false;
  await record(final, { final: true });
  expect(write.mock.calls[1][1]).toMatchObject({ event: 'final', originalError: 'original failure', exitPending: false, settlement: { safe: true } });
});
it('retries a failed write on the same exclusive path instead of allocating unbounded partial files', async () => {
  const write = vi.fn(async () => false), record = createStopEvidenceRecorder({ write });
  for (let i = 0; i < 100; i++) await record(held());
  expect(new Set(write.mock.calls.map(([n]) => n))).toEqual(new Set([1]));
  write.mockResolvedValue(true); await record(held()); await record(held());
  expect(write).toHaveBeenCalledTimes(101);
  await record(held(), { final: true }); expect(write.mock.calls.at(-1)[0]).toBe(2);
});
it('does not lose the pending initial state when the writer throws', async () => {
  const write = vi.fn().mockRejectedValueOnce(Error('disk')).mockResolvedValue(true);
  const record = createStopEvidenceRecorder({ write });
  await expect(record(held())).rejects.toThrow('disk'); await record(held());
  expect(write.mock.calls.map(([n]) => n)).toEqual([1, 1]);
});
