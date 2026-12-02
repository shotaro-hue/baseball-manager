import { it, expect } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeCheckpoint } from './checkpoint';
it('publishes stage observation with its world and retains the last boundary on incomplete retirement capture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'annual-checkpoint-')), file = join(dir, 'checkpoint.json');
  try {
    writeCheckpoint(file, { stage: 'demands', stages: [{ stage: 'demands' }] }, { revision: 4 });
    const old = readFileSync(file, 'utf8');
    expect(() => writeCheckpoint(file, { stage: 'retired', stages: [] }, { revision: 5 })).toThrow(/observation/);
    expect(readFileSync(file, 'utf8')).toBe(old);
    writeCheckpoint(file, { stage: 'retired', stages: [{ stage: 'retired' }] }, { revision: 5 });
    expect(JSON.parse(readFileSync(file)).world.revision).toBe(5);
  } finally { rmSync(dir, { recursive: true }); }
});
