import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { acquisitionFixture } from '../../src/engine/__tests__/fixtures/acquisitionWorld';
import { canonicalHash, fingerprintWorld } from './worldComparison';

it('a separate CLI process rejects edited imported world data before publishing a resume save or replacing its checkpoint', () => {
  const dir = mkdtempSync(join(tmpdir(), 'annual-cli-corrupt-')), file = join(dir, '20261129.checkpoint.json');
  try {
    const world = acquisitionFixture({ phase: 'offseason', date: '2026-12-01' }), fingerprint = fingerprintWorld(world);
    const checkpoint = { format: 1, comparisonVersion: fingerprint.version, seed: 20261129, chunkSize: 11,
      stage: 'market-turn-12', stages: [{ stage: 'market-turn-12' }], metrics: [], careers: [], careerHash: canonicalHash([]),
      saves: [{ label: 'market-turn-12', hash: fingerprint.hash, continuationHash: fingerprint.continuationHash,
        comparisonVersion: fingerprint.version }], world };
    world.year++;
    const raw = JSON.stringify(checkpoint); writeFileSync(file, raw);
    const run = spawnSync(process.execPath, ['scripts/validate-annual-played.mjs', '--seed', '20261129', '--out', dir, '--resume', file],
      { cwd: resolve(import.meta.dirname, '../..'), encoding: 'utf8' });
    expect(run.status, run.stderr).toBe(1);
    expect(JSON.parse(readFileSync(join(dir, '20261129.error.json')))).toMatchObject({ error: 'checkpoint world hash mismatch:market-turn-12' });
    expect(readFileSync(file, 'utf8')).toBe(raw);
    expect(existsSync(join(dir, '20261129.json'))).toBe(false);
  } finally { rmSync(dir, { recursive: true }); }
});
