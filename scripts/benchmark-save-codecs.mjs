// Same generated/earned world per isolated checkout process; no save publication.
// node scripts/benchmark-save-codecs.mjs ROOT canonical|base64|root INPUT OUTPUT
import { createServer } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [root, operation, input, output] = process.argv.slice(2);
if (!root || !['canonical', 'base64', 'root'].includes(operation) || !input || !output) throw Error('ROOT OP INPUT OUTPUT required');
const hash = data => createHash('sha256').update(data).digest('hex');
const vite = await createServer({ root, configFile: false, optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, watch: null }, logLevel: 'error', plugins: [{ name: 'benchmark-only',
    configureServer(server) { server.ws.listen = () => {}; },
    transform(code, id) {
      // Expose the unchanged private baseline function only in this benchmark.
      if (id.endsWith('/saveload.js') && !code.includes('export const canonicalEconomy')) return code + '\nexport { canonicalEconomy };';
    } }] });
try {
  const source = await readFile(input, 'utf8');
  const result = { root, operation, node: process.version, sourceSha256: hash(source), sourceBytes: Buffer.byteLength(source), samplesMs: [] };
  let run, expected;
  if (operation === 'canonical') {
    const world = JSON.parse(source), { canonicalEconomy } = await vite.ssrLoadModule('/src/engine/saveload.js');
    expected = JSON.stringify(world, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
    run = () => canonicalEconomy(world);
    result.codeSha256 = hash(await readFile(`${root}/src/engine/saveload.js`));
  } else {
    const codec = await vite.ssrLoadModule('/src/engine/saveRootBodies.js');
    const raw = await codec.compressRootJson(source);
    if (!raw.startsWith('gzip-json-v1:')) throw Error('gzip required for this scenario');
    result.encodedSha256 = hash(raw);
    result.encodedBytes = Buffer.byteLength(raw);
    if (operation === 'root') { expected = source; run = () => codec.decodeRootJson(raw); }
    else {
      const payload = raw.slice(raw.indexOf('|') + 1);
      expected = Uint8Array.from(atob(payload), c => c.charCodeAt(0));
      run = codec.decodeSaveBase64 ? () => codec.decodeSaveBase64(payload)
        : () => Uint8Array.from(atob(payload), c => c.charCodeAt(0));
    }
    result.codeSha256 = hash(await readFile(`${root}/src/engine/saveRootBodies.js`));
  }
  result.resultSha256 = hash(expected);
  for (let i = 0; i < 6; i++) {
    const start = performance.now(), actual = await run();
    result.samplesMs.push(performance.now() - start);
    if (hash(actual) !== result.resultSha256) throw Error('non-repeatable/mismatched result');
  }
  result.maxRSSKiB = process.resourceUsage().maxRSS;
  await writeFile(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify(result));
} finally { await vite.close(); }
