// Validation orchestration only. No alternate game/finance/transition rules.
import { createFarmRng } from '../../src/engine/farmSchedule';
import { createInitialTeams } from '../../src/engine/bootstrapTeams';
import { forecastInitialAnnualBudget, OPERATING_SURPLUS_BUDGET_SETTINGS } from '../../src/engine/annualBudgetForecast';
import { createAnnualNewGameWorld, toAnnualState, fromAnnualState, reduceEconomyCommand } from '../../src/engine/contractEconomy';
import { SEASON_PARAMS, getDefaultParams } from '../../src/data/scheduleParams';
import { generateSeasonSchedule, calcAllStarTriggerDay } from '../../src/engine/scheduleGen';
import { createFarmCompetition } from '../../src/engine/farmRecords';
import { simulateSeasonBatch } from '../../src/workers/seasonBatchCore';
import { initPlayoff, encodePlayoff, postseasonClosingDate } from '../../src/engine/playoff';
import { simulateNextPlayoffGame } from '../../src/engine/playoffGame';
import { standingsContext } from '../../src/engine/standings';
import { economyClockFor } from '../../src/engine/economyCalendar';
import { mergeTeamResultMaps } from '../../src/engine/matchHistory';
import { openOffseasonRequest, reduceOpenOffseasonRequest } from '../../src/engine/annualOpenOffseason';
import { yearEndRetirementCandidates, yearEndRetirementsId } from '../../src/engine/annualYearEndRetirements';
import { yearEndGrowthId, growthPlayerIds } from '../../src/engine/annualYearEndGrowth';
import { offseasonPostingRequest, reduceOffseasonPostingRequest } from '../../src/engine/humanPosting';
import { cpuContractsRequest } from '../../src/engine/annualCpuContracts';
import { advanceOffseasonTurn, offseasonTurnRequest } from '../../src/engine/economyDecisions';

export const MARKET_TURN_LIMIT = 37;
export const MARKET_SAVE_TURNS = [1, 2, 3, 4, 37];
export const OFFSEASON_STAGES = ['open-budget', 'retired', 'demands', 'posted', 'cpu-contracts-and-market',
  ...Array.from({ length: MARKET_TURN_LIMIT }, (_, i) => `market-turn-${i + 1}`)];
export function marketStageTurn(stage) {
  const match = /^market-turn-([1-9]\d*)$/.exec(stage);
  return match && Number(match[1]) <= MARKET_TURN_LIMIT ? Number(match[1]) : null;
}
export function shouldPersistStage(stage, stopAfter) {
  const turn = marketStageTurn(stage);
  return turn === null || MARKET_SAVE_TURNS.includes(turn) || stage === stopAfter;
}

export const HUMAN_POLICY = { roster: 'FULL (validation only)', retirement: 'accept all candidates',
  posting: 'leave pending human decisions untouched', renewal: 'manual, not automated' };
export function seeded(seed, stage, operation) {
  const old = Math.random;
  Math.random = createFarmRng(stage === 'initial' ? ['cpu-reinforcement', seed] : ['annual-played-v1', seed, stage]);
  try { return operation(); } finally { Math.random = old; }
}
export function initialWorld(seed, { preseason = false } = {}) {
  return seeded(seed, 'initial', () => {
    const teams = createInitialTeams();
    const initial = forecastInitialAnnualBudget(teams, 2026, { ...OPERATING_SURPLUS_BUDGET_SETTINGS,
      supports: teams.map(t => ({ teamId: t.id, supportManYen: 0 })) });
    let w = createAnnualNewGameWorld({ teams, faPool: [], myId: 0, saveId: 'budget-forecast', season: 2026,
      policy: initial.quote, randomRoot: { algorithmVersion: 1, seed: 'budget-forecast' } });
    w.schedule = generateSeasonSchedule(w.year, w.teams);
    w.farmCompetition = createFarmCompetition({ teams: w.teams, year: w.year, saveId: w.saveId });
    w.farmCompetitionVersion = 1;
    w.seasonHistory = { awards: [], records: {}, hallOfFame: [], championships: [], standingsHistory: [], transfers: [] };
    w.allStarTriggerDay = calcAllStarTriggerDay(w.schedule, (SEASON_PARAMS[w.year] ?? getDefaultParams(w.year)).allStarSkipDates);
    w.gameResultsMap = {}; w.allTeamResultsMap = {}; w.allTeamBoxScoresMap = {};
    w.contractEconomy.clock = economyClockFor({ season: w.year, phase: preseason ? 'preseason' : 'season', schedule: w.schedule, gameDay: 1 });
    w.contractEconomy.cycle.stage = preseason ? 'new-season' : 'playing';
    w = fromAnnualState(w, toAnnualState(w));
    return w;
  });
}
export function playChunk(w, seed, count = 11) {
  return seeded(seed, ['regular', w.gameDay], () => {
    const r = simulateSeasonBatch({ snapshot: w, count, autoManageMyTeam: true });
    let next = { ...r.nextState, gameResultsMap: { ...w.gameResultsMap, ...r.gameResultsMapPatch },
      allTeamResultsMap: mergeTeamResultMaps(w.allTeamResultsMap, r.allTeamResultsPatch),
      allTeamBoxScoresMap: mergeTeamResultMaps(w.allTeamBoxScoresMap, r.allTeamBoxScoresPatch) };
    const e = structuredClone(next.contractEconomy);
    next.contractEconomy = e;
    if (r.shouldEnterPlayoff) {
      // No valid annual clock exists for unfinished day144. Complete the real
      // playoff before publishing this last batch; never substitute July144.
      let p = initPlayoff(next.teams, { year: w.year, schedule: w.schedule,
        ...standingsContext(next.seasonHistory, next.allTeamResultsMap, next.year) });
      while (!p.champion) {
        const result = simulateNextPlayoffGame(p, next.teams, w.year);
        p = result.playoff; next.teams = result.teams;
      }
      // Same championship observation consumed by annual growth as the UI finish route.
      const jp = p.jpSeries;
      next.seasonHistory = { ...next.seasonHistory, championships: [...next.seasonHistory.championships, {
        year: w.year, championId: p.champion.id, championName: p.champion.name,
        opponent: jp.teams.find(t => t.id !== p.champion.id).name, seriesResult: `${jp.wins[0]}-${jp.wins[1]}` }] };
      next.offseasonPlan = { version: 1, year: w.year, myId: w.myId, stage: 'postseason',
        resumeScreen: 'retire_phase', playoff: encodePlayoff(p) };
      e.cycle = { ...e.cycle, stage: 'postseason' };
      e.clock = { season: w.year, phase: 'season', offseasonTurn: 0,
        date: postseasonClosingDate(p, { year: w.year, teams: next.teams, schedule: w.schedule }) };
    } else e.clock = economyClockFor({ season: w.year, phase: 'season', schedule: w.schedule, gameDay: next.gameDay });
    e.revision++;
    return fromAnnualState(next, toAnnualState(next));
  });
}
const wrap = (w, transaction) => ({ saveId: w.saveId, epoch: w.contractEconomy.epoch,
  baseRevision: w.contractEconomy.revision, transaction });
export function nextOffseason(w, stage) {
  if (stage === 'open-budget') {
    const command = openOffseasonRequest(w);
    return { command, reduce: reduceOpenOffseasonRequest };
  }
  if (stage === 'retired') return { reduce: reduceEconomyCommand, command: wrap(w, {
    id: yearEndRetirementsId(w.year), type: 'prepare-year-end-retirements', humanTeamId: w.myId,
    decisions: yearEndRetirementCandidates(toAnnualState(w), w.myId).filter(p => p.teamId === w.myId)
      .map(p => ({ playerId: p.playerId, choice: 'accept' })) }) };
  if (stage === 'demands') return { reduce: reduceEconomyCommand, command: wrap(w, {
    id: yearEndGrowthId(w.year), type: 'prepare-year-end-growth', playerIds: growthPlayerIds(toAnnualState(w)) }) };
  if (stage === 'posted') return { reduce: reduceOffseasonPostingRequest, command: offseasonPostingRequest(w) };
  if (stage === 'cpu-contracts-and-market') return { reduce: reduceEconomyCommand, command: cpuContractsRequest(w) };
  const turn = marketStageTurn(stage);
  if (turn !== null) {
    if (w.contractEconomy.clock.offseasonTurn + 1 !== turn) throw Error(`market stage must be the next turn:${stage}`);
    return { reduce: advanceOffseasonTurn, command: offseasonTurnRequest(w) };
  }
  throw Error(`unknown stage ${stage}`);
}
