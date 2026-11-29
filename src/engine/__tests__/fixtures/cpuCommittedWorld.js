import { createAnnualNewGameWorld, fromAnnualState, reduceEconomyCommand, toAnnualState } from '../../contractEconomy';
import { createSeasonContract } from '../../seasonContract';
import { prepareEconomyMigration } from '../../economyMigration';
import { ensureDraftEvaluation } from '../../draftReports';
import { quoteAnnualSpendingPlan } from '../../annualSpending';
import { economyPolicy } from './economyWorld';
import { renewalFixture } from './renewalWorld';

const attributes = value => Object.fromEntries(['contact','power','eye','speed','defense','catching','arm'].map(k => [k,value]));
const player = (id, value = 65, extra = {}) => ({ id, name: String(id), age: 29, pos: '一塁手', isPitcher: false,
  potential: 70, salary: 500, contractYearsLeft: 2, stats: { PA: 100 }, batting: attributes(value), ...extra });
const positions = ['捕手','捕手','捕手','捕手','捕手','捕手','一塁手','二塁手','三塁手','遊撃手','左翼手','中堅手','右翼手'];
const advance = (world, transaction) => {
  const result = reduceEconomyCommand(world, { saveId: world.saveId, epoch: world.contractEconomy.epoch,
    baseRevision: world.contractEconomy.revision, transaction });
  if (!result.ok) throw Error(result.error);
  return result.world;
};
export function acceptCpuFuture(world, teamId, playerId) {
  const p = world.teams.find(t => t.id === teamId).players.concat(world.teams.find(t => t.id === teamId).farm).find(p => p.id === playerId);
  const proposalId = `saved-proposal-${playerId}`;
  const proposal = { id: proposalId, type: 'sign', teamId, effectiveDate: `${world.year+1}-02-01`,
    contract: createSeasonContract({ contractId: `saved-contract-${playerId}`, playerId, signedSeason: world.year,
      agreementPhase: 'offseason', purpose: 'renewal', termYears: 1, annualSalaryManYen: p.salary,
      guaranteed: true, registrationType: 'controlled' }) };
  const offered = advance(world, { id: `saved-offer-${playerId}`, type: 'offer-renewal', contractId: p.contractId, proposal });
  return advance(offered, { id: `saved-answer-${playerId}`, type: 'accept-renewal', proposalId, contractId: p.contractId });
}
export const allContinuingCpuWorld = () => acceptCpuFuture(renewalFixture({ phase: 'offseason', date: '2026-12-01' }), 1, 'b');

export function committedPlanningWorld({ peer = false, legacy = false, tightBudget = false, depthCase = false } = {}) {
  const club = id => {
    const list = Array.from({ length: 65 }, (_, i) => i < 32
      ? player(`${id}-pitcher-${i}`, 65, { contractYearsLeft: 3, isPitcher: true, pos: i < 14 ? '先発' : i < 28 ? '中継ぎ' : '抑え',
        subtype: i < 14 ? '先発' : i < 28 ? '中継ぎ' : '抑え', pitching: Object.fromEntries(['velocity','control','breaking','stamina'].map(k => [k,65])), stats: { BF: 100 } })
      : player(`${id}-batter-${i}`, 65, { contractYearsLeft: 3, pos: positions[(i-32)%positions.length] }));
    list[list.length-1] = player(`weak-${id}`, 35, { contractYearsLeft: 2, age: 31, potential: 40, stats: { PA: 0 } });
    if (depthCase && id === 1) list[51] = player('uncommitted-weak',25,{ contractYearsLeft: 2, age: 31, potential: 30, stats: { PA: 0 } });
    if (id === 1) list[0] = { ...list[0], contractYearsLeft: 2 };
    return { id, name: `CPU ${id}`, players: list.slice(0,28), farm: list.slice(28), wins: 60+id, losses: 70, city: '東京', league: 'セ', lineup: [] };
  };
  const teams = [{ id: 0, name: 'Human', players: [player('human',65,{ contractYearsLeft: 3 })], farm: [] }, club(1), ...(peer ? [club(2)] : [])];
  // Empty clubs keep the real legacy migration's twelve-team input contract.
  while (teams.length < 12) teams.push({ id: teams.length, name: `Club ${teams.length}`, players: [], farm: [], wins: 70, losses: 70, league: 'セ' });
  let world = createAnnualNewGameWorld({ teams, faPool: [], myId: 0, saveId: 'committed-planning', season: 2025,
    policy: economyPolicy(teams,2025,1000000), randomRoot: { algorithmVersion: 1, seed: 'committed-planning' } });
  world.year = 2026; world.contractEconomy.cycle.season = 2026;
  world.contractEconomy.clock = { season: 2026, phase: 'offseason', date: '2026-12-01', offseasonTurn: 0 };
  world.contractEconomy.engine.spending.budgetSeason = 2027;
  for (const rows of [world.contractEconomy.engine.spending.authorizations,world.contractEconomy.budgetPolicies,world.contractEconomy.engine.rosterRequirements])
    for (const season of [2033,2034]) rows.push(...rows.filter(r => r.season === 2032).map(r => ({ ...r,season })));
  world = fromAnnualState(world,toAnnualState(world));
  if (legacy) {
    const source = structuredClone(world); delete source.contractEconomy;
    source.phase = 'postseason'; source.offseasonPlan = null;
    const migration = prepareEconomyMigration(source, { season: 2026, stage: 'unstarted-offseason', legacyOffseasonStarted: false });
    if (!migration.ok) throw Error(JSON.stringify(migration.issues));
    world.contractEconomy.engine.spending.ledger = migration.candidate.ledger;
    world.contractEconomy.legacyEvidence.contracts = migration.candidate.ledger.records;
    delete world.contractEconomy.faExerciseBirth; delete world.contractEconomy.engine.faExerciseOrigins;
  }
  world = fromAnnualState(world,toAnnualState(world));
  world = acceptCpuFuture(world,1,'weak-1');
  if (tightBudget) {
    const row = quoteAnnualSpendingPlan(toAnnualState(world).spending).find(r => r.teamId === 1 && r.season === 2027);
    const approved = row.approvedManYen-row.remainingManYen+50000;
    for (const rows of [world.contractEconomy.engine.spending.authorizations,world.contractEconomy.budgetPolicies])
      rows.find(a => a.teamId === 1 && a.season === 2027).approvedManYen = approved;
    world = fromAnnualState(world,toAnnualState(world));
  }
  const pool = [player('upgrade',60,{ age: 18, potential: 85, contractYearsLeft: 1, salary: 50000 })];
  const evaluation = ensureDraftEvaluation({ teams: world.teams, pool, year: 2026, myId: 0 });
  for (const rows of [evaluation.public,...Object.values(evaluation.teams)]) for (const r of Object.values(rows)) {
    r.current = 85; r.future = 90; r.value = 86.75;
  }
  world.offseasonPlan = { year: 2026, draftPool: pool, draftEvaluation: evaluation };
  return world;
}
