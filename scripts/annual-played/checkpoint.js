import { writeFileSync, renameSync, statSync } from 'node:fs';
// Validate imported domain data against the last already-validated save before
// the importer publishes a new save or replaces any checkpoint evidence.
export function assertResumeFingerprint(result, fingerprint) {
  const saved = result.saves?.at(-1);
  if (!saved || ![result.stage, 'resume-import'].includes(saved.label))
    throw Error('checkpoint last save boundary mismatch');
  if (result.comparisonVersion !== fingerprint.version || saved.comparisonVersion !== fingerprint.version)
    throw Error('checkpoint comparison version mismatch');
  if (saved.hash !== fingerprint.hash) throw Error(`checkpoint world hash mismatch:${result.stage}`);
  if (saved.continuationHash !== fingerprint.continuationHash)
    throw Error(`checkpoint continuation hash mismatch:${result.stage}`);
}
// The prior file stays authoritative until observations and validated world
// can be published together. An interrupted .tmp is never a resume source.
export function writeCheckpoint(file, result, world) {
  if (!/^regular-\d+$/.test(result.stage) && !result.stages.some(s => s.stage === result.stage))
    throw Error('checkpoint missing stage observation');
  writeFileSync(file + '.tmp', JSON.stringify({ ...result, world }));
  renameSync(file + '.tmp', file);
  return statSync(file).size;
}
