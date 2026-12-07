// Optional Node measurement of the real Worker handler/core. This is not an
// iPhone/browser memory measurement or acceptance of annual progression.
import { Worker, parentPort, isMainThread } from 'node:worker_threads';
import { createServer } from 'vite';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';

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
    const { saveGame, commitEconomyCandidate } = await vite.ssrLoadModule('/src/engine/saveload.js');
    const { createBattedBallReceiptRun, flushBattedBallReceipts } = await vite.ssrLoadModule('/src/engine/battedBallReceipts.js');
    let sampleIndex=0;
    for (const [mode, count, snapshot] of [['singleDay', 1, legacy], ['batch', 5, legacy],
      ...Array.from({length:3},()=>[['singleDay',1,annual],['batch',5,annual]]).flat()]) {
      const rows=new Map();globalThis.localStorage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,String(v)),removeItem:k=>rows.delete(k)};
      globalThis.indexedDB=new IDBFactory();globalThis.IDBKeyRange=IDBKeyRange;
      const archiveRunId=`benchmark-${sampleIndex++}`;
      const archive=protocolAnnual(snapshot) ? createBattedBallReceiptRun({saveId:snapshot.saveId,runId:archiveRunId,previousReceipt:snapshot.battedBallReceipt??null}) : null;
      if(archive && !(await saveGame(snapshot)).ok)throw Error('benchmark initial save failed');
      const worker = new Worker(new URL(import.meta.url));
      let sentAt, postMessageMs, firstProgressMs, result;
      const taskId = `${snapshot.saveId}:${mode}:${count}`;
      const protocol = createSeasonProgressProtocol(snapshot, { taskId, sessionToken: 1 });
      const matchup = snapshot.schedule[1].matchups.find(m => m.homeId === snapshot.myId || m.awayId === snapshot.myId);
      const isHome = matchup.homeId === snapshot.myId;
      const payload = { taskId, protocol, snapshot, mode, count, archiveRunId, autoManageMyTeam: false,
        gameContext: { selectedOpponentId: isHome ? matchup.awayId : matchup.homeId, isHome, useDh: true } };
      const before = JSON.stringify(snapshot);
      const sample = await new Promise((resolveSample, reject) => {
        worker.on('error', reject);
        worker.on('message', message => {
          if (message.type === 'READY') {
            sentAt = performance.now(); worker.postMessage(payload); postMessageMs = performance.now() - sentAt;
          }
          if (message.type === 'PROGRESS' && firstProgressMs === undefined) firstProgressMs = performance.now() - sentAt;
          if (message.type === 'ARCHIVE_CHUNK') archive?.append(message.payload.chunk);
          if (message.type === 'DONE' || message.type === 'ERROR') result = message;
          if (message.type === 'METRICS') resolveSample({ mode, count, economyMode: protocol.economyMode, protocolBytes: Buffer.byteLength(JSON.stringify(protocol)),
            snapshotBytes: Buffer.byteLength(before), postMessageMs, firstProgressMs: firstProgressMs ?? null,
            executionMs: message.executionMs, elapsedMs: performance.now() - sentAt, maxRssKiB: message.maxRssKiB,
            outcome: result?.type, error: result?.payload?.message ?? null, nextGameDay: result?.payload?.result?.nextState?.gameDay ?? null });
        });
      });
      await worker.terminate();
      if (before !== JSON.stringify(snapshot)) throw new Error('Worker mutated source snapshot');
      if (sample.outcome !== 'DONE') throw new Error(JSON.stringify(sample));
      if(archive) {
        const candidate=result.payload.result.nextState;
        let start=performance.now();candidate.battedBallReceipt=await archive.seal(result.payload.result.archiveRun);sample.historySealMs=performance.now()-start;
        let current={world:snapshot,sessionToken:1,progressToken:1};
        const expected={saveId:snapshot.saveId,epoch:snapshot.contractEconomy.epoch,baseRevision:snapshot.contractEconomy.revision,sessionToken:1,progressToken:1};
        start=performance.now();const committed=await commitEconomyCandidate(candidate,expected,{readCurrent:()=>current,
          adopt:async(world,ack,canAdopt)=>{if(!canAdopt())return false;current={...current,world,progressToken:2};return true;}});
        sample.formalSaveMs=performance.now()-start;if(!committed.ok)throw Error(JSON.stringify(committed));
        archive.adopt();start=performance.now();await flushBattedBallReceipts(candidate.battedBallReceipt);sample.historyProjectionMs=performance.now()-start;
        sample.rootBytes=Buffer.byteLength(rows.get('baseball_manager_v1'));sample.localStorageBytes=[...rows.values()].reduce((n,v)=>n+Buffer.byteLength(v),0);
        const dbNames=await indexedDB.databases();let bytes=0;
        for(const {name} of dbNames){const db=await new Promise((resolve,reject)=>{const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=reject;});
          for(const store of db.objectStoreNames){const values=await new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=reject;});bytes+=Buffer.byteLength(JSON.stringify(values));}db.close();}
        sample.indexedDbLogicalValueBytes=bytes;sample.memory=process.memoryUsage();
      }
      report.samples.push(sample);
    }
    writeFileSync(`${out}/performance.json`, JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally { await vite.close(); }
}

function protocolAnnual(snapshot){return snapshot.contractEconomy?.mode==='annual';}
