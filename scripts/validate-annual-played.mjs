// Optional heavy validation. node scripts/validate-annual-played.mjs --out /tmp/annual --seed 20261129
// Resume: add --resume /tmp/annual/20261129.checkpoint.json (same code/chunk policy).
import { createServer } from 'vite';
import { IDBFactory } from 'fake-indexeddb';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { writeCheckpoint, assertResumeFingerprint } from './annual-played/checkpoint.js';
import { performance } from 'node:perf_hooks';
const arg = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
const seed = Number(arg('--seed') ?? 20261129), out = resolve(arg('--out') ?? '/tmp/annual-played');
if (!Number.isSafeInteger(seed)) throw Error('invalid --seed');
mkdirSync(out, { recursive: true });
process.env.NODE_ENV = 'production'; // avoid dev-only per-save/per-player performance logs
const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, cacheDir: '/tmp/annual-played-vite' });
const stable = value => JSON.stringify(value, (_k, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const hash = value => createHash('sha256').update(stable(value)).digest('hex');
const check = (ok, message) => { if (!ok) throw Error(message); };
let trace = { label: 'startup' };
try {
  const path = await vite.ssrLoadModule('/scripts/annual-played/path.js');
  const report = await vite.ssrLoadModule('/scripts/annual-played/report.js');
  const { saveGame, loadGame } = await vite.ssrLoadModule('/src/engine/saveload.js');
  const { prepareCareerData } = await vite.ssrLoadModule('/src/engine/careerGenerations.js');
  const { retirementCareerEntries } = await vite.ssrLoadModule('/src/engine/annualRetirements.js');
  const { openBaseballManagerDb } = await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
  const { readRootBody } = await vite.ssrLoadModule('/src/engine/saveRootBodies.js');
  const { readCareerGeneration } = await vite.ssrLoadModule('/src/engine/saveGenerations.js');
  const { fingerprintWorld, assertSameWorld, COMPARISON_VERSION } = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
  const { toAnnualState } = await vite.ssrLoadModule('/src/engine/contractEconomy.js');
  globalThis.indexedDB = new IDBFactory();
  const rows = new Map();
  const freshStorage = () => { globalThis.localStorage = { getItem: k => rows.get(k) ?? null,
    setItem: (k, v) => rows.set(k, String(v)), removeItem: k => rows.delete(k) }; };
  freshStorage();
  Object.defineProperty(globalThis, 'navigator', { configurable: true,
    value: { locks: { request: (_key, op) => Promise.resolve().then(op) } } });
  const start = performance.now();
  const result = arg('--resume') ? JSON.parse(readFileSync(arg('--resume'), 'utf8')) : {
    format: 1, comparisonVersion: COMPARISON_VERSION, seed, humanPolicy: path.HUMAN_POLICY, chunkSize: 11, stages: [], saves: [], metrics: [] };
  check(result.format === 1 && result.seed === seed && result.chunkSize === 11, 'checkpoint policy mismatch');
  check(result.comparisonVersion === COMPARISON_VERSION, 'checkpoint comparison version mismatch');
  check(!result.marketSaveTurns || stable(result.marketSaveTurns) === stable(path.MARKET_SAVE_TURNS), 'checkpoint market save policy mismatch');
  result.marketSaveTurns = [...path.MARKET_SAVE_TURNS];
  const priorElapsedMs = result.checkpointElapsedMs ?? 0;
  result.elapsedScope = arg('--resume') && (!result.checkpointElapsedMs || result.elapsedScope === 'resume-suffix-only')
    ? 'resume-suffix-only' : 'complete-run';
  result.marketTurnChecks ??= result.stages.filter(s => path.marketStageTurn(s.stage) !== null).map(s => {
    const saved = result.saves.find(row => row.label === s.stage);
    return { stage: s.stage, turn: path.marketStageTurn(s.stage),
      staleRequestRejected: saved?.staleRequestRejected === true, replayUnchanged: saved?.replayUnchanged === true,
      continuationHash: saved?.continuationHash };
  });
  let w = result.world ?? path.initialWorld(seed); delete result.world;
  if (result.careers) check(result.careerHash === careersImportHash(result.careers), 'checkpoint career hash mismatch');
  let importCareers = result.careers; delete result.careers;
  let stage = result.stage ?? 'initial', savedWorld = null;
  function careersImportHash(careers) { return hash([...careers].sort((a,b) => a.playerId.localeCompare(b.playerId))); }
  const careersHash = careersImportHash;
  async function persist(label) {
    trace = { label: `save:${label}`, year: w.year, gameDay: w.gameDay };
    const t = performance.now(), expected = fingerprintWorld(w);
    const fingerprintStartedMs = performance.now() - t;
    const careerOptions = { ...(importCareers || result.careers ? { initialCareerLogs: importCareers ?? result.careers } : {}),
      careerEntries: retirementCareerEntries(w, savedWorld) };
    const expectedCareers = (await prepareCareerData(w, null, careerOptions)).players.map(([playerId, careerEntries]) => ({ playerId, careerEntries }));
    const expectedCareerHash = careersHash(expectedCareers);
    const saved = await saveGame(w, { skipCompression: true, ...(importCareers ? { initialCareerLogs: importCareers } : {}) });
    check(saved.ok, `save:${label}:${JSON.stringify(saved)}`);
    freshStorage(); // invalidate save module's weak per-storage cache
    const loaded = await loadGame();
    check(loaded, `cold-load missing:${label}`);
    const compareStart = performance.now(), actual = fingerprintWorld(loaded);
    assertSameWorld(expected, actual, label);
    const comparisonMs = fingerprintStartedMs + performance.now() - compareStart;
    toAnnualState(loaded); w = loaded; importCareers = undefined;
    result.saves.push({ label, hash: expected.hash, continuationHash: expected.continuationHash, comparisonVersion: COMPARISON_VERSION,
      componentCount: Object.keys(expected.components).length, comparisonMs, coldRoundTrip: true,
      rootReferenceBytes: Buffer.byteLength(rows.get('baseball_manager_v1') ?? ''),
      rootPayloadBytes: Buffer.byteLength(await readRootBody(rows.get('baseball_manager_v1'))), ms: performance.now() - t });
    result.stage = stage;
    const careers = (await readCareerGeneration(w)).players.map(([playerId, careerEntries]) => ({ playerId, careerEntries }));
    const actualCareerHash = careersHash(careers);
    check(actualCareerHash === expectedCareerHash, `career mismatch:${label}`);
    result.careerHash = actualCareerHash;
    result.saves.at(-1).careerHash = actualCareerHash;
    result.saves.at(-1).careerPreserved = true;
    savedWorld = w;
    result.careers = careers;
  }
  function checkpoint() {
    check(savedWorld === w && result.stage === stage, 'checkpoint world has not passed a cold save');
    result.checkpointElapsedMs = priorElapsedMs + performance.now() - start;
    result.checkpointBytes = writeCheckpoint(resolve(out, `${seed}.checkpoint.json`), result, w);
  }
  const measure = (label, operation) => {
    trace = { label, year: w.year, gameDay: w.gameDay };
    const t = performance.now(), next = operation();
    result.metrics.push({ label, ms: performance.now() - t, rssBytes: process.memoryUsage().rss,
      heapUsedBytes: process.memoryUsage().heapUsed });
    console.log(JSON.stringify({ seed, label, ms: Math.round(performance.now() - t), day: next.gameDay }));
    return next;
  };
  if (arg('--resume')) {
    // The imported world must match the recorded boundary before saveGame can
    // overwrite its evidence with a fresh, internally consistent fingerprint.
    assertResumeFingerprint(result, fingerprintWorld(w));
    check(Array.isArray(importCareers) && typeof result.careerHash === 'string', 'checkpoint career evidence missing');
    await persist('resume-import');
  }
  else { result.stages.push(report.capture(stage, w)); await persist(stage); checkpoint(); }
  while (arg('--stop-after') !== stage && w.gameDay <= 143) {
    const day = w.gameDay;
    w = measure(`regular-${day}`, () => path.playChunk(w, seed, result.chunkSize));
    stage = w.gameDay === 144 ? 'closed-season' : `regular-${w.gameDay}`;
    await persist(stage);
    if (stage === 'closed-season') result.stages.push(report.capture(stage, w));
    checkpoint();
    if (arg('--stop-after') === stage) break;
  }
  if (w.gameDay === 144 && !result.stages.some(s => s.stage === 'closed-season')) { result.stages.push(report.capture('closed-season', w)); checkpoint(); }
  if (w.gameDay === 144 && arg('--stop-after') !== stage) {
    for (const nextStage of path.OFFSEASON_STAGES) {
      if (result.stages.some(s => s.stage === nextStage)) continue;
      const { reduce, command } = path.nextOffseason(w, nextStage);
      let marketReport;
      w = measure(nextStage, () => { const r = reduce(w, command); check(r.ok, `${nextStage}:${r.error}`); marketReport = r.marketReport; return r.world; });
      stage = nextStage;
      const persisted = path.shouldPersistStage(stage, arg('--stop-after'));
      if (persisted) await persist(stage);
      const replayBase = fingerprintWorld(w);
      const replay = reduce(w, command);
      if (path.marketStageTurn(stage) !== null) {
        check(!replay.ok && replay.world === w, `stale-turn:${stage}`);
        result.marketTurnChecks.push({ stage, turn: path.marketStageTurn(stage), staleRequestRejected: true,
          replayUnchanged: true, continuationHash: replayBase.continuationHash });
        if (persisted) result.saves.at(-1).staleRequestRejected = true;
      } else check(replay.ok && replay.replayed, `replay:${stage}:${replay.error}`);
      assertSameWorld(replayBase, fingerprintWorld(replay.world), `replay:${stage}`);
      if (persisted) result.saves.at(-1).replayUnchanged = true;
      const captureStarted = performance.now();
      result.stages.push(report.capture(stage, w, { marketReport }));
      result.metrics.push({ label: `capture:${stage}`, ms: performance.now() - captureStarted,
        rssBytes: process.memoryUsage().rss, heapUsedBytes: process.memoryUsage().heapUsed });
      // Persist command receipt and stage observations together for CLI resumption.
      if (persisted) checkpoint();
      if (arg('--stop-after') === stage) break;
    }
  }
  if (stage === 'cpu-contracts-and-market' || path.marketStageTurn(stage) !== null) result.final = report.finalReport(w);
  const db = await openBaseballManagerDb();
  result.indexedDbSerializedBytes = await new Promise((resolve, reject) => {
    const names = [...db.objectStoreNames], tx = db.transaction(names, 'readonly'); let bytes = 0;
    for (const name of names) { const r = tx.objectStore(name).getAll(); r.onsuccess = () => { bytes += Buffer.byteLength(JSON.stringify(r.result)); }; }
    tx.oncomplete = () => { db.close(); resolve(bytes); }; tx.onerror = () => reject(tx.error);
  });
  delete result.careers;
  result.stage = stage; result.elapsedMs = priorElapsedMs + performance.now() - start;
  result.peakRssBytes = process.resourceUsage().maxRSS * 1024;
  result.reportedAt = new Date().toISOString();
  writeFileSync(resolve(out, `${seed}.json`), JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ seed, reached: stage, elapsedMs: Math.round(result.elapsedMs), games: result.final?.games.regular,
    farmUnplayed: result.final?.games.farmUnplayed.length, market: result.stages.at(-1).market.length }));
} catch (error) {
  writeFileSync(resolve(out, `${seed}.error.json`), JSON.stringify({ seed, ...trace, checkpoint: resolve(out, `${seed}.checkpoint.json`), error: error.message, stack: error.stack }, null, 2));
  throw error;
} finally { await vite.close(); }
