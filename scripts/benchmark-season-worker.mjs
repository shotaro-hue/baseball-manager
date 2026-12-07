// Optional Node measurement of the real Worker handler/core. This is not an
// iPhone/browser memory measurement or acceptance of annual progression.
import { Worker, parentPort, isMainThread } from 'node:worker_threads';
import { createServer } from 'vite';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';

if (!isMainThread) {
  const vite = await createServer({ cacheDir: '/tmp/phase1d-worker-vite', server: { middlewareMode: true, hmr: false, ws: false } });
  globalThis.self = { postMessage: message => parentPort.postMessage(message) };
  await vite.ssrLoadModule('/src/workers/seasonBatchWorker.js');
  parentPort.on('message', payload => {
    const start = performance.now();
    self.onmessage({ data: { type: 'START', payload } });
    parentPort.postMessage({ type: 'METRICS', executionMs: performance.now() - start, maxRssKiB: process.resourceUsage().maxRSS });
  });
  parentPort.postMessage({ type: 'READY' });
} else {
  const out = resolve(process.argv[2] ?? '/tmp/phase1d-worker'); mkdirSync(out, { recursive: true });
  const vite = await createServer({ cacheDir: '/tmp/phase1d-worker-main-vite', server: { middlewareMode: true, hmr: false, ws: false } });
  try {
    const { createSeasonProgressProtocol } = await vite.ssrLoadModule('/src/workers/seasonProgressProtocol.js');
    const { generateSeasonSchedule } = await vite.ssrLoadModule('/src/engine/scheduleGen.js');
    const { initialWorld } = await vite.ssrLoadModule('/scripts/annual-played/path.js');
    const legacy = JSON.parse(gunzipSync(readFileSync('e2e/fixtures/new-game.json.gz')));
    Object.assign(legacy, { saveId: 'worker-benchmark', gameDay: 1, allStarDone: true });
    legacy.schedule = generateSeasonSchedule(legacy.year, legacy.teams);
    const annual = initialWorld(20261129);
    const report = { node: process.version, scope: 'Node worker_threads + Vite SSR; warm handler, input clone + first progress; not browser/iPhone', samples: [] };
    for (const [mode, count, snapshot] of [['singleDay', 1, legacy], ['batch', 5, legacy], ['batch', 1, annual]]) {
      const worker = new Worker(new URL(import.meta.url));
      let sentAt, postMessageMs, firstProgressMs, result;
      const taskId = `${snapshot.saveId}:${mode}:${count}`;
      const protocol = createSeasonProgressProtocol(snapshot, { taskId, sessionToken: 1 });
      const matchup = snapshot.schedule[1].matchups.find(m => m.homeId === snapshot.myId || m.awayId === snapshot.myId);
      const isHome = matchup.homeId === snapshot.myId;
      const payload = { taskId, protocol, snapshot, mode, count, autoManageMyTeam: true,
        gameContext: { selectedOpponentId: isHome ? matchup.awayId : matchup.homeId, isHome, useDh: true } };
      const before = JSON.stringify(snapshot);
      const sample = await new Promise((resolveSample, reject) => {
        worker.on('error', reject);
        worker.on('message', message => {
          if (message.type === 'READY') {
            sentAt = performance.now(); worker.postMessage(payload); postMessageMs = performance.now() - sentAt;
          }
          if (message.type === 'PROGRESS' && firstProgressMs === undefined) firstProgressMs = performance.now() - sentAt;
          if (message.type === 'DONE' || message.type === 'ERROR') result = message;
          if (message.type === 'METRICS') resolveSample({ mode, count, economyMode: protocol.economyMode, protocolBytes: Buffer.byteLength(JSON.stringify(protocol)),
            snapshotBytes: Buffer.byteLength(before), postMessageMs, firstProgressMs: firstProgressMs ?? null,
            executionMs: message.executionMs, elapsedMs: performance.now() - sentAt, maxRssKiB: message.maxRssKiB,
            outcome: result?.type, error: result?.payload?.message ?? null, nextGameDay: result?.payload?.result?.nextState?.gameDay ?? null });
        });
      });
      await worker.terminate();
      if (before !== JSON.stringify(snapshot)) throw new Error('Worker mutated source snapshot');
      if (snapshot === annual ? sample.outcome !== 'ERROR' : sample.outcome !== 'DONE') throw new Error(JSON.stringify(sample));
      report.samples.push(sample);
    }
    writeFileSync(`${out}/performance.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await vite.close(); }
}
