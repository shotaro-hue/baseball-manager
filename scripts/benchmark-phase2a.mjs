// Isolated process per checkout/input/operation. Node metrics, not device acceptance.
// Generate: node scripts/benchmark-phase2a.mjs ROOT generate OUT_DIR
// Measure: node [--cpu-prof --cpu-prof-dir=DIR] scripts/benchmark-phase2a.mjs ROOT OP INPUT OUT
import { createServer } from 'vite';
import { IDBFactory } from 'fake-indexeddb';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';
const [root, operation, input, output] = process.argv.slice(2);
if (!root || !operation || !input) throw Error('ROOT OP INPUT [OUT] required');
const hash = value => createHash('sha256').update(value).digest('hex');
const counts = process.argv.includes('--counts') ? {} : null;
if (counts) globalThis.__phase2aCounts = counts;
const increment = key => `globalThis.__phase2aCounts[${JSON.stringify(key)}]=(globalThis.__phase2aCounts[${JSON.stringify(key)}]??0)+1;`;
const vite = await createServer({ root, configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null }, logLevel: 'error',
  plugins: [{ name: 'no-benchmark-listener', configureServer(server) { server.ws.listen = () => {}; } },
    ...(counts ? [{ name: 'benchmark-counts', transform(code, id) {
      const entries = { 'contractLedger.js': ['viewsFor', 'rowsFor'], 'annualSpending.js': ['prepare', 'normalizedProposal'],
        'contractEconomy.js': ['toAnnualState', 'inspectEnvelope'], 'economyPersistence.js': ['validateEconomySave'] };
      for (const [file, functions] of Object.entries(entries)) if (id.endsWith('/' + file)) {
        for (const fn of functions) code = code.replace(new RegExp(`function ${fn}\\([^)]*\\) \\{`), match => match + increment(fn));
        if (file === 'annualSpending.js') code = code.replace("  if (input?.type !== 'sign')", increment('normalizeProposalWork') + "  if (input?.type !== 'sign')");
        if (file === 'annualSpending.js') code = code.replace('const tokens = [...row.tokens,', increment('comparisonRows') + 'const tokens = [...row.tokens,');
      }
      return code;
    } }] : [])] });
try {
  if (operation === 'generate-spring') {
    const { readySpringFixture } = await vite.ssrLoadModule('/src/engine/__tests__/fixtures/springWorld.js');
    await writeFile(input, JSON.stringify(readySpringFixture()));
  } else if (operation === 'generate-replies') {
    const { replyWorld } = await vite.ssrLoadModule('/scripts/phase2a/input.js');
    const world = replyWorld(JSON.parse(await readFile(input, 'utf8')), Infinity);
    await writeFile(output, JSON.stringify(world));
  } else if (operation === 'generate') {
    await mkdir(input, { recursive: true });
    const { resourceWorld, replyWorld } = await vite.ssrLoadModule('/scripts/phase2a/input.js');
    for (const years of [1, 3, 5, 10]) await writeFile(`${input}/history-${years}.json`, JSON.stringify(resourceWorld(years)));
    await writeFile(`${input}/replies.json`, JSON.stringify(replyWorld()));
  } else {
    const source = await readFile(input, 'utf8'), world = JSON.parse(source);
    const p = await vite.ssrLoadModule('/src/engine/economyPersistence.js');
    const economy = await vite.ssrLoadModule('/src/engine/contractEconomy.js');
    const decisions = await vite.ssrLoadModule('/src/engine/economyDecisions.js');
    const cpu = await vite.ssrLoadModule('/src/engine/annualCpuContracts.js');
    const ledger = await vite.ssrLoadModule('/src/engine/contractLedger.js');
    const spending = await vite.ssrLoadModule('/src/engine/annualSpending.js');
    if (p.validateEconomySave(world) !== 'annual') throw Error('invalid source');
    const { stdout: revision } = await promisify(execFile)('git', ['-C', root, 'rev-parse', 'HEAD']);
    const record = { operation, root, revision: revision.trim(),
      node: process.version, cpu: os.cpus()[0].model, sourceSha256: hash(source), sourceBytes: Buffer.byteLength(source),
      ledgerRecords: world.contractEconomy.engine.spending.ledger.records.length,
      decisions: world.contractEconomy.decisions.length, samplesMs: [] };
    record.changedSourceSha256 = Object.fromEntries(await Promise.all(['annualSpending', 'economyDecisions'].map(async name => [name, hash(await readFile(`${root}/src/engine/${name}.js`))])));
    record.spendingSourceSha256 = hash(await readFile(`${root}/src/engine/annualSpending.js`));
    record.benchmarkSourceSha256 = hash(await readFile(new URL(import.meta.url)));
    let result = world;
    const budgetPlan = economy.toAnnualState(world).spending;
    if (counts) for (const key of Object.keys(counts)) delete counts[key];
    if (operation === 'save') {
      globalThis.indexedDB = new IDBFactory();
      const rows = new Map();
      const fresh = () => { globalThis.localStorage = { getItem: k => rows.get(k) ?? null,
        setItem: (k, v) => rows.set(k, String(v)), removeItem: k => rows.delete(k) }; };
      fresh();
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { locks: { request: (_k, fn) => Promise.resolve().then(fn) } } });
      const { saveGame, loadGame } = await vite.ssrLoadModule('/src/engine/saveload.js');
      const { fingerprintWorld, assertSameWorld } = await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
      const expected = fingerprintWorld(world);
      // Optional correctness audit, kept out of performance comparisons: inspect
      // ALL archived career rows, which the display fingerprint normalizes.
      const auditCareers = process.argv.includes('--verify-careers');
      const { captureInlineCareerLogs } = auditCareers ? await vite.ssrLoadModule('/src/engine/careerGenerations.js') : {};
      const { readCareerGeneration } = auditCareers ? await vite.ssrLoadModule('/src/engine/saveGenerations.js') : {};
      const expectedCareers = auditCareers ? JSON.stringify(captureInlineCareerLogs(world)) : null;
      for (let i = 0; i < 3; i++) {
        rows.set('baseball_manager_v1_last_rotate_at', '0');
        const start = performance.now(), saved = await saveGame(world); // production compression
        if (!saved.ok) throw Error(JSON.stringify(saved));
        record.samplesMs.push(performance.now() - start);
        console.log(JSON.stringify({ sample: i, operation, ms: record.samplesMs.at(-1) }));
        fresh(); // invalidate per-storage weak observations, as in annual-played
        const read = performance.now(); result = await loadGame();
        (record.loadMs ??= []).push(performance.now() - read);
        if (!result) throw Error('load failed');
        assertSameWorld(expected, fingerprintWorld(result), 'roundtrip');
        if (auditCareers) {
          const archived = await readCareerGeneration(result);
          if (JSON.stringify(archived.players) !== expectedCareers) throw Error('full career archive mismatch');
          record.fullCareerSha256 = hash(expectedCareers);
          record.fullCareerRows = archived.players.reduce((n, [, rows]) => n + rows.length, 0);
        }
      }
      record.localStorageUtf16Bytes = [...rows.values()].reduce((n, v) => n + 2 * v.length, 0);
      const { openBaseballManagerDb } = await vite.ssrLoadModule('/src/engine/baseballManagerDb.js');
      const db = await openBaseballManagerDb();
      record.stores = await new Promise((resolve, reject) => {
        const names = [...db.objectStoreNames], tx = db.transaction(names, 'readonly'), stores = {};
        for (const name of names) { const r = tx.objectStore(name).getAll(); r.onsuccess = () => {
          stores[name] = { rows: r.result.length, jsonBytes: Buffer.byteLength(JSON.stringify(r.result)) }; }; }
        tx.oncomplete = () => resolve(stores); tx.onabort = () => reject(tx.error);
      });
      db.close(); record.roundTripHash = expected.hash;
    } else {
      const spring = operation === 'spring' ? await vite.ssrLoadModule('/src/engine/annualSpring.js') : null;
      const tasks = { spring: () => spring.reduceSpringTransitionRequest(world, spring.springTransitionRequest(world)), validation: () => p.validateEconomySave(world), clone: () => structuredClone(world),
        projection: () => economy.toAnnualState(world), liabilities: () => ledger.contractLiabilityRows(world.contractEconomy.engine.spending.ledger),
        budget: () => spending.quoteAnnualSpendingPlan(budgetPlan),
        replies: () => decisions.advanceOffseasonTurn(world, decisions.offseasonTurnRequest(world)),
        cpu: () => economy.reduceEconomyCommandAsync(world, cpu.cpuContractsRequest(world)) };
      if (!tasks[operation]) throw Error('unknown operation');
      // Heavy reply batches use independent-process pairs rather than keeping
      // several large output worlds alive in one process. CPU has 3 repeats.
      for (let i = 0; i < (operation === 'replies' ? 1 : operation === 'cpu' ? 3 : 6); i++) {
        const start = performance.now(), r = await tasks[operation]();
        record.samplesMs.push(performance.now() - start);
        if (['cpu', 'replies', 'spring'].includes(operation)) { if (!r.ok) throw Error(r.error); result = r.world; }
        const actual = hash(JSON.stringify(['cpu', 'replies', 'spring'].includes(operation) ? r.world : r));
        if (record.operationResultSha256 && record.operationResultSha256 !== actual) throw Error('non-repeatable output');
        record.operationResultSha256 = actual;
        console.log(JSON.stringify({ sample: i, operation, ms: record.samplesMs.at(-1) }));
      }
      if (p.validateEconomySave(result) !== 'annual') throw Error('invalid result');
      record.resultSha256 = hash(JSON.stringify(result));
      if (process.env.PHASE2A_WRITE_WORLD) await writeFile(process.env.PHASE2A_WRITE_WORLD, JSON.stringify(result));
    }
    if (JSON.stringify(world) !== source) throw Error('source mutated');
    record.maxRSSKiB = process.resourceUsage().maxRSS;
    record.memory = process.memoryUsage();
    if (counts) record.counts = counts;
    await writeFile(output, JSON.stringify(record, null, 2) + '\n');
    console.log(JSON.stringify(record));
  }
} finally { await vite.close(); delete globalThis.__phase2aCounts; }
