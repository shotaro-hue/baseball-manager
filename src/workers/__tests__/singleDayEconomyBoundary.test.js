import { expect, it, vi } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { simulateSingleDay } from '../singleDayCore';

it('rejects a real annual world before single-day legacy game, finance or trade processing', () => {
  const world = initialWorld(20261129);
  const before = structuredClone(world);
  const progress = vi.fn(), archive = vi.fn();
  const matchup = world.schedule[world.gameDay].matchups.find(m => m.homeId === world.myId || m.awayId === world.myId);
  const isHome = matchup.homeId === world.myId;
  expect(() => simulateSingleDay({ snapshot: world,
    gameContext: { selectedOpponentId: isHome ? matchup.awayId : matchup.homeId, isHome, useDh: true },
    onProgress: progress, onArchiveChunk: archive,
  })).toThrow(/新契約制度.*通常試合/);
  expect(world).toEqual(before);
  expect(progress).not.toHaveBeenCalled();
  expect(archive).not.toHaveBeenCalled();
});

it.each([null, { schemaVersion: 2, mode: 'annual' }, { schemaVersion: 1, mode: 'annual' }])(
  'rejects an unknown or incomplete contract engine before checking matchups (%j)', contractEconomy => {
    expect(() => simulateSingleDay({ snapshot: { contractEconomy } })).toThrow(/契約|制度|world/);
  });
