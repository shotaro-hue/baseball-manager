import { it, expect, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { initialWorld, playChunk } from './path';
import { saveGame, loadGame } from '../../src/engine/saveload';
import { economyClockFor } from '../../src/engine/economyCalendar';
import { fingerprintWorld, assertSameWorld } from './worldComparison';
import { toAnnualState } from '../../src/engine/contractEconomy';

it('real played rounds resume deterministically after cold save and reject replaying a recorded round', async () => {
  const rows = new Map();
  const storage = () => vi.stubGlobal('localStorage', { getItem: k => rows.get(k) ?? null,
    setItem: (k,v) => rows.set(k,String(v)), removeItem: k => rows.delete(k) });
  vi.stubGlobal('indexedDB', new IDBFactory()); storage();
  vi.stubGlobal('navigator', { locks: { request: (_k, op) => Promise.resolve().then(op) } });
  try {
    const w = initialWorld(20261129), before = JSON.stringify(w), first = playChunk(w, 20261129, 1);
    expect(JSON.stringify(w)).toBe(before);
    expect(first.gameDay).toBe(2);
    expect(first.teams.every(t => t.wins + t.losses + t.draws === 1)).toBe(true);
    expect(first.teams.every(t => t.clubFinance.postedRounds.length === 1)).toBe(true);
    expect(first.farmCompetition.nextRound).toBe(2);
    expect(first.contractEconomy.engine.spending.ledger).toEqual(w.contractEconomy.engine.spending.ledger);
    expect(first.contractEconomy.clock).toEqual(economyClockFor({ season: 2026, phase: 'season', schedule: w.schedule, gameDay: 2 }));
    expect(first.teams.flatMap(t => t.players).some(p => p.stats.PA > 0)).toBe(true);
    const expected = fingerprintWorld(first);
    expect((await saveGame(first, { skipCompression: true })).ok).toBe(true);
    storage(); const loaded = await loadGame(); toAnnualState(loaded);
    expect(() => assertSameWorld(expected, fingerprintWorld(loaded), 'actual-round-1')).not.toThrow();
    const direct = playChunk(first, 20261129, 1), resumed = playChunk(loaded, 20261129, 1);
    const view = w => ({ finance: w.teams.map(t => t.clubFinance),
      people: w.teams.map(t => [...t.players,...t.farm].map(p => [p.id,p.stats,p.condition,p.eligibility])),
      farm: w.farmCompetition, economy: w.contractEconomy, results: w.allTeamResultsMap });
    expect(view(resumed)).toEqual(view(direct));
    expect(fingerprintWorld(resumed).continuationHash).toBe(fingerprintWorld(direct).continuationHash);
    const corrupt = structuredClone(first); corrupt.gameResultsMap[2] = corrupt.gameResultsMap[1];
    expect(() => playChunk(corrupt, 20261129, 1)).toThrow(/日程/);
    expect(first.contractEconomy.cycle.stage).toBe('playing');
  } finally { vi.unstubAllGlobals(); }
});
