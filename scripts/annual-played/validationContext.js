// A close event alone never proves that a pending save completed. Only a
// successful explicit close after a fresh verification may bypass page reads.
export function createValidationContext() {
  let current = null, state = 'not-opened', receipt = null;
  return {
    beginLaunch() { current = null; state = 'launch-unconfirmed'; receipt = null; },
    opened(context) {
      current = context; state = 'open'; receipt = null;
      context.on('close', () => { if (current === context) state = 'closed-unconfirmed'; });
    },
    async closeVerified(verify) {
      if (state === 'closed-verified') return receipt;
      const context = current;
      if (!context || state !== 'open') throw Error('Context is not open for verified close');
      const proof = await verify();
      if (!proof?.safe || current !== context || state !== 'open') throw Error('Context close safety is unconfirmed');
      await context.close();
      if (current !== context) throw Error('Context changed while closing');
      receipt = proof; state = 'closed-verified';
    },
    async settlement(observe) {
      if (state === 'closed-verified') return { safe: true, reason: 'verified-context-closed', receipt };
      if (state !== 'open') return { safe: false, reason: state };
      const context = current, proof = await observe();
      if (current !== context || state !== 'open') return { safe: false, reason: 'context-changed-during-settlement' };
      return proof;
    },
  };
}
