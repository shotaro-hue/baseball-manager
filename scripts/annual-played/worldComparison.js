// Validation-only views of the existing save contract. Never mutates the world.
import { createHash } from 'node:crypto';
import { MATCH_HISTORY_FIELDS, matchHistoryForSave } from '../../src/engine/matchHistory';
import { getRecentCareerLog, buildCareerLogSummary, normalizeCareerLogSummary } from '../../src/engine/careerStats';
import { MAX_SPRAY_POINTS, MAX_BATTED_BALL_EVENTS } from '../../src/constants';
export const COMPARISON_VERSION = 2;
export const canonicalHash = value => createHash('sha256').update(JSON.stringify(value, (_k, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v)).digest('hex');
// Transport/generation identifiers change on every publication. No domain field
// is excluded merely because it was not present in the original CLI fixture.
const transport = new Set(['saveManifest', 'saveDataVersion', 'matchHistoryStored', 'rootBodyKey']);
function savedPlayer(p) {
  const { careerLog, ...rest } = p;
  const recent = getRecentCareerLog(Array.isArray(p.recentCareerLog) ? p.recentCareerLog : careerLog ?? [], 3);
  const summary = normalizeCareerLogSummary(p.careerLogSummary ?? buildCareerLogSummary(recent));
  return { ...rest, recentCareerLog: recent, careerLogSummary: summary, trimmedCareerLogSummary: summary,
    stats: { ...p.stats, sprayPoints: Array.isArray(p.stats?.sprayPoints) ? p.stats.sprayPoints.slice(-MAX_SPRAY_POINTS) : [],
      battedBallEvents: Array.isArray(p.stats?.battedBallEvents) ? p.stats.battedBallEvents.slice(-MAX_BATTED_BALL_EVENTS) : [] } };
}
// Only the existing batch's game/interview/All-Star *news* display time is
// wall-clock dependent on this annual CLI path. Keep mailbox timestamps,
// transfer dates and all effective/delivery dates: those can be game dates.
const presentationTimes = (rows, year) => rows?.map(row =>
  ['game', 'interview', 'allstar'].includes(row.type)
    && new RegExp(`^${year}(年 \\d+日目| Day \\d+)$`).test(row.dateLabel)
    && Object.hasOwn(row, 'timestamp') && typeof row.timestamp === 'number'
    ? { ...row, timestamp: '<wall-clock>' } : row);
export function fingerprintWorld(w) {
  const components = Object.create(null);
  const add = (key, value) => { components[key] = canonicalHash(value); };
  for (const key of Object.keys(w)) {
    if (transport.has(key) || MATCH_HISTORY_FIELDS.includes(key) || key === 'teams' || key === 'saveRevision') continue;
    if (w[key] !== undefined) add(`world.${key}`, w[key]); // JSON omits undefined object fields.
  }
  add('world.saveRevision', Number.isFinite(Number(w.saveRevision)) ? Number(w.saveRevision) : 0);
  add('world.teams', w.teams.map(t => t.id));
  for (const t of w.teams) for (const key of Object.keys(t)) {
    if (t[key] === undefined) continue;
    const value = ['players', 'farm'].includes(key) ? t[key].map(savedPlayer) : t[key];
    add(`teams[${JSON.stringify(t.id)}].${key}`, value);
  }
  for (const [key, value] of Object.entries(matchHistoryForSave(w))) add(`world.${key}`, value);
  // One pass over each component per world, and tiny digest maps thereafter.
  // Reuse all strict digests for the independent-run comparison except timestamps.
  const continuation = { ...components };
  if (w.news !== undefined) continuation['world.news'] = canonicalHash(presentationTimes(w.news, w.year));
  return { version: COMPARISON_VERSION, hash: canonicalHash(components),
    continuationHash: canonicalHash(continuation), components };
}
export function assertSameWorld(expected, actual, boundary) {
  if (expected.version !== actual.version) throw Error(`comparison version mismatch:${boundary}`);
  if (expected.hash === actual.hash) return;
  const changed = [...new Set([...Object.keys(expected.components), ...Object.keys(actual.components)])]
    .filter(key => expected.components[key] !== actual.components[key]).sort();
  throw Error(`cold-load mismatch:${boundary}: ${changed.join(', ')}`);
}
