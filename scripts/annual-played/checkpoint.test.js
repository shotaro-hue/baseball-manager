import { it, expect } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeCheckpoint, assertResumeFingerprint } from './checkpoint';
import { assertSavedPostseasonStep } from './checkpoint';
import { fingerprintWorld } from './worldComparison';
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

it('checks both recorded digests before accepting an imported checkpoint world', () => {
  const world = { year: 2026, teams: [], news: [{ type: 'game', dateLabel: '2026年 1日目', timestamp: 1 }] };
  const fingerprint = fingerprintWorld(world);
  const result = { comparisonVersion: fingerprint.version, stage: 'market-turn-12',
    saves: [{ label: 'market-turn-12', hash: fingerprint.hash, continuationHash: fingerprint.continuationHash,
      comparisonVersion: fingerprint.version }] };
  expect(() => assertResumeFingerprint(result, fingerprint)).not.toThrow();
  const changed = structuredClone(world); changed.news[0].timestamp++;
  expect(fingerprintWorld(changed).continuationHash).toBe(fingerprint.continuationHash);
  expect(() => assertResumeFingerprint(result, fingerprintWorld(changed))).toThrow(/checkpoint world hash/);
  expect(() => assertResumeFingerprint({ ...result, saves: [{ ...result.saves[0], continuationHash: 'corrupt' }] }, fingerprint))
    .toThrow(/checkpoint continuation hash/);
});

it.each([
  ['missing save', r => { r.saves = []; }],
  ['wrong boundary', r => { r.saves[0].label = 'market-turn-11'; }],
  ['old comparison', r => { r.saves[0].comparisonVersion = 1; }],
])('refuses a checkpoint with %s evidence', (_name, edit) => {
  const fingerprint = fingerprintWorld({ year: 2026, teams: [] });
  const result = { comparisonVersion: fingerprint.version, stage: 'market-turn-12',
    saves: [{ label: 'market-turn-12', ...fingerprint, comparisonVersion: fingerprint.version }] };
  edit(result);
  expect(() => assertResumeFingerprint(result, fingerprint)).toThrow(/checkpoint/);
});

import { browserRunYears, browserBoundary, assertBrowserCompletion } from './checkpoint';
it('keeps single-year boundary names and separates repeated multiyear boundaries', () => {
  expect(browserRunYears()).toBe(1);
  expect(browserRunYears('3')).toBe(3);
  expect(browserRunYears('5')).toBe(5);
  expect(() => browserRunYears('10')).toThrow();
  expect(browserBoundary(2026, 'spring')).toBe('spring');
  expect(browserBoundary(2026, 'spring', 3)).not.toBe(browserBoundary(2027, 'spring', 3));
});
it('requires every cold boundary and the final continuation, not three independent annual completions', () => {
  const report = { saveId:'same-save', restores: [2026, 2027, 2028].flatMap(y => ['year-end', 'spring', 'next-year-first-game'].map(l => ({label: browserBoundary(y,l,3),domain:{saveId:'same-save'}}))) };
  expect(() => assertBrowserCompletion(report, {year:2029,day:3},3)).not.toThrow();
  expect(() => assertBrowserCompletion(report, {year:2027,day:3},3)).toThrow(/incomplete/);
  expect(() => assertBrowserCompletion(report, {year:2029,day:2},3)).toThrow(/incomplete/);
  report.restores[4].domain.saveId='replacement-world';
  expect(() => assertBrowserCompletion(report, {year:2029,day:3},3)).toThrow(/2027:spring/);
  report.restores.splice(4,1);
  expect(() => assertBrowserCompletion(report, {year:2029,day:3},3)).toThrow(/2027:spring/);
});

it('requires all fifteen same-save boundaries and 2031 second game for five years', () => {
  const report = { saveId: 'five-year-save', restores: Array.from({length: 5}, (_, i) => 2026 + i)
    .flatMap(y => ['year-end', 'spring', 'next-year-first-game'].map(l => ({label: browserBoundary(y, l, 5), domain: {saveId: 'five-year-save'}}))) };
  expect(() => assertBrowserCompletion(report, {year: 2031, day: 3}, 5)).not.toThrow();
  expect(() => assertBrowserCompletion(report, {year: 2031, day: 2}, 5)).toThrow(/incomplete/);
  expect(() => assertBrowserCompletion(report, {year: 2029, day: 3}, 5)).toThrow(/incomplete/);
  report.restores[13].domain.saveId = 'replacement';
  expect(() => assertBrowserCompletion(report, {year: 2031, day: 3}, 5)).toThrow(/2030:spring/);
  report.restores.splice(13, 1);
  expect(() => assertBrowserCompletion(report, {year: 2031, day: 3}, 5)).toThrow(/2030:spring/);
});

const psStep = (kind = 'game') => ({year: 2028, day: 144, revision: 474,
  postseason: {played: kind === 'game' ? 2 : 1, lastReceipt: {kind: 'annual-postseason', season: 2028,
    baseRevision: 473, revision: 474, completed: Number(kind === 'game'), steps: [{kind}]}}});
const psBefore = {year: 2028, revision: 473, postseasonPlayed: 1};
it.each(['game', 'rest'])('accepts one formally published PS %s step', kind => {
  expect(() => assertSavedPostseasonStep(psBefore, psStep(kind))).not.toThrow();
});
it.each([
  ['old saved status but no new save', s => { s.revision = 473; s.postseason.lastReceipt.revision = 473; s.postseason.lastReceipt.baseRevision = 472; }],
  ['wrong base', s => { s.postseason.lastReceipt.baseRevision = 472; }],
  ['multiple steps', s => { s.postseason.lastReceipt.steps.push({kind: 'game'}); }],
  ['unrecorded game', s => { s.postseason.played = 1; }],
])('stops before another UI operation on %s', (_name, change) => {
  const saved = psStep();change(saved);
  expect(() => assertSavedPostseasonStep(psBefore, saved)).toThrow(/postseason step/);
});
