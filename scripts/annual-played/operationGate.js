// Dispatch admission and read-only shutdown are separate. A STOP never starts
// another UI operation, and an unresolved save never authorizes browser close.
export function createOperationGate({ check, stopRequested, record = () => {}, now = () => new Date().toISOString() }) {
  let latched = false, sequence = 0, last = null, unsettled = null, settled = 0;
  const before = async () => {
    if (latched) throw Error('Validation STOP is latched');
    try { await check(); } catch (error) { latched = true; throw error; }
    if (latched || stopRequested()) { latched = true; throw Error('Validation STOP before dispatch'); }
  };
  return {
    before, latch: () => { latched = true; },
    get stopped() { return latched; },
    get last() { return last; },
    get settledId() { return settled; },
    get shutdownAction() { return unsettled ?? last; },
    markSettled() { if (last) settled = last.id; unsettled = null; },
    async perform(label, operation, metadata = {}) {
      await before();
      // Recheck after resuming from before(): STOP can arrive in that microtask.
      if (latched || stopRequested()) { latched = true; throw Error('Validation STOP before dispatch'); }
      // No await, logging, or other work between the final STOP check and call.
      const accepted = last = { id: ++sequence, label, ...metadata, acceptedAt: now(), pending: true };
      if (!accepted.uiOnly) unsettled = accepted;
      let work;
      try { work = Promise.resolve(operation()); }
      catch (error) { accepted.pending = false; throw error; }
      try { record({ event: 'accepted', ...accepted }); }
      catch (error) { await work.catch(() => {}); accepted.pending = false; throw error; }
      try { return await work; }
      finally { accepted.pending = false; accepted.acknowledgedAt = now(); }
    },
  };
}

export function createSettlementProbe({ sample, action, settledId = 0,
  physicalResources, now = () => Date.now(), delay = ms => new Promise(r => setTimeout(r, ms)) }) {
  let pending = null, lastSample = null, lastError = null;
  return {
    async observe(windowMs = 180000) {
      const deadline = now() + windowMs;
      while (now() < deadline) {
        let resources;
        try { resources = await physicalResources(); }
        catch (error) { return { safe: false, reason: 'resource-read-failed', lastSample, lastError: String(error) }; }
        if (![resources.diskFreeBytes, resources.memoryHeadroomBytes].every(Number.isFinite))
          return { safe: false, reason: 'resource-read-invalid', lastSample };
        if (resources.diskFreeBytes < 1024 ** 3 || resources.memoryHeadroomBytes < 768 * 1024 ** 2)
          return { safe: false, reason: 'physical-resource-shortage', lastSample, lastError };
        if (!pending) {
          pending = { done: false };
          const entry = pending;
          entry.promise = Promise.resolve().then(sample).then(value => { entry.value = value; entry.done = true; },
            error => { entry.error = String(error); entry.done = true; });
        }
        await Promise.race([pending.promise, delay(Math.min(2000, Math.max(1, deadline - now())))]);
        if (pending.done) {
          const entry = pending; pending = null;
          if (entry.error) { lastError = entry.error; return { safe: false, reason: 'read-failed', lastSample, lastError }; }
          lastSample = entry.value;
          const fresh = !action || (lastSample.actionId === action.id
            && Date.parse(lastSample.sampledAt) >= Date.parse(action.acceptedAt));
          const witnessed = !action || settledId >= action.id || action.uiOnly === true || lastSample.resultVisible === true;
          if (fresh && witnessed && !action?.pending && !lastSample.busy
            && !lastSample.queue.isSaving && !lastSample.queue.hasQueuedSave)
            return { safe: true, reason: 'accepted-action-quiescent', lastSample };
        }
        await delay(Math.min(10000, Math.max(0, deadline - now())));
      }
      return { safe: false, reason: 'quiescence-unconfirmed', lastSample, lastError, pendingRead: Boolean(pending) };
    },
  };
}
