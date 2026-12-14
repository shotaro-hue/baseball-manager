import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { annualGameRequest, produceAnnualGames } from '../annualGameProgress';
import * as playerRules from '../player';
import { BatchResultScreen } from '../../components/BatchResult';

let world;
beforeAll(() => { world = initialWorld(20261129); });
afterEach(() => vi.restoreAllMocks());
const play = (w, count) => produceAnnualGames({ snapshot: w, request: annualGameRequest(w, count), archiveRunId: 'summary' });
const html = r => renderToStaticMarkup(React.createElement(BatchResultScreen, {
  results: r.batchResults, batchMeta: r.batchMeta, myTeam: r.nextState.teams[0], isBatchProcessing: false,
}));

describe('deterministic five-game period', () => {
  let batch, rounds, single, player;
  beforeAll(() => {
    player = world.teams[0].players.find(p => !p.isPitcher);
    // Use the real lifecycle update: the injected one-day injury heals before
    // the fifth game. Alerts must come from events, not final injured players.
    vi.spyOn(playerRules, 'checkForInjuries').mockImplementation(players => {
      const p = players.find(p => p.id === player.id);
      return p?.eligibility?.fa.season.processedDays.at(-1) === 2
        ? [{ id: p.id, type: '回帰テスト負傷', days: 1, part: 'leg' }] : [];
    });
  });
  beforeAll(() => { batch = play(world, 5); });
  beforeAll(() => {
    rounds = []; single = world;
    for (let i = 0; i < 5; i++) { const r = play(single, 1); rounds.push(r); single = r.nextState; }
  });
  it('retains a second-game injury through an injury-free fifth game and renders it', () => {
    expect(rounds.map(r => r.batchMeta.injuries.length)).toEqual([0, 1, 0, 0, 0]);
    expect(batch.batchMeta.injuries).toEqual(rounds.flatMap(r => r.batchMeta.injuries));
    expect(batch.batchMeta.injuries[0].name).toBe(player.name);
    expect(html(batch)).toContain('回帰テスト負傷');
    expect(html(batch)).not.toContain('負傷なし');
    expect(batch.nextState.teams).toEqual(single.teams);
    for (const key of ['gameResultsMap', 'allTeamResultsMap', 'allTeamBoxScoresMap', 'farmCompetition', 'news', 'mailbox'])
      expect(batch.nextState[key], key).toEqual(single[key]);
    expect(batch.batchMeta).toMatchObject({ beforeRank: rounds[0].batchMeta.beforeRank,
    afterRank: rounds[4].batchMeta.afterRank, beforeRecord: rounds[0].batchMeta.beforeRecord, afterRecord: rounds[4].batchMeta.afterRecord });
    // Preserve chronological CPU pairing order, qualifying rule and first-eight cap.
    const highlights = rounds.flatMap(r => r.batchMeta.cpuHighlights);
    expect(highlights.length).toBeGreaterThan(8);
    expect(batch.batchMeta.cpuHighlights).toEqual(highlights.slice(0, 8));
    expect(batch.batchMeta.cpuHighlights.every(h => Math.abs(h.homeScore - h.awayScore) === 1 || Math.abs(h.homeScore - h.awayScore) >= 4)).toBe(true);
  });
});

it('renders no injuries only when the entire completed period has no injury', () => {
  vi.spyOn(playerRules, 'checkForInjuries').mockReturnValue([]);
  const r = play(world, 5);
  expect(r.batchMeta.injuries).toEqual([]);
  expect(html(r)).toContain('負傷なし');
});

import * as scheduleRules from '../scheduleGen';
import { economyClockFor } from '../economyCalendar';
import { renewalRequest, reduceRenewalRequest } from '../renewalDecisions';

it('aggregates only completed games when the safe schedule ceiling stops a season request', () => {
  vi.spyOn(playerRules, 'checkForInjuries').mockReturnValue([]);
  vi.spyOn(scheduleRules, 'calcAllStarTriggerDay').mockReturnValue(4);
  const w = structuredClone(world);
  w.schedule[4].date = { month: 7, day: 13 };
  w.schedule[5].date = { month: 7, day: 18 };
  const r = play(w, 143);
  expect(r.gameProgress).toEqual({ requestedCount: 143, executableCount: 4, completedCount: 4, stopReason: 'all-star' });
  expect(r.stoppedAtBoundary).toBe(true);
  expect(r.batchResults.map(g => g.gameNo)).toEqual([1, 2, 3, 4]);
  const a = play(w, 2), b = play(a.nextState, 2);
  expect(r.nextState.allStarDone).toBe(true);
  expect(r.batchMeta.specialSchedule.dates).toEqual(['2026-07-15','2026-07-16']);
  expect(r.batchMeta.injuries).toEqual([...a.batchMeta.injuries, ...b.batchMeta.injuries]);
  expect(r.batchMeta.cpuHighlights).toEqual([...a.batchMeta.cpuHighlights, ...b.batchMeta.cpuHighlights].slice(0, 8));
  expect(r.nextState.teams).toEqual(b.nextState.teams);
});

it('executes the final regular game and saves a dated postseason plan', () => {
  // Synthetic progress fixture isolates the final-round boundary; real-roster
  // opening/candidate and save equivalence are covered separately above.
  const w = structuredClone(world);
  w.allStarDone = true; w.gameDay = 141;
  w.teams.forEach(t => { t.wins = 140; t.losses = 0; t.draws = 0; });
  delete w.farmCompetition; delete w.farmCompetitionVersion;
  w.contractEconomy.clock = economyClockFor({ season: w.year, phase: 'season', schedule: w.schedule, gameDay: w.gameDay });
  const r = play(w, 5);
  expect(r.gameProgress).toEqual({ requestedCount: 5, executableCount: 3, completedCount: 3, stopReason: 'regular-season-complete' });
  expect(r.nextState.gameDay).toBe(144);
  expect(r.nextState.gameResultsMap[143]).toBeTruthy();
  expect(r.nextState.offseasonPlan.playoff.calendar.progression).toBe('date');
});

it('stops on a delivered contract reply, preserving only the completed period', () => {
  vi.spyOn(playerRules, 'checkForInjuries').mockReturnValue([]);
  const p = world.teams[0].players[0];
  const offered = reduceRenewalRequest(world, renewalRequest(world, { type: 'offer', playerId: p.id, salary: p.salary, years: 1 }));
  expect(offered.ok, offered.error).toBe(true);
  const r = play(offered.world, 5);
  expect(r.gameProgress.stopReason).toBe('decision');
  expect(r.gameProgress.completedCount).toBeLessThan(5);
  expect(r.batchResults).toHaveLength(r.gameProgress.completedCount);
  expect(r.nextState.contractEconomy.decisions[0].status).not.toBe('pending');
  expect(r.batchMeta.afterRecord.w + r.batchMeta.afterRecord.l + r.batchMeta.afterRecord.d).toBe(r.gameProgress.completedCount);
});
