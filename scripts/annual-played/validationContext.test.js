import { it, expect, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { createValidationContext } from './validationContext.js';
function opened() {
  const lifecycle = createValidationContext(), context = new EventEmitter();
  context.close = vi.fn(async () => context.emit('close'));
  lifecycle.beginLaunch(); lifecycle.opened(context);
  return { lifecycle, context };
}
it('STOP between verified checkpoint close and relaunch needs no closed-page read or HOLD', async () => {
  const { lifecycle, context } = opened(), read = vi.fn(() => { throw Error('page closed'); });
  await lifecycle.closeVerified(async () => ({ safe: true, reason: 'primary-and-queue-verified' }));
  expect((await lifecycle.settlement(read)).safe).toBe(true);
  expect(read).not.toHaveBeenCalled(); expect(context.close).toHaveBeenCalledOnce();
});
it('an unexpected close with unknown save state stays unsafe even after an earlier safe sample', async () => {
  const { lifecycle, context } = opened();
  expect((await lifecycle.settlement(async () => ({ safe: true }))).safe).toBe(true);
  context.emit('close');
  expect((await lifecycle.settlement(vi.fn())).safe).toBe(false);
});
it('does not close when the fresh save verification fails', async () => {
  const { lifecycle, context } = opened();
  await expect(lifecycle.closeVerified(async () => ({ safe: false }))).rejects.toThrow(/unconfirmed/);
  expect(context.close).not.toHaveBeenCalled();
  expect((await lifecycle.settlement(async () => ({ safe: false }))).safe).toBe(false);
});
it('close failure and a close during verification cannot become verified termination', async () => {
  const { lifecycle, context } = opened();
  context.close.mockImplementation(async () => { context.emit('close'); throw Error('close failed'); });
  await expect(lifecycle.closeVerified(async () => ({ safe: true }))).rejects.toThrow('close failed');
  expect((await lifecycle.settlement(vi.fn())).safe).toBe(false);
  const other = opened();
  await expect(other.lifecycle.closeVerified(async () => { other.context.emit('close'); return { safe: true }; })).rejects.toThrow(/unconfirmed/);
});
it('a new launch invalidates the previous close proof; subsequent shutdown must verify again', async () => {
  const { lifecycle } = opened();
  await lifecycle.closeVerified(async () => ({ safe: true }));
  lifecycle.beginLaunch(); expect((await lifecycle.settlement(vi.fn())).safe).toBe(false);
  const context = new EventEmitter(); lifecycle.opened(context);
  const read = vi.fn(async () => ({ safe: false, reason: 'new-save-unconfirmed' }));
  expect((await lifecycle.settlement(read)).safe).toBe(false); expect(read).toHaveBeenCalledOnce();
});

it('a close while the settlement read is pending invalidates even a safe response', async () => {
  const { lifecycle, context } = opened();
  const result = await lifecycle.settlement(async () => { context.emit('close'); return { safe: true }; });
  expect(result.safe).toBe(false); expect(result.reason).toBe('context-changed-during-settlement');
});
