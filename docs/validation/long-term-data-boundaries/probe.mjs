// Diagnostic ONLY. Never imports a product writer or opens the product DB.
// node --expose-gc docs/validation/long-term-data-boundaries/probe.mjs INPUT OUT MODE PAST PAIR
// MODE: flat | yearly. PAST: 0 | 1 | 3 | 5 (retained archive blocks, NOT played years).
import { createServer } from 'vite';
import { IDBFactory } from 'fake-indexeddb';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import os from 'node:os';

const [input, output, mode, pastText, pairText] = process.argv.slice(2);
const past = Number(pastText), pair = Number(pairText);
assert(['flat', 'yearly'].includes(mode) && [0, 1, 3, 5].includes(past));
assert(output && input && Number.isInteger(pair) && globalThis.gc);
const root = process.cwd(), sha = s => createHash('sha256').update(s).digest('hex');
const bytes = v => Buffer.byteLength(JSON.stringify(v));
// Same logical corruption checksum as saveGenerations; no new codec/hash scheme.
function signature(data) {
  const json = JSON.stringify(data); let h = 2166136261;
  for (let i = 0; i < json.length; i++) h = Math.imul(h ^ json.charCodeAt(i), 16777619);
  return `${json.length}:${h >>> 0}`;
}
const vite = await createServer({ root, configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error',
  server: { middlewareMode: true, watch: null },
  plugins: [{ name: 'no-probe-listener', configureServer(s) { s.ws.listen = () => {}; } }] });
let db;
try {
  const { matchHistoryForSave, nextSeasonMatchHistory } = await vite.ssrLoadModule('/src/engine/matchHistory.js');
  const { canonicalHash } = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
  let source = await readFile(input, 'utf8');
  const sourceSha256 = sha(source);
  assert.equal(sourceSha256, 'd6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9');
  let world = JSON.parse(source);
  let history = matchHistoryForSave(world);
  // Reuse the existing archive producer's EXACT retained fields. This does not
  // simulate a spring, reconstruct a missing save, or validate a multiyear world.
  let unit = nextSeasonMatchHistory(world, world.year, world.schedule, world.myId).scheduleArchive.at(-1);
  assert.equal(history.scheduleArchive.length, 0);
  history.scheduleArchive = Array.from({ length: past }, (_, i) =>
    matchHistoryForSave({ scheduleArchive: [{ ...structuredClone(unit), year: world.year - past + i }] }).scheduleArchive[0]);
  const fixture = {
    sourceSha256, sourceBytes: Buffer.byteLength(source), currentGames: Object.keys(history.gameResultsMap).length,
    pastBlocks: past, blockNote: 'Repeated recovered 142-game payload with distinct year labels; not valid played-world fixtures',
    historyBytes: bytes(history), fields: Object.fromEntries(Object.entries(history).map(([k, v]) => [k, bytes(v)])),
    archiveBytes: history.scheduleArchive.map(bytes), expectedSha256: canonicalHash(history),
  };
  const expected = fixture.expectedSha256;
  const yearlyParts = value => {
    const { scheduleArchive, ...current } = value;
    return { current, archives: scheduleArchive };
  };
  const refs = [], immutableRows = [];
  if (mode === 'yearly') for (const archive of history.scheduleArchive) {
    const key = `probe:${archive.year}`;
    const ref = { saveId: 'diagnostic', year: archive.year, key, signature: signature(archive) };
    refs.push(ref); immutableRows.push([key, { ...ref, data: archive }]);
  }
  const factory = new IDBFactory();
  db = await new Promise((resolve, reject) => {
    const r = factory.open('isolated-yearly-history-probe', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('rows');
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
  });
  async function put(rows) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('rows', 'readwrite');
      for (const [key, row] of rows) tx.objectStore('rows').add(row, key);
      tx.oncomplete = resolve; tx.onabort = () => reject(tx.error);
    });
  }
  async function get(keys) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('rows', 'readonly'), results = [];
      keys.forEach((key, i) => { const r = tx.objectStore('rows').get(key); r.onsuccess = () => { results[i] = r.result; }; });
      tx.oncomplete = () => resolve(results); tx.onabort = () => reject(tx.error);
    });
  }
  function check(ref, row) {
    assert(row && row.saveId === 'diagnostic' && row.key === ref.key
      && row.year === ref.year && row.signature === ref.signature
      && signature(row.data) === ref.signature, 'missing, stale or corrupt diagnostic row');
    return row.data;
  }
  let setupStart = performance.now();
  await put(immutableRows);
  const setupArchiveWriteMs = performance.now() - setupStart;
  // Retain only the current state and rows in fake IDB, then measure process
  // high-water separately from explicit-GC heap checkpoints. No world kept alive.
  let current = mode === 'flat' ? history : { ...yearlyParts(history).current, archiveRefs: refs };
  source = null; world = null; history = null; unit = null; immutableRows.length = 0;
  globalThis.gc();
  const readyMemory = process.memoryUsage();
  const samples = [];
  // Three distinct saved generations, like primary + two backups. No cleanup.
  for (let generation = 0; generation < 3; generation++) {
    const rowKey = `generation:${generation}`;
    const t = performance.now();
    // Full validation of EVERY reused archive, deliberately not just references.
    const reused = mode === 'yearly' ? await get(refs.map(r => r.key)) : [];
    refs.forEach((ref, i) => { if (mode === 'yearly') check(ref, reused[i]); });
    const sig = signature(current);
    const row = { saveId: 'diagnostic', key: rowKey, signature: sig, data: current };
    await put([[rowKey, row]]);
    const prepareWriteMs = performance.now() - t;
    const r = performance.now();
    const [saved] = await get([rowKey]);
    assert(saved && saved.saveId === 'diagnostic' && saved.key === rowKey && signature(saved.data) === sig);
    let restored;
    if (mode === 'flat') restored = saved.data;
    else {
      const { archiveRefs, ...active } = saved.data;
      assert.deepEqual(archiveRefs, refs);
      const archivedRows = await get(archiveRefs.map(ref => ref.key));
      restored = { ...active, scheduleArchive: archiveRefs.map((ref, i) => check(ref, archivedRows[i])) };
    }
    const freshReadValidateMs = performance.now() - r;
    // Preserve full materialization and full-content comparison. These primitive
    // costs are diagnostic, NOT commitEconomyCandidate timing or its call count.
    const c = performance.now();
    let clone = structuredClone(restored);
    const cloneMs = performance.now() - c;
    const v = performance.now();
    assert.equal(canonicalHash(clone), expected);
    const fullCompareMs = performance.now() - v;
    globalThis.gc();
    const materializedHeapBytes = process.memoryUsage().heapUsed;
    samples.push({ generation, prepareWriteMs, freshReadValidateMs, cloneMs, fullCompareMs,
      totalMs: prepareWriteMs + freshReadValidateMs + cloneMs + fullCompareMs,
      getRequests: 1 + (mode === 'yearly' ? 2 * past : 0),
      rowValidations: 1 + (mode === 'yearly' ? 2 * past : 0),
      validatedPayloadJsonBytes: bytes(current) + (mode === 'yearly' ? 2 * fixture.archiveBytes.reduce((a, b) => a + b, 0) : 0),
      readPayloadJsonBytes: bytes(current) + (mode === 'yearly' ? 2 * fixture.archiveBytes.reduce((a, b) => a + b, 0) : 0),
      fullClonePayloadJsonBytes: fixture.historyBytes, fullComparePayloadJsonBytes: fixture.historyBytes,
      rowWriteBytes: bytes(row), explicitFullClones: 1, fullComparisons: 1,
      materializedHeapBytes });
    clone = null; restored = null;
  }
  // View access: legacy API rehydrates the saved chunk; yearly route reads one
  // archived season. This is season-granularity, NOT a single-game index/cache.
  const viewStart = performance.now(); let view;
  if (past) {
    if (mode === 'flat') { const [row] = await get(['generation:2']); assert.equal(signature(row.data), signature(current)); view = row.data.scheduleArchive[0]; }
    else { const [row] = await get([refs[0].key]); view = check(refs[0], row); }
  }
  const viewReadMs = performance.now() - viewStart;
  if (past) assert(view && view.year === 2026 - past);
  // Correctness probes outside timing. Same signature cannot bypass content
  // checking, and unknown fields/calendars survive exactly in each archive.
  const checks = [];
  if (past && mode === 'yearly') {
    const [row] = await get([refs[0].key]);
    assert.throws(() => check(refs[0], undefined)); checks.push('missing rejected');
    assert.throws(() => check({ ...refs[0], key: 'wrong' }, row)); checks.push('stale reference rejected');
    const corrupt = structuredClone(row); corrupt.data.gameResultsMap['1'].myScore++;
    assert.throws(() => check(refs[0], corrupt)); checks.push('content mutation rejected');
    assert.throws(() => check({ ...refs[0], year: 1900 }, row)); checks.push('year mismatch rejected');
    const extra = { ...row.data, diagnosticUnknown: { retained: true } };
    assert.deepEqual(check({ ...refs[0], signature: signature(extra) }, { ...row, signature: signature(extra), data: extra }), extra);
    checks.push('unknown fields retained');
    checks.push('calendar included in exact full-content hash');
  }
  const allRows = await new Promise((resolve, reject) => {
    const tx = db.transaction('rows', 'readonly'), r = tx.objectStore('rows').getAll();
    tx.oncomplete = () => resolve(r.result); tx.onabort = () => reject(tx.error);
  });
  const result = { base: (await readFile(`${root}/.git/refs/remotes/origin/main`, 'utf8').catch(async () => {
      const packed = await readFile(`${root}/.git/packed-refs`, 'utf8');
      return packed.split('\n').find(line => line.endsWith(' refs/remotes/origin/main'))?.split(' ')[0] ?? 'unresolved';
    })).trim(),
    node: process.version, cpu: os.cpus()[0].model, mode, pair, fixture,
    probeSha256: sha(await readFile(new URL(import.meta.url))),
    setupArchiveWriteMs, setupArchiveWriteBytes: mode === 'yearly' ? bytes(allRows.filter(r => r.key.startsWith('probe:'))) : 0,
    samples, viewReadMs, viewReadPayloadBytes: past ? (mode === 'flat' ? fixture.historyBytes : fixture.archiveBytes[0]) : 0,
    storedRows: allRows.length, storeValueJsonBytes: bytes(allRows),
    readyMemory, endMemory: process.memoryUsage(), maxRSSKiB: process.resourceUsage().maxRSS, checks,
    limitations: 'fake-indexeddb; full history read/validate/clone/compare retained. Node process RSS includes setup/input/JIT/GC/correctness. Not game saving, CAS, browser, peak heap, physical storage or played-year extrapolation.' };
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ mode, past, pair, bytes: result.storeValueJsonBytes, maxRSSKiB: result.maxRSSKiB }));
} finally { db?.close(); await vite.close(); }
