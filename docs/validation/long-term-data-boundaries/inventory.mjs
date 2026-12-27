// Additional field-level classification of the recovered input, not profiling.
// node docs/validation/long-term-data-boundaries/inventory.mjs INPUT OUTPUT
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const [input, output] = process.argv.slice(2);
const source = await readFile(input, 'utf8'), w = JSON.parse(source);
const bytes = v => Buffer.byteLength(JSON.stringify(v));
const fields = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, bytes(x)]));
const players = w.teams.flatMap(t => [...t.players, ...t.farm]);
const inventory = {
  note: 'Recovered CI847 input only. Raw JSON UTF-8 bytes; overlapping subgroups, not additive. No multiyear per-field measurements.',
  sourceSha256: createHash('sha256').update(source).digest('hex'), groups: fields(w), players: players.length,
  playerFields: Object.fromEntries(['stats', 'playoffStats', 'careerLog', 'recentCareerLog', 'careerLogSummary']
    .map(k => [k, bytes(players.map(p => p[k] ?? null))])),
  statsFields: Object.fromEntries([...new Set(players.flatMap(p => Object.keys(p.stats ?? {})))]
    .map(k => [k, bytes(players.map(p => p.stats?.[k] ?? null))])),
  economyFields: fields(w.contractEconomy), engineFields: fields(w.contractEconomy.engine),
  spendingFields: fields(w.contractEconomy.engine.spending),
  historyRows: w.teams.reduce((n, t) => n + (t.history ?? []).length, 0),
};
await writeFile(output, JSON.stringify(inventory, null, 2) + '\n');
