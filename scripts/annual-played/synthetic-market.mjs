// Optional synthetic scale validation; excluded from normal CI.
// node scripts/annual-played/synthetic-market.mjs --out /tmp/synthetic-market.json
// Add --checkpoint-out /tmp/synthetic.pending.json, then use --resume on a new process.
// Set SYNTHETIC_SOURCE_HEAD to record the independently observed source SHA.
// No real-player source or played-seed world is read or modified.
import { createServer } from 'vite';
import { IDBFactory } from 'fake-indexeddb';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const output = resolve(arg('--out') ?? '/tmp/synthetic-market.json');
const check = (ok, message) => { if (!ok) throw Error(message); };
const result = { format: 1, synthetic: true, sourceHead: process.env.SYNTHETIC_SOURCE_HEAD ?? null,
  environment: { node: process.version, platform: process.platform, processes: 1, indexedDb: 'fake-indexeddb',
    coldLoad: 'fresh localStorage object in the same Node process', saveCompression: false },
  fixture: { teams: 12, humanTeamId: 0, controlledPerTeam: 65, activePerTeam: 28, initialContracts: 780,
    ownedAbility: 65, ownedAge: 27, ownedSalaryManYen: 1000, ownedGuaranteedYears: 3,
    initialMarketCandidates: 1, candidate: { id: 'synthetic-star', role: '先発', ability: 95, age: 27, salaryManYen: 2000 },
    annualAuthorizationManYen: 100000, requiredControlledCount: 65, policySeasons: [2026, 2034],
    policyVersion: 'explicit-synthetic-scale-policy', careerYears: [2022, 2023, 2024, 2025] },
  scope: 'Synthetic fixture only; no claim about real supply, real-game performance or performance thresholds.',
  limitations: ['JSON checkpoint import exercises a separate Node process, not browser/disk IndexedDB persistence.',
    'Old annual fixture entry; no played season, native opening/growth, spring joining or compensation.',
    'Fairness checks cover equal scores/terms and reversed ordering, not statistical win rates.'], metrics: [], saves: [] };
const started = performance.now();
let stage = 'startup';
const measure = (label, op) => {
  stage = label; const t = performance.now(), value = op();
  result.metrics.push({ label, ms: performance.now() - t, rssBytes: process.memoryUsage().rss });
  return value;
};
const good = r => { check(r.ok, r.error); return r.world; };
process.env.NODE_ENV = 'production';
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, cacheDir: '/tmp/synthetic-market-vite' });
try {
  const { createAnnualNewGameWorld, fromAnnualState, toAnnualState, reduceEconomyCommand } = await vite.ssrLoadModule('/src/engine/contractEconomy.js');
  const { cpuContractsRequest } = await vite.ssrLoadModule('/src/engine/annualCpuContracts.js');
  const { offerCpuMarket } = await vite.ssrLoadModule('/src/engine/annualCpuMarket.js');
  const { advanceOffseasonTurn, offseasonTurnRequest } = await vite.ssrLoadModule('/src/engine/economyDecisions.js');
  const { initializePlayerEligibility } = await vite.ssrLoadModule('/src/engine/playerEligibility.js');
  const { validateEconomySave } = await vite.ssrLoadModule('/src/engine/economyPersistence.js');
  const { gameStateReducer, G } = await vite.ssrLoadModule('/src/hooks/gameStateReducer.js');
  const { saveGame, loadGame } = await vite.ssrLoadModule('/src/engine/saveload.js');
  const { readCareerGeneration } = await vite.ssrLoadModule('/src/engine/saveGenerations.js');
  const { readRootBody } = await vite.ssrLoadModule('/src/engine/saveRootBodies.js');
  const { fingerprintWorld, assertSameWorld, canonicalHash, COMPARISON_VERSION } = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
  check(COMPARISON_VERSION === 2, 'expected world comparison v2');
  const careerHash = data => canonicalHash([...data].sort((a, b) => a.playerId.localeCompare(b.playerId)));

  // All identities, abilities, salaries and histories originate here.
  const careerRows = [];
  function player(id, role, ability = 65, teamId = null, salary = 1000) {
    const careerLog = result.fixture.careerYears.map(year => ({ year, teamId, teamName: `synthetic-${teamId ?? 'free'}`,
      stats: { G: 10, PA: 30, H: 8, HR: 1, IP: 10, ER: 4, W: 1 }, playoffStats: {} }));
    careerRows.push({ playerId: id, careerEntries: structuredClone(careerLog) });
    const isPitcher = ['先発', '中継ぎ', '抑え'].includes(role);
    return initializePlayerEligibility({ id, name: id, pos: role, ...(isPitcher ? { subtype: role } : {}), isPitcher,
      age: 27, potential: ability, salary, contractYearsLeft: 3, stats: {}, careerLog,
      pitching: Object.fromEntries(['velocity', 'control', 'breaking', 'stamina'].map(k => [k, ability])),
      batting: Object.fromEntries(['contact', 'power', 'eye', 'speed', 'defense', 'catching', 'arm'].map(k => [k, ability])) }, { year: 2026 });
  }
  const roles = [['先発', 15, 6], ['中継ぎ', 14, 6], ['抑え', 3, 1], ['捕手', 6, 2], ['遊撃手', 5, 2],
    ['二塁手', 5, 2], ['三塁手', 5, 2], ['一塁手', 4, 2], ['外野手', 8, 5]];
  const teams = Array.from({ length: 12 }, (_, id) => {
    const t = { id, name: `synthetic-club-${id}`, league: id < 6 ? 'C' : 'P', wins: 70, losses: 73, players: [], farm: [] };
    for (const [role, count, active] of roles) for (let i = 0; i < count; i++)
      t[i < active ? 'players' : 'farm'].push(player(`synthetic-${id}-${role}-${i}`, role, 65, id));
    check(t.players.length === 28 && t.farm.length === 37, 'fixture roster counts');
    return t;
  });
  const star = player('synthetic-star', '先発', 95, null, 2000);
  const humanHash = world => fingerprintWorld({ teams: [world.teams.find(t => t.id === 0)] }).hash;
  let w, checkpoint, offered, humanBefore, mailboxBefore;
  if (arg('--resume')) {
    stage = 'verify-resume-before-import';
    checkpoint = JSON.parse(readFileSync(arg('--resume'), 'utf8'));
    check(checkpoint.format === 1 && checkpoint.kind === 'synthetic-market-pending' && checkpoint.comparisonVersion === COMPARISON_VERSION
      && checkpoint.fixtureHash === canonicalHash(result.fixture) && checkpoint.sourceHead === result.sourceHead, 'checkpoint identity/policy mismatch');
    assertSameWorld(checkpoint.fingerprint, fingerprintWorld(checkpoint.world), 'checkpoint-before-import');
    check(checkpoint.careerHash === careerHash(checkpoint.careers) && checkpoint.careerHash === careerHash(careerRows), 'checkpoint career hash mismatch');
    w = checkpoint.world; validateEconomySave(w);
    check(w.contractEconomy.clock.offseasonTurn === 0 && humanHash(w) === checkpoint.humanBefore && canonicalHash(w.mailbox) === checkpoint.mailboxBefore, 'checkpoint pending/baseline mismatch');
    humanBefore = checkpoint.humanBefore; mailboxBefore = checkpoint.mailboxBefore;
    check(checkpoint.publication?.offerBatchRevisionDelta === 1 && checkpoint.publication.offerBatchGsAdopted === true, 'checkpoint publication evidence mismatch');
    result.publication = { ...checkpoint.publication, offerBatchEvidenceImported: true };
    result.resume = { imported: true, checkpointWorldVerifiedBeforeImport: true, checkpointCareerVerifiedBeforeImport: true,
      offersRecreated: false, recordedHash: checkpoint.fingerprint.hash, recordedCareerHash: checkpoint.careerHash };
  } else {
    const pairs = teams.flatMap(t => Array.from({ length: 9 }, (_, i) => ({ teamId: t.id, season: 2026 + i })));
    const policy = { authorizations: pairs.map(p => ({ ...p, approvedManYen: 100000, minimumRosterReserveManYen: 0 })),
      rosterRequirements: pairs.map(p => ({ ...p, requiredControlledCount: 65 })),
      budgetPolicies: pairs.map(p => ({ ...p, policyVersion: result.fixture.policyVersion, approvedManYen: 100000 })) };
    w = measure('create-synthetic-world', () => createAnnualNewGameWorld({ teams, faPool: [star], myId: 0,
      saveId: 'synthetic-market-scale', season: 2026, policy, randomRoot: { algorithmVersion: 1, seed: 'synthetic-market-scale-v1' } }));
    // Explicit old annual fixture entry, as in annualCpuMarket.test.js; this does
    // not claim to play a season or exercise the native opening/growth route.
    w.contractEconomy.clock = { season: 2026, phase: 'offseason', date: '2026-12-01', offseasonTurn: 0 };
    w.contractEconomy.engine.spending.budgetSeason = 2027;
    w.seasonHistory = { awards: [], records: {}, hallOfFame: [], championships: [], standingsHistory: [], transfers: [] };
    w = fromAnnualState(w, toAnnualState(w));
    humanBefore = humanHash(w); mailboxBefore = canonicalHash(w.mailbox);
    w = measure('prepare-cpu-contracts', () => good(reduceEconomyCommand(w, cpuContractsRequest(w))));
    const beforeOffers = w;
    w = measure('offer-cpu-market', () => { offered = offerCpuMarket(w); return good(offered); });
    check(w.contractEconomy.revision === beforeOffers.contractEconomy.revision + 1, 'CPU offer batch must publish one revision');
    const adopted = gameStateReducer(beforeOffers, { type: G.APPLY_ECONOMY_WORLD, world: w, expected: offseasonTurnRequest(beforeOffers) });
    check(adopted.contractEconomy === w.contractEconomy && adopted.contractEconomy.decisions.length === 11, 'GS refused eleven-CPU offer batch');
    result.publication = { offerBatchRevisionDelta: 1, offerBatchGsAdopted: true, offerBatchEvidenceImported: false };
  }
  const prepared = w.contractEconomy.engine.transactions.find(t => t.cpuContracts)?.cpuContracts.rows;
  check(prepared.length === 715 && prepared.every(r => r.outcome === 'continuing'), 'expected 715 continuing CPU contracts');
  check(w.faPool.length === 1 && w.contractEconomy.engine.spending.ledger.records.length === 780, 'unexpected synthetic supply/contracts');
  const pending = w.contractEconomy.decisions;
  check(pending.length === 11 && pending.every(d => d.kind === 'cpu-acquisition' && d.teamId !== 0 && d.status === 'pending' && d.willAccept), 'expected eleven natural pending CPU offers');
  check(w.contractEconomy.engine.spending.reservations.length === 11, 'expected eleven holds');
  check(pending.every(d => d.request.baseRevision === w.contractEconomy.revision - 1), 'CPU offers must share the published batch root');
  check(w.contractEconomy.engine.transactions.filter(t => JSON.parse(t.signature).type === 'offer-fa').length === 11, 'expected eleven official offer-fa transactions');
  const scoreSet = [...new Set(pending.map(d => d.score))], termsSet = [...new Set(pending.map(d => JSON.stringify(d.request.action, ['salary', 'years'])))];
  check(scoreSet.length === 1 && termsSet.length === 1 && new Set(pending.map(d => d.dueTurn)).size === 1, 'tied clubs received unequal scores/terms/reply timing');
  result.market = { candidateCount: 1, candidateClubEvaluations: checkpoint?.market.candidateClubEvaluations ?? offered.report.teams.reduce((n, t) => n + t.candidates.length, 0),
    plannedOffers: checkpoint?.market.plannedOffers ?? offered.report.teams.reduce((n, t) => n + t.plan.proposals.length, 0), officialOffers: 11,
    continuingContracts: prepared.length, score: scoreSet[0], salaryManYen: pending[0].request.action.salary,
    termYears: pending[0].request.action.years, dueTurn: pending[0].dueTurn };

  globalThis.indexedDB = new IDBFactory();
  const rows = new Map(); let rejectRootOnce = false;
  const freshStorage = () => { globalThis.localStorage = { getItem: k => rows.get(k) ?? null,
    setItem: (k, v) => { if (k === 'baseball_manager_v1' && rejectRootOnce) { rejectRootOnce = false; throw Error('synthetic root write failure'); } rows.set(k, String(v)); },
    removeItem: k => rows.delete(k) }; };
  freshStorage();
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_key, op) => Promise.resolve().then(op) } } });
  const expectedCareerHash = careerHash(careerRows);
  async function assertCareers(world) {
    const actual = (await readCareerGeneration(world)).players.map(([playerId, careerEntries]) => ({ playerId, careerEntries }));
    check(careerHash(actual) === expectedCareerHash, 'independent synthetic career hash mismatch');
    return actual.length;
  }
  async function persist(label, source, initialCareerLogs) {
    stage = `save:${label}`; const t = performance.now(), expected = fingerprintWorld(source);
    const saveStart = performance.now();
    const saved = await saveGame(source, { skipCompression: true, ...(initialCareerLogs ? { initialCareerLogs } : {}) });
    check(saved.ok, `save failed:${JSON.stringify(saved)}`);
    const saveMs = performance.now() - saveStart;
    freshStorage(); const loadStart = performance.now(), loaded = await loadGame(), loadMs = performance.now() - loadStart;
    check(loaded, 'cold load missing'); assertSameWorld(expected, fingerprintWorld(loaded), label); validateEconomySave(loaded);
    const careerPlayers = await assertCareers(loaded);
    const root = rows.get('baseball_manager_v1');
    result.saves.push({ label, saveMs, coldLoadMs: loadMs, totalMs: performance.now() - t, rssBytes: process.memoryUsage().rss,
      rootReferenceBytes: Buffer.byteLength(root), rootPayloadBytes: Buffer.byteLength(await readRootBody(root)),
      comparisonVersion: COMPARISON_VERSION, hash: expected.hash, continuationHash: expected.continuationHash,
      coldRoundTrip: true, careerHash: expectedCareerHash, careerPlayers, careerEntries: careerRows.length * 4, careerPreserved: true,
      warnings: saved.warnings });
    return loaded;
  }
  w = await persist(checkpoint ? 'resume-import-pending' : 'pending', w, checkpoint?.careers ?? careerRows);
  if (arg('--checkpoint-out')) {
    stage = 'write-pending-checkpoint';
    const file = resolve(arg('--checkpoint-out'));
    const careers = (await readCareerGeneration(w)).players.map(([playerId, careerEntries]) => ({ playerId, careerEntries }));
    check(careerHash(careers) === expectedCareerHash, 'checkpoint export career mismatch');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file + '.tmp', JSON.stringify({ format: 1, kind: 'synthetic-market-pending', sourceHead: result.sourceHead,
      comparisonVersion: COMPARISON_VERSION, fixtureHash: canonicalHash(result.fixture), world: w, fingerprint: fingerprintWorld(w),
      careers, careerHash: expectedCareerHash, humanBefore, mailboxBefore, market: result.market, publication: result.publication }));
    renameSync(file + '.tmp', file);
    result.checkpoint = { boundary: 'eleven-pending-offers-turn0', bytes: statSync(file).size, atomicRename: true };
  }
  const pendingFingerprint = fingerprintWorld(w), pendingRoot = rows.get('baseball_manager_v1');
  const turnMs = []; let savedAnswer = false;
  for (let turn = 1; turn <= 37; turn++) {
    stage = `turn-${turn}`; const before = w, request = offseasonTurnRequest(w), t = performance.now();
    w = good(advanceOffseasonTurn(w, request)); turnMs.push(performance.now() - t);
    check(w.contractEconomy.revision === before.contractEconomy.revision + 1, 'offseason turn must publish one revision');
    if (turn === 1) {
      const adopted = gameStateReducer(before, { type: G.APPLY_ECONOMY_WORLD, world: w, expected: request });
      check(adopted.contractEconomy === w.contractEconomy && adopted.contractEconomy.decisions.length === 11, 'GS refused eleven-CPU pending turn');
      result.publication.firstTurnElevenCpuGsAdopted = true;
    }
    const decisions = w.contractEconomy.decisions;
    check(decisions.filter(d => d.status === 'accepted').length <= 1, 'multiple acceptances');
    check(w.contractEconomy.engine.acquisitions.length <= 1, 'multiple acquisitions');
    if (!savedAnswer && decisions.some(d => d.status === 'accepted')) {
      result.market.answerTurn = turn;
      const reversed = structuredClone(before); reversed.teams.reverse(); reversed.contractEconomy.decisions.reverse();
      const reverseWorld = measure('reverse-order-answer', () => good(advanceOffseasonTurn(reversed, offseasonTurnRequest(reversed))));
      const winner = world => world.contractEconomy.decisions.find(d => d.status === 'accepted')?.teamId;
      check(winner(w) === winner(reverseWorld), 'winner changed after reversing team/decision order');
      result.fairness = { tiedClubScoresEqual: true, termsAndReplyTimingEqual: true, reversedTeamsAndDecisionsSameWinner: true, winnerTeamId: winner(w) };
      // One injected root publication failure, followed by one explicit retry.
      // Existing save retry/timeout behavior is unchanged.
      stage = 'save:injected-root-failure'; rejectRootOnce = true;
      const failedAt = performance.now(), failed = await saveGame(w, { skipCompression: true });
      check(!failed.ok && failed.reason === 'storage_write_failed' && failed.diagnostics.step === 'commit_root', 'wrong injected save failure');
      check(rows.get('baseball_manager_v1') === pendingRoot, 'failed save replaced committed root');
      freshStorage(); const old = await loadGame();
      check(old, 'previous committed save missing'); assertSameWorld(pendingFingerprint, fingerprintWorld(old), 'failed-save-preserved-pending'); await assertCareers(old);
      result.saveRetry = { injectedFailure: failed.reason, step: failed.diagnostics.step, failedSaveAndRecoveryMs: performance.now() - failedAt,
        previousPendingWorldPreserved: true, previousCareerPreserved: true, attemptsAfterFailure: 1 };
      w = await persist('answered-after-explicit-retry', w); result.saveRetry.retrySucceeded = true; savedAnswer = true;
    }
    const stale = advanceOffseasonTurn(w, request);
    check(!stale.ok && stale.world === w, 'stale turn accepted');
  }
  check(savedAnswer, 'natural answer not saved');
  validateEconomySave(w);
  const decisions = w.contractEconomy.decisions, spending = w.contractEconomy.engine.spending;
  check(decisions.length === 11 && decisions.filter(d => d.status === 'accepted').length === 1 && decisions.filter(d => d.status === 'lost').length === 10, 'expected one accepted/ten lost');
  check(spending.reservations.length === 0 && spending.resolvedReservations.filter(h => h.resolution === 'lost').length === 10, 'holds were not released');
  check(spending.ledger.records.length === 781 && w.contractEconomy.engine.acquisitions.length === 1 && w.faPool.length === 0, 'final contracts/acquisitions/supply');
  check(w.contractEconomy.engine.transactions.filter(t => JSON.parse(t.signature).type === 'accept-fa').length === 1, 'expected one official accept-fa');
  check(humanHash(w) === humanBefore && canonicalHash(w.mailbox) === mailboxBefore, 'human club/mailbox changed');
  check(!advanceOffseasonTurn(w, offseasonTurnRequest(w)).ok, 'turn38 accepted');
  result.market = { ...result.market, finalTurn: 37, accepted: 1, lost: 10, pending: 0, reservations: 0,
    acquisitions: 1, finalLedgerContracts: 781, humanUntouched: true, staleTurnsRejected: 37, turn38Rejected: true };
  result.publication.offseasonTurnsWithSingleRevision = 37;
  result.metrics.push({ label: '37-offseason-turns', count: 37, totalMs: turnMs.reduce((a, b) => a + b, 0),
    minMs: Math.min(...turnMs), maxMs: Math.max(...turnMs), rssBytes: process.memoryUsage().rss });
  await assertCareers(w);
  result.finalHashes = { continuationHash: fingerprintWorld(w).continuationHash, contracts: canonicalHash(spending.ledger),
    budgets: canonicalHash({ projected: w.teams.map(t => [t.id, t.budget]), authorizations: spending.authorizations,
      policies: w.contractEconomy.budgetPolicies, reservations: spending.reservations, resolvedReservations: spending.resolvedReservations }),
    decisions: canonicalHash(decisions), faPool: canonicalHash(w.faPool), acquisitions: canonicalHash(w.contractEconomy.engine.acquisitions),
    careerHash: expectedCareerHash };
  result.ok = true;
} catch (error) {
  result.ok = false; result.failure = { stage, message: error.message }; process.exitCode = 1;
} finally {
  result.elapsedMs = performance.now() - started; result.peakRssBytes = process.resourceUsage().maxRSS * 1024;
  result.reportedAt = new Date().toISOString();
  mkdirSync(dirname(output), { recursive: true }); writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ ok: result.ok, output, stage, elapsedMs: Math.round(result.elapsedMs), market: result.market, failure: result.failure }));
  await vite.close();
}
