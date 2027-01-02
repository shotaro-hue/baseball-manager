// Compare shutdown state, not the clock on repeated read-only samples. Preserve
// every other field, including unknown fields, so a new reason/result is saved.
function stateSignature(payload) {
  const settlement = payload.settlement;
  const sample = settlement?.lastSample;
  if (!sample || typeof sample !== 'object') return JSON.stringify(payload);
  const { sampledAt, ...state } = sample;
  return JSON.stringify({ ...payload, settlement: { ...settlement, lastSample: state } });
}

// The caller keeps exclusive attempt paths and controls HOLD/drain separately.
// Failed writes retry the same path; they never allocate a file on every poll.
export function createStopEvidenceRecorder({ write, now = () => new Date().toISOString() }) {
  let lastSignature = null, pending = null, sequence = 0;
  return async (payload, { final = false } = {}) => {
    const signature = stateSignature(payload);
    if (!final && signature === lastSignature) return false;
    if (!pending || pending.signature !== signature || pending.final !== final) {
      pending = { signature, final, sequence: ++sequence,
        record: { at: now(), event: final ? 'final' : lastSignature === null ? 'initial' : 'change', ...payload } };
    }
    const saved = await write(pending.sequence, pending.record);
    if (saved) { lastSignature = signature; pending = null; }
    return saved;
  };
}
