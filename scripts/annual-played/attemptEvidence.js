import { mkdir, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

// Directory creation is exclusive and happens before report.json is updated.
// A crash/STOP before the report write therefore cannot reuse any evidence path.
export async function reserveAttemptEvidence(out, metadata, runnerSource) {
  const id = randomUUID(), directory = `${out}/attempt-${id}`;
  await mkdir(directory);
  await writeFile(`${directory}/attempt.json`, JSON.stringify({ ...metadata, id, directory }, null, 2), { flag: 'wx' });
  await writeFile(`${directory}/runner.mjs`, runnerSource, { flag: 'wx' });
  return { ...metadata, id, directory };
}
