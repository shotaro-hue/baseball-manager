import { writeFileSync, renameSync, statSync } from 'node:fs';
// The prior file stays authoritative until observations and validated world
// can be published together. An interrupted .tmp is never a resume source.
export function writeCheckpoint(file, result, world) {
  if (!/^regular-\d+$/.test(result.stage) && !result.stages.some(s => s.stage === result.stage))
    throw Error('checkpoint missing stage observation');
  writeFileSync(file + '.tmp', JSON.stringify({ ...result, world }));
  renameSync(file + '.tmp', file);
  return statSync(file).size;
}
