import { it, expect } from 'vitest';
import { fingerprintWorld, assertSameWorld } from './worldComparison';
function world() {
  const player = id => ({ id, stats: { PA: 1 }, careerLog: [] });
  return { saveId: 'probe', myId: 0, year: 2026, gameDay: 12, saveRevision: 1,
    teams: [{ id: 0, popularity: 50, budget: 100, wins: 6, losses: 5, draws: 0,
      players: [player('active')], farm: [player('reserve')], coaches: [{ type: 'batting', bonus: 2 }],
      rotation: ['active'], clubFinance: { operatingSurplus: 10 } }],
    contractEconomy: { clock: { date: '2026-04-10' }, engine: { spending: { authorizations: [{ approvedManYen: 100 }], ledger: { records: [{ salary: 10 }] } } } },
    schedule: [null, { date: { month: 3, day: 27 } }], allStarTriggerDay: 93, allStarDone: false, allStarResult: null,
    seasonHistory: { championships: [{ year: 2025, championId: 0 }], awards: [], records: {} },
    gameResultsMap: { 1: { score: { my: 2, opp: 1 }, oppTeam: { id: 1, name: 'Away', players: [player('opp')], farm: [] } } },
    allTeamResultsMap: { 0: { 1: { won: true } } }, allTeamBoxScoresMap: { 0: { 1: { player: 'active', H: 1 } } },
    news: [{ id: 'n', timestamp: 1000, type: 'game', dateLabel: '2026年 11日目', headline: 'News' }], mailbox: [{ id: 'm', read: false, resolved: false, decisionId: 'd' }],
    faPool: [], faYears: {}, farmCompetition: { nextRound: 12 }, offseasonPlan: null };
}
const edits = [
  ['popularity', w => w.teams[0].popularity++, 'teams[0].popularity'],
  ['championship', w => w.seasonHistory.championships[0].championId++, 'seasonHistory'],
  ['awards', w => w.seasonHistory.awards.push({ year: 2026, winnerId: 'active' }), 'seasonHistory'],
  // Same concatenation/order; the original signature misses this boundary.
  ['active/farm boundary', w => w.teams[0].players.push(w.teams[0].farm.shift()), 'teams[0].players'],
  ['schedule', w => w.schedule[1].date.day++, 'schedule'],
  ['all-star done', w => w.allStarDone = true, 'allStarDone'],
  ['all-star result', w => w.allStarResult = { game1: { score: { ce: 1, pa: 0 } } }, 'allStarResult'],
  ['contract', w => w.contractEconomy.engine.spending.ledger.records[0].salary++, 'contractEconomy'],
  ['budget', w => w.contractEconomy.engine.spending.authorizations[0].approvedManYen++, 'contractEconomy'],
  ['detailed box score', w => w.allTeamBoxScoresMap[0][1].H++, 'allTeamBoxScoresMap'],
  ['coaches', w => w.teams[0].coaches[0].bonus++, 'teams[0].coaches'],
  ['rotation', w => w.teams[0].rotation = [], 'teams[0].rotation'],
  ['pending decision', w => w.mailbox[0].resolved = true, 'mailbox'],
  ['news', w => w.news[0].headline = 'Changed', 'news'],
];
it.each(edits)('detects %s changes', (_name, edit, path) => {
  const original = world(), changed = structuredClone(original); edit(changed);
  const a = fingerprintWorld(original), b = fingerprintWorld(changed);
  expect(b.hash).not.toBe(a.hash);
  expect(() => assertSameWorld(a, b, 'regular-12')).toThrow('cold-load mismatch:regular-12:');
  expect(() => assertSameWorld(a, b, 'regular-12')).toThrow(path);
});
it('accepts the existing opponent snapshot compaction', () => {
  const original = world(), compact = structuredClone(original);
  delete compact.gameResultsMap[1].oppTeam.farm;
  delete compact.gameResultsMap[1].oppTeam.players[0].stats;
  delete compact.gameResultsMap[1].oppTeam.players[0].careerLog;
  expect(fingerprintWorld(compact).hash).toBe(fingerprintWorld(original).hash);
});

it('accepts intentional save metadata, player log bounds, recent career and summary normalization without mutating input', async () => {
  const { getRecentCareerLog, buildCareerLogSummary, normalizeCareerLogSummary } = await import('../../src/engine/careerStats');
  const before = world(), p = before.teams[0].players[0];
  p.careerLog = [2022,2023,2024,2025].map(year => ({ year, stats: { PA: 10 } }));
  p.stats.sprayPoints = Array.from({ length: 45 }, (_, n) => n);
  p.stats.battedBallEvents = Array.from({ length: 85 }, (_, n) => n);
  delete before.saveRevision;
  const after = structuredClone(before), q = after.teams[0].players[0];
  q.recentCareerLog = getRecentCareerLog(p.careerLog,3);
  q.careerLogSummary = normalizeCareerLogSummary(buildCareerLogSummary(q.recentCareerLog));
  q.trimmedCareerLogSummary = q.careerLogSummary; q.careerLog = [];
  q.stats.sprayPoints = q.stats.sprayPoints.slice(-40); q.stats.battedBallEvents = q.stats.battedBallEvents.slice(-80);
  after.saveRevision = 0;
  after.saveManifest = { generation: 'new' }; after.saveDataVersion = 6; after.matchHistoryStored = true;
  const pristine = structuredClone(before);
  expect(fingerprintWorld(after).hash).toBe(fingerprintWorld(before).hash);
  expect(before).toEqual(pristine);
});
it('keeps timestamp changes strict for cold save, ignoring only known batch-news display time between independent executions', () => {
  const original = world(), changed = structuredClone(original); changed.news[0].timestamp++;
  const a = fingerprintWorld(original), b = fingerprintWorld(changed);
  expect(a.hash).not.toBe(b.hash); expect(a.continuationHash).toBe(b.continuationHash);
  changed.news[0].headline = 'changed';
  expect(a.continuationHash).not.toBe(fingerprintWorld(changed).continuationHash);
});
it.each(['mailbox','trade news','clock','saveRevision','unknown persistent field'])('retains %s in independent execution comparisons', kind => {
  const original = world(), changed = structuredClone(original);
  if (kind === 'mailbox') { original.mailbox[0].timestamp = 1; changed.mailbox[0].timestamp = 2; }
  if (kind === 'trade news') { original.news[0].type = changed.news[0].type = 'trade'; changed.news[0].timestamp++; }
  if (kind === 'clock') changed.contractEconomy.clock.date = '2026-04-11';
  if (kind === 'saveRevision') changed.saveRevision++;
  if (kind === 'unknown persistent field') changed.futureProgress = { pending: true };
  expect(fingerprintWorld(original).continuationHash).not.toBe(fingerprintWorld(changed).continuationHash);
});
it.each(['history','market'])('does not apply active-player compaction to %s snapshots', bucket => {
  const original = world();
  const people = [{ id: 'past', careerLog: [{ year: 2020, stats: { PA: 100 } }], stats: { sprayPoints: Array(45).fill(1) } }];
  if (bucket === 'history') original.teams[0].history = people; else original.faPool = people;
  const changed = structuredClone(original), target = bucket === 'history' ? changed.teams[0].history : changed.faPool;
  target[0].careerLog = [];
  expect(fingerprintWorld(changed).hash).not.toBe(fingerprintWorld(original).hash);
});
it('detects retained player stats, injury, FA eligibility and summary changes', () => {
  const original = world(), p = original.teams[0].players[0];
  p.injuryDaysLeft = 0; p.eligibility = { fa: { days: 100 } }; p.careerLogSummary = { totalHits: 20 };
  const base = fingerprintWorld(original).hash;
  for (const mutate of [p => p.stats.PA++, p => p.injuryDaysLeft++, p => p.eligibility.fa.days++, p => p.careerLogSummary.totalHits++]) {
    const next = structuredClone(original); mutate(next.teams[0].players[0]);
    expect(fingerprintWorld(next).hash).not.toBe(base);
  }
});
it('compacts archived opponent snapshots while preserving archived detailed scores', () => {
  const original = world(); original.scheduleArchive = [{ year: 2025, gameResultsMap: structuredClone(original.gameResultsMap), myTeamResultsMap: { 1: { H: 3 } } }];
  const compact = structuredClone(original), opp = compact.scheduleArchive[0].gameResultsMap[1].oppTeam;
  delete opp.farm; delete opp.players[0].stats; delete opp.players[0].careerLog;
  expect(fingerprintWorld(compact).hash).toBe(fingerprintWorld(original).hash);
  compact.scheduleArchive[0].myTeamResultsMap[1].H++;
  expect(fingerprintWorld(compact).hash).not.toBe(fingerprintWorld(original).hash);
});
