import { it, expect } from 'vitest';
import { mkdtemp, readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { reserveAttemptEvidence } from './attemptEvidence.js';
it('preserves all prior evidence when STOP/crash leaves report attempt count unchanged', async () => {
  const out = await mkdtemp(tmpdir() + '/validation-attempt-');
  try {
    await writeFile(out + '/report.json', '{"attempts":[]}');
    await writeFile(out + '/runner-attempt-1.mjs', 'legacy runner');
    await mkdir(out + '/attempt-1');
    const metadata = { head: 'fixture', number: 1 };
    const first = await reserveAttemptEvidence(out, metadata, 'first runner');
    for (const name of ['actions.jsonl','stop.json','hold.json','error.json','screen.png','other'])
      await writeFile(first.directory + '/' + name, 'original ' + name);
    const before = await Promise.all((await readdir(first.directory)).map(async name => [name, await readFile(first.directory + '/' + name)]));
    // Do not publish first in report.json. Resume with exactly the same count.
    const next = await reserveAttemptEvidence(out, metadata, 'next runner');
    expect(next.id).not.toBe(first.id); expect(next.directory).not.toBe(first.directory);
    for (const [name, bytes] of before) expect(await readFile(first.directory + '/' + name)).toEqual(bytes);
    expect(await readFile(out + '/runner-attempt-1.mjs','utf8')).toBe('legacy runner');
    expect(JSON.parse(await readFile(next.directory + '/attempt.json','utf8')).id).toBe(next.id);
  } finally { await rm(out, { recursive: true, force: true }); }
});
