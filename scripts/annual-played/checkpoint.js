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

// Browser acceptance identity, separate from game state and its formal loader.
export function browserRunYears(value = 1) {
  const years = Number(value);
  if (![1, 3, 5].includes(years)) throw Error('browser acceptance supports 1, 3 or 5 years');
  return years;
}
export function browserBoundary(year, label, years = 1) {
  return years === 1 ? label : `${year}-${label}`;
}
export function assertBrowserCompletion(report, state, years = 1) {
  if (state.year !== 2026 + years || state.day !== 3) throw Error('incomplete consecutive play');
  for (let year = 2026; year < 2026 + years; year++) {
    for (const label of ['year-end', 'spring', 'next-year-first-game']) {
      if (!report.restores?.some(r => r.label === browserBoundary(year, label, years)
          && (years === 1 || (report.saveId && r.domain?.saveId === report.saveId))))
        throw Error(`missing restored boundary:${year}:${label}`);
    }
  }
}

// A stale saved-status message is not proof that the latest UI request saved.
// The formal loader has already validated the receipt and its game/rest proof.
export function assertSavedPostseasonStep(before, after) {
  const receipt = after.postseason?.lastReceipt, steps = receipt?.steps;
  if (after.year !== before.year || after.day !== 144 || after.revision !== before.revision + 1
      || receipt?.kind !== 'annual-postseason' || receipt.season !== before.year
      || receipt.baseRevision !== before.revision || receipt.revision !== after.revision
      || steps?.length !== 1 || !['game', 'rest'].includes(steps[0].kind)
      || receipt.completed !== Number(steps[0].kind === 'game')
      || after.postseason.played !== before.postseasonPlayed + receipt.completed)
    throw Error('postseason step did not publish one validated formal receipt');
}

// The public tab's accessible name includes its pending-count badge.
export function contractMenuButton(page) {
  return page.getByRole('navigation', { name: '経営メニュー' })
    .getByRole('button', { name: /^契約(?:\s*要対応\s*\d+)?$/ });
}
