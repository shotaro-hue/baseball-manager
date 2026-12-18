// Resource fixtures only. These are not played seasons or GM decisions.
import { initialWorld } from '../annual-played/path';
import { fromAnnualState, toAnnualState } from '../../src/engine/contractEconomy';
import { createSeasonContract } from '../../src/engine/seasonContract';
import { renewalRequest, reduceRenewalRequest } from '../../src/engine/renewalDecisions';
import { calcPlayerDemand } from '../../src/engine/contract';
import { forecastNextAnnualBudget } from '../../src/engine/annualBudgetForecast';

export function resourceWorld(years = 1) {
  if (![1, 3, 5, 10].includes(years)) throw Error('unsupported history size');
  let world = initialWorld(20261129);
  const nextBudget = forecastNextAnnualBudget(world).quote;
  for (const key of ['authorizations', 'rosterRequirements', 'budgetPolicies']) {
    const owner = key === 'authorizations' ? world.contractEconomy.engine.spending
      : key === 'rosterRequirements' ? world.contractEconomy.engine : world.contractEconomy;
    owner[key] = [...owner[key].filter(r => r.season === 2026), ...nextBudget[key]];
  }
  world.contractEconomy.engine.spending.budgetSeason = 2027;
  // Earlier explicit annual saves permit a winter without native receipts.
  // Keep real generated players/terms/budgets, but do not claim a played year.
  world.contractEconomy.clock = { season: 2026, phase: 'offseason', date: '2026-12-01', offseasonTurn: 0 };
  const ledger = world.contractEconomy.engine.spending.ledger;
  const past = [];
  for (let offset = 1; offset < years; offset++) for (const record of ledger.records) {
    const season = 2026 - offset, id = JSON.stringify(['resource-history', season, record.actionId]);
    past.push({ actionId: id, initialTeamId: record.initialTeamId, effectiveDate: `${season}-02-01`, changes: [],
      contract: createSeasonContract({ contractId: id, playerId: record.contract.playerId, signedSeason: season,
        agreementPhase: 'preseason', purpose: 'acquisition', termYears: 1,
        annualSalaryManYen: record.contract.annualSalaryManYen, guaranteed: true,
        registrationType: record.contract.registrationType }) });
  }
  ledger.records = [...past, ...ledger.records];
  // Match the existing career-generation benchmark: fixed per-player stats
  // expansion. Preserve original careers and avoid duplicate year keys.
  for (const team of world.teams) for (const p of [...team.players, ...team.farm]) {
    p.careerLog = [...(p.careerLog ?? []).map(row => ({ ...row, year: row.year - (years - 1) })), ...Array.from({ length: years - 1 }, (_, i) => ({
      year: 2026 - (years - 1) + i, teamId: team.id, teamName: team.name, stats: structuredClone(p.stats),
      playoffStats: structuredClone(p.playoffStats),
    }))];
  }
  world = fromAnnualState(world, toAnnualState(world));
  return world;
}

export function replyWorld(world = resourceWorld(), limit = 12) {
  const team = world.teams.find(t => t.id === world.myId);
  const expiring = new Set(world.contractEconomy.engine.spending.ledger.records
    .filter(r => r.contract.endSeason === world.year).map(r => r.contract.playerId));
  for (const player of [...team.players, ...team.farm].filter(p => expiring.has(p.id)).slice(0, limit)) {
    const demand = calcPlayerDemand(player, { year: world.year, team, teams: world.teams });
    const result = reduceRenewalRequest(world, renewalRequest(world, {
      type: 'offer', playerId: player.id, salary: demand.demandSalary, years: 1,
    }));
    if (!result.ok) throw Error(result.error);
    world = result.world;
  }
  world.contractEconomy.clock.offseasonTurn = Math.max(...world.contractEconomy.decisions.map(d => d.dueTurn)) - 1;
  return world;
}
