// Summarize benchmark-phase2a records. Never accept source/result mismatches.
import { readFile, readdir, writeFile } from 'node:fs/promises';
const [dir, output] = process.argv.slice(2);
if (!dir || !output) throw Error('RESULT_DIR OUTPUT required');
const files = (await readdir(dir)).filter(p => p.endsWith('.json'));
const records = await Promise.all(files.map(async file => ({ file, ...JSON.parse(await readFile(`${dir}/${file}`, 'utf8')) })));
const groups = new Map();
for (const r of records) {
  const key = r.file.replace(/^(before|after)-/, '').replace(/-\d+\.json$/, '');
  const g = groups.get(key) ?? { before: [], after: [] };
  g[r.file.startsWith('before-') ? 'before' : 'after'].push(r); groups.set(key, g);
}
const median = a => { const s = [...a].sort((a, b) => a - b); return (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2; };
const stats = a => ({ samples: a, median: median(a), min: Math.min(...a), max: Math.max(...a) });
const result = {};
for (const [key, g] of groups) {
  if (!g.before.length || g.before.length !== g.after.length) throw Error('missing comparison ' + key);
  const all = [...g.before, ...g.after];
  const resultField = all[0].operation === 'save' ? 'roundTripHash'
    : all[0].operationResultSha256 ? 'operationResultSha256' : 'resultSha256';
  for (const field of ['sourceSha256', resultField, ...(all[0].encodedSha256 ? ['encodedSha256'] : [])]) {
    if (!all[0][field] || all.some(r => r[field] !== all[0][field])) throw Error(`${key} mismatch ${field}`);
  }
  const pair = {};
  for (const mode of ['before', 'after']) pair[mode] = {
    ms: stats(g[mode].flatMap(r => r.samplesMs)), maxRSSKiB: stats(g[mode].map(r => r.maxRSSKiB)),
    ...(all[0].operation === 'save' ? { loadMs: stats(g[mode].flatMap(r => r.loadMs)),
      stores: g[mode][0].stores, localStorageUtf16Bytes: g[mode][0].localStorageUtf16Bytes } : {}),
  };
  result[key] = { sourceSha256: all[0].sourceSha256, sourceBytes: all[0].sourceBytes, ledgerRecords: all[0].ledgerRecords,
    decisions: all[0].decisions, resultSha256: all[0][resultField],
    ...pair, timeReductionPercent: 100 * (1 - pair.after.ms.median / pair.before.ms.median) };
}
await writeFile(output, JSON.stringify({ scope: 'Node isolated-process comparisons; see the validation README for generated/played/synthetic input scope and device limits', records, comparisons: result }, null, 2) + '\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(result).map(([k, v]) => [k, {
  beforeMs: v.before.ms.median, afterMs: v.after.ms.median, reductionPercent: v.timeReductionPercent,
  beforeRSSKiB: v.before.maxRSSKiB.max, afterRSSKiB: v.after.maxRSSKiB.max,
}]))));
