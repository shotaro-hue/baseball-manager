// APPROVAL-STAGE EXPERIMENT ONLY: product source and save format stay unchanged.
// node --expose-gc docs/validation/long-term-data-boundaries/owned-path.mjs INPUT OUT flat|owned worker|commit PAST PAIR [--counts] [--safety]
import { createServer } from 'vite';
import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import os from 'node:os';

const [input, output, mode, op, pastText, pairText] = process.argv.slice(2);
const past = Number(pastText), counts = process.argv.includes('--counts'), safety = process.argv.includes('--safety');
assert(['flat', 'owned'].includes(mode) && ['worker', 'commit'].includes(op) && [0, 1, 5].includes(past));
assert(globalThis.gc);
const realClone = structuredClone, realNow = Date.now;
const sha = s => createHash('sha256').update(s).digest('hex');
const jsonBytes = v => Buffer.byteLength(JSON.stringify(v));
const metrics = { clones: [], cas: [], ownerReads: 0, ownerReadBytes: 0, rowGets: {}, rowValidations: {}, overlay: [] };
const originalGet = IDBObjectStore.prototype.get;
IDBObjectStore.prototype.get = function (key) {
  if (observing && counts) {
    const scope = ['matchHistory', 'careerLogs', 'seasonHistory', 'news', 'mailbox'].find(s => String(key).includes(s)) ?? this.name;
    metrics.rowGets[scope] = (metrics.rowGets[scope] ?? 0) + 1;
  }
  return originalGet.call(this, key);
};
let observing = false, owner = null;
globalThis.structuredClone = (v, ...args) => {
  if (observing && counts) metrics.clones.push(jsonBytes(v));
  return realClone(v, ...args);
};
globalThis.__ownedProbe = {
  check: w => owner?.check(w), expand: w => owner ? owner.expand(w) : w,
  readback: w => owner ? owner.readback(w) : w,
  published: raw => owner?.published(raw),
  row: scope => { if (observing && counts) metrics.rowValidations[scope] = (metrics.rowValidations[scope] ?? 0) + 1; },
  cas: (w, run) => { const result = run(); if (observing && counts) metrics.cas.push(Buffer.byteLength(result)); return result; },
};
function replaceOnce(code, needle, replacement) {
  assert.equal(code.split(needle).length, 2, `overlay anchor: ${needle}`);
  return code.replace(needle, replacement);
}
const root = process.cwd();
const vite = await createServer({ root, configFile: false, logLevel: 'error',
  optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, watch: null },
  plugins: [{ name: 'owned-history-experiment', configureServer(s) { s.ws.listen = () => {}; },
    transform(code, id) {
      if (id.endsWith('/src/engine/saveGenerations.js')) return replaceOnce(code,
        'async function validateRow(scope, ref, row) {',
        'async function validateRow(scope, ref, row) { globalThis.__ownedProbe.row(scope);');
      if (!id.endsWith('/src/engine/saveload.js')) return;
      // Keep the real queue, validators, CAS, backup rotation, fresh readback,
      // adoption, recovery and old-format writer. Only adapt the runtime view.
      code = replaceOnce(code, 'async function saveGameImpl(state, options = {}, onPublished) {',
        'async function saveGameImpl(state, options = {}, onPublished) { state = globalThis.__ownedProbe.expand(state);');
      code = replaceOnce(code, 'snapshot = structuredClone(candidate);',
        'globalThis.__ownedProbe.check(candidate); snapshot = structuredClone(candidate);');
      code = replaceOnce(code, 'published: raw => { entry.raw = raw; },',
        'published: raw => { entry.raw = raw; globalThis.__ownedProbe.published(raw); },');
      code = replaceOnce(code, "if (validateEconomySave(world) !== 'annual') throw new Error('annual_root_required');",
        "if (validateEconomySave(world) !== 'annual') throw new Error('annual_root_required'); Object.assign(world, globalThis.__ownedProbe.readback(world));");
      code = replaceOnce(code, 'const adoptionContent = world => canonicalEconomy([',
        'const adoptionContent = world => globalThis.__ownedProbe.cas(world, () => canonicalEconomy([');
      code = replaceOnce(code, 'matchHistorySnapshot(world)]);', 'matchHistorySnapshot(world)]));');
      metrics.overlay.push(sha(code));
      return code;
    } }] });
const storageRows = new Map();
let rootEpoch = 0, deleteEpoch = 0;
const freshStorage = () => { globalThis.localStorage = { getItem: k => storageRows.get(k) ?? null,
  setItem: (k, v) => { if (k === PRIMARY && storageRows.get(k) !== String(v)) rootEpoch++; storageRows.set(k, String(v)); },
  removeItem: k => { if (k === PRIMARY) { rootEpoch++; deleteEpoch++; } storageRows.delete(k); } }; };
freshStorage(); globalThis.indexedDB = new IDBFactory();
Object.defineProperty(globalThis, 'navigator', { configurable: true,
  value: { locks: { request: (_k, fn) => Promise.resolve().then(fn) } } });
let currentSession = 1;
const PRIMARY = 'baseball_manager_v1';
try {
  const save = await vite.ssrLoadModule('/src/engine/saveload.js');
  const { validateEconomySave } = await vite.ssrLoadModule('/src/engine/economyPersistence.js');
  const { canonicalHash, fingerprintWorld } = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
  const { matchHistoryForSave, nextSeasonMatchHistory } = await vite.ssrLoadModule('/src/engine/matchHistory.js');
  const { seeded } = await vite.ssrLoadModule('/scripts/annual-played/path.js');
  const stable = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  const freeze = v => { if (v && typeof v === 'object') { Object.values(v).forEach(freeze); Object.freeze(v); } return v; };
  // The capability is this closure, selected by the owning main-realm session;
  // the serialized marker is not itself a certificate. No private data escapes.
  function openOwner(full, baseRaw) {
    assert.equal(localStorage.getItem(PRIMARY), baseRaw); validateEconomySave(full);
    const saveId = full.saveId, epoch = full.contractEconomy.epoch, session = currentSession, storage = localStorage;
    const archives = freeze(realClone(full.scheduleArchive));
    const fullProof = stable(archives);
    const project = archives.map((entry, index) => {
      const { gameResultsMap = {}, myTeamResultsMap, ...rest } = entry;
      const summary = Object.fromEntries(Object.entries(gameResultsMap).map(([day, r]) => {
        const { log, inningSummary, oppTeam, ...score } = r; return [day, score];
      }));
      return { ...rest, gameResultsMap: summary,
        ownedPastDetailRef: { saveId, epoch, year: entry.year, index, payload: canonicalHash(entry) } };
    });
    const projectionProof = stable(project);
    let base = baseRaw, pending = null, alive = true, verifiedPending = false;
    let generationEpoch = rootEpoch;
    const deletion = deleteEpoch;
    const context = w => {
      if (!alive || localStorage !== storage || currentSession !== session || w.saveId !== saveId || w.contractEconomy.epoch !== epoch
        || generationEpoch !== rootEpoch || deletion !== deleteEpoch
        || localStorage.getItem(PRIMARY) !== (pending ?? base)) {
        alive = false; throw Error('owner session or root invalidated');
      }
    };
    const check = w => { context(w); assert.equal(stable(w.scheduleArchive), projectionProof, 'archive projection changed'); };
    return {
      check,
      project(w) { context(w); assert.equal(stable(w.scheduleArchive), fullProof); return { ...w, scheduleArchive: structuredClone(project) }; },
      expand(w) { check(w); return { ...w, scheduleArchive: structuredClone(archives) }; },
      published(raw) {
        assert(alive && !pending && currentSession === session && localStorage === storage && deletion === deleteEpoch);
        assert.equal(rootEpoch, generationEpoch + 1, 'unexpected intervening root mutation');
        assert.equal(localStorage.getItem(PRIMARY), raw); pending = raw; generationEpoch = rootEpoch;
      },
      readback(w) {
        context(w);
        if (observing) { metrics.ownerReads++; if (counts) metrics.ownerReadBytes += jsonBytes(w.scheduleArchive); }
        // Compare against the ORIGINAL fixed expectation, never redefine it
        // from a fresh read, including after corruption/failed acknowledgement.
        assert.equal(stable(w.scheduleArchive), fullProof, 'persisted detail changed');
        if (pending) verifiedPending = true;
        return { ...w, scheduleArchive: structuredClone(project) };
      },
      finish() { assert(pending && verifiedPending); base = pending; pending = null; verifiedPending = false; },
      view(index) { context({ saveId, contractEconomy: { epoch } }); return structuredClone(archives[index]); },
      revoke() { alive = false; },
    };
  }
  let source = await readFile(input, 'utf8');
  assert.equal(sha(source), 'd6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9');
  let full = JSON.parse(source);
  let unit = nextSeasonMatchHistory(full, full.year, full.schedule, full.myId).scheduleArchive.at(-1);
  full.scheduleArchive = Array.from({ length: past }, (_, i) => matchHistoryForSave({ scheduleArchive:
    [{ ...realClone(unit), year: full.year - past + i }] }).scheduleArchive[0]);
  unit = null;
  assert.equal(validateEconomySave(full), 'annual');
  // Real old-format save/load bootstrap. No yearly fake writer or new schema.
  for (let i = 0; i < (safety && op === 'commit' ? 3 : 1); i++) {
    localStorage.setItem('baseball_manager_v1_last_rotate_at', '0');
    assert((await save.saveGame(full)).ok);
  }
  freshStorage();
  full = await save.loadGame(); assert(full);
  const fullBefore = fingerprintWorld(full).hash, archiveBefore = canonicalHash(full.scheduleArchive);
  if (mode === 'owned') owner = openOwner(full, localStorage.getItem(PRIMARY));
  let live = owner ? owner.project(full) : full;
  const quantities = { sourceBytes: Buffer.byteLength(source), past,
    fullWorldBytes: jsonBytes(full), runtimeWorldBytes: jsonBytes(live),
    fullArchiveBytes: jsonBytes(full.scheduleArchive), runtimeArchiveBytes: jsonBytes(live.scheduleArchive) };
  let done, workerInputBytes = null, workerOutputBytes = null, committed = null;
  const safetyChecks = [];
  if (safety && owner && past) {
    const forged = realClone(live); forged.scheduleArchive[0].ownedPastDetailRef.payload = 'forged';
    assert.throws(() => owner.check(forged)); safetyChecks.push('forged reference rejected');
    assert.throws(() => owner.check(full)); safetyChecks.push('mutable full world cannot impersonate owned view');
    const summary = realClone(live); summary.scheduleArchive[0].gameResultsMap['1'].myScore++;
    assert.throws(() => owner.check(summary)); safetyChecks.push('public result summary mutation rejected');
    const changed = realClone(live); changed.scheduleArchive[0].schedule[1].date.day++;
    assert.throws(() => owner.check(changed)); safetyChecks.push('calendar mutation rejected');
    const changedFull = realClone(full); changedFull.scheduleArchive[0].gameResultsMap['1'].myScore++;
    assert.throws(() => owner.readback(changedFull)); safetyChecks.push('fresh detail corruption rejected against original expectation');
    const removed = { ...full, scheduleArchive: [] };
    assert.throws(() => owner.readback(removed)); safetyChecks.push('missing archive rejected');
    const viewed = owner.view(0); viewed.gameResultsMap['1'].myScore++;
    assert.equal(canonicalHash(owner.view(0)), canonicalHash(full.scheduleArchive[0])); safetyChecks.push('mutable view copy isolated');
    const raw = localStorage.getItem(PRIMARY), temporary = openOwner(full, raw);
    currentSession++; assert.throws(() => temporary.check(live)); currentSession--;
    assert.throws(() => temporary.check(live)); safetyChecks.push('remount session permanently invalidates owner');
    const foreign = openOwner(full, raw); localStorage.setItem(PRIMARY, 'foreign');
    assert.throws(() => foreign.check(live)); localStorage.setItem(PRIMARY, raw);
    assert.throws(() => foreign.check(live)); safetyChecks.push('foreign root permanently invalidates owner');
    const deleted = openOwner(full, raw);
    await Promise.resolve().then(() => localStorage.removeItem(PRIMARY));
    assert.throws(() => deleted.check(live)); localStorage.setItem(PRIMARY, raw);
    assert.throws(() => deleted.check(live)); safetyChecks.push('deletion across await permanently invalidates owner');
    const aba = openOwner(full, raw); localStorage.removeItem(PRIMARY); localStorage.setItem(PRIMARY, raw);
    assert.throws(() => aba.check(live)); safetyChecks.push('delete-restore ABA rejected without intervening check');
    const rootAba = openOwner(full, raw); localStorage.setItem(PRIMARY, 'other'); localStorage.setItem(PRIMARY, raw);
    assert.throws(() => rootAba.check(live)); safetyChecks.push('root-restore ABA rejected without intervening check');
    // The tested mutations invalidate the initial owner too. Reopen ONLY from
    // this still-strictly-validated full fixture for the subsequent independent test.
    owner.revoke(); owner = openOwner(full, raw); live = owner.project(full);
    const writerCopy = owner.expand(live); writerCopy.scheduleArchive[0].gameResultsMap['1'].myScore++;
    owner.check(live); assert.equal(canonicalHash(owner.view(0)), canonicalHash(full.scheduleArchive[0]));
    safetyChecks.push('writer expansion is isolated mutable copy');
  }
  // Keep source/setup out of retained-heap checkpoint; fake IDB still retains
  // full stored rows, so process RSS is not browser working memory.
  source = null; full = null;
  globalThis.gc(); const beforeMemory = process.memoryUsage();
  if (op === 'worker') {
    const { createSeasonProgressProtocol, validateSeasonProgressReply } = await vite.ssrLoadModule('/src/workers/seasonProgressProtocol.js');
    const { annualGameRequest, validateAnnualGameCandidate } = await vite.ssrLoadModule('/src/engine/annualGameProgress.js');
    let envelope;
    globalThis.self = { postMessage: message => {
      // Node transport shim. Execute the ACTUAL Worker handler, clone messages
      // as the boundary does; native browser transfer latency remains unmeasured.
      const copy = structuredClone(message);
      if (copy.type === 'DONE' || copy.type === 'ERROR') envelope = copy;
    } };
    await vite.ssrLoadModule('/src/workers/seasonBatchWorker.js');
    const protocol = createSeasonProgressProtocol(live, { taskId: 'owned-probe-task', sessionToken: 1 });
    const message = { type: 'START', payload: { taskId: protocol.taskId, protocol, snapshot: live,
      archiveRunId: 'owned-probe-game', mode: 'singleDay', count: 1 } };
    workerInputBytes = jsonBytes(message);
    observing = true; const t = performance.now();
    Date.now = () => 1800000000000;
    seeded(20261129, 'owned-probe-final', () => self.onmessage({ data: structuredClone(message) }));
    Date.now = realNow;
    assert.equal(envelope?.type, 'DONE', envelope?.payload?.message);
    validateSeasonProgressReply(envelope.payload, protocol);
    done = envelope.payload.result.nextState;
    owner?.check(done); validateAnnualGameCandidate(live, annualGameRequest(live, 1), envelope.payload.result);
    quantities.operationMs = performance.now() - t; observing = false;
    workerOutputBytes = jsonBytes(envelope);
    if (safety && owner && past) {
      const tampered = realClone(done); tampered.scheduleArchive[0].ownedPastDetailRef.index++;
      assert.throws(() => owner.check(tampered)); safetyChecks.push('worker result ref substitution rejected');
      const old = realClone(envelope.payload); old.protocol.sessionToken++;
      assert.throws(() => validateSeasonProgressReply(old, protocol)); safetyChecks.push('stale worker protocol rejected');
    }
  } else {
    const { annualPressRequest, reduceAnnualPress } = await vite.ssrLoadModule('/src/engine/annualInterview.js');
    const expected = { saveId: live.saveId, epoch: live.contractEconomy.epoch, baseRevision: live.contractEconomy.revision,
      sessionToken: 1, progressToken: 0 };
    let throwAfterAdopt = safety;
    const bindings = {
      readCurrent: () => ({ world: live, sessionToken: 1, progressToken: 0 }),
      adopt: async (w, _ack, canAdopt) => { assert(canAdopt()); owner?.check(w); live = w;
        if (throwAfterAdopt) { throwAfterAdopt = false; throw Error('diagnostic lost acknowledgement'); } return true; },
    };
    observing = true; const t = performance.now();
    const reduced = reduceAnnualPress(live, annualPressRequest(live, 0)); assert(reduced.ok, reduced.error);
    committed = await save.commitEconomyCandidate(reduced.world, expected, bindings, { dirtyScopes: reduced.dirtyScopes });
    if (safety) {
      assert.equal(committed.reason, 'economy_adoption_required');
      committed = await save.recoverEconomyCommit(expected, bindings);
      safetyChecks.push('real commit post-publication lost-ack recovery succeeded without second reducer');
    }
    assert(committed.ok, JSON.stringify(committed)); owner?.finish();
    quantities.operationMs = performance.now() - t; observing = false; done = live;
  }
  const afterMemory = process.memoryUsage(); globalThis.gc(); const retainedHeapBytes = process.memoryUsage().heapUsed;
  const expanded = owner ? owner.expand(done) : done;
  assert.equal(canonicalHash(expanded.scheduleArchive), archiveBefore);
  const fingerprint = fingerprintWorld(expanded), resultHash = fingerprint.hash;
  // Native-format cold reload; disable the diagnostic owner before the public
  // loader. No refs are persisted, and no archive field can become an empty map.
  const activeOwner = owner; owner = null; freshStorage();
  const reloaded = await save.loadGame(); assert(reloaded);
  assert.equal(canonicalHash(reloaded.scheduleArchive), archiveBefore);
  if (op === 'commit') assert.equal(fingerprintWorld(reloaded).hash, resultHash);
  if (safety && op === 'commit') {
    const raw = localStorage.getItem(PRIMARY);
    localStorage.setItem(PRIMARY, 'corrupt-root'); freshStorage();
    const backup = await save.loadGame(); assert(backup);
    assert.equal(canonicalHash(backup.scheduleArchive), archiveBefore);
    safetyChecks.push('old-format corrupt-primary fallback retains full archive');
    localStorage.setItem(PRIMARY, raw); freshStorage();
    const key = reloaded.saveManifest.chunks.matchHistory.key;
    const { openBaseballManagerDb } = await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
    const db = await openBaseballManagerDb();
    const getRow = () => new Promise((resolve, reject) => {
      const tx = db.transaction('save_chunks', 'readonly'), r = tx.objectStore('save_chunks').get(key);
      tx.oncomplete = () => resolve(r.result); tx.onabort = () => reject(tx.error);
    });
    const setRow = row => new Promise((resolve, reject) => {
      const tx = db.transaction('save_chunks', 'readwrite'); tx.objectStore('save_chunks').put(row, key);
      tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
    });
    const row = await getRow(), corrupt = realClone(row);
    if (past) corrupt.data.scheduleArchive[0].gameResultsMap['1'].myScore++;
    else corrupt.data.gameResultsMap['1'].myScore++;
    await setRow(corrupt); freshStorage();
    const recovered = await save.loadGame(); assert(recovered);
    assert.equal(canonicalHash(recovered.scheduleArchive), archiveBefore);
    assert.notEqual(recovered.saveManifest.chunks.matchHistory.key, key);
    safetyChecks.push('old-format corrupt-match-chunk fallback uses intact backup');
    await setRow(row); db.close();
  }
  if (safety && activeOwner) {
    activeOwner.revoke(); assert.throws(() => activeOwner.check(done)); safetyChecks.push('explicit revoke rejected');
  }
  const cloneMetrics = { count: metrics.clones.length, totalJsonBytes: metrics.clones.reduce((a, b) => a + b, 0),
    largeJsonBytes: metrics.clones.filter(n => n >= 1000000) };
  metrics.clones = cloneMetrics;
  const result = { base: '627bad3a305af846f25ea3c873e4abc963b1d0e4', mode, op, past, pair: Number(pairText), counts,
    node: process.version, cpu: os.cpus()[0].model, probeSha256: sha(await readFile(new URL(import.meta.url))),
    sourceSha256: 'd6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9',
    fixture: 'Recovered first-year final-game fixture + repeated existing helper archives; not played multiyear state',
    quantities, workerInputJsonBytes: workerInputBytes, workerOutputJsonBytes: workerOutputBytes,
    fullBefore, resultHash, fingerprintComponents: Object.keys(fingerprint.components).length,
    archiveBefore, committed, metrics, beforeMemory, afterMemory, retainedHeapBytes,
    maxRSSKiB: process.resourceUsage().maxRSS, safetyChecks,
    limitations: 'SSR experiment overlay, real engine/Worker handler/commit+old-format save/load, fake-IDB and message shim; native Worker latency, browser peak and actual multiyear rates unmeasured' };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ mode, op, past, counts, ms: quantities.operationMs, resultHash, cloneMetrics,
    cas: metrics.cas, ownerReads: metrics.ownerReads }));
} finally {
  Date.now = realNow; globalThis.structuredClone = realClone; delete globalThis.__ownedProbe;
  IDBObjectStore.prototype.get = originalGet;
  delete globalThis.self; await vite.close();
}
