import { expect, it } from 'vitest';
import { annualGameEvidenceProof } from '../annualGameEvidence';

// Recorded with the existing algorithm. Persisted receipts must keep their
// exact proof across implementations, including UTF-16 surrogate code units.
it.each([
  [null, '77074ba42c70895ce19c770243900584'],
  [{}, '5465b82599125d5180ad3f930c750669'],
  [[0, -1, 1.5, null, true, '球歴\ud800'], '66746af28ea678980cbf5428f527e134'],
  [{ b: 1, a: { z: 2, y: [1, 2] } }, 'd975f4bb2e755f61ecf291813b76fe2d'],
])('preserves the stored game evidence proof for %j', (value, proof) => {
  expect(annualGameEvidenceProof(value)).toBe(proof);
});
