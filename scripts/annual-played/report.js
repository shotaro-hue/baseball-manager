import { toAnnualState } from '../../src/engine/contractEconomy';
import { quoteAnnualSpendingPlan } from '../../src/engine/annualSpending';
import { nextAnnualRosters } from '../../src/engine/annualNextRosters';
import { evaluateCpuReinforcements } from '../../src/engine/annualCpuReinforcement';
import { ownedDraftCurrent } from '../../src/engine/draftReports';
import { roleOf } from '../../src/engine/rosterPlanning';
import { isIkuseiPlayer } from '../../src/engine/rosterCapacity';
import { validateTeamRoster, applyManagementPolicy, ROSTER_AUTOMATION_MODES } from '../../src/engine/rosterAutomation';
import { selectFarmTeam } from '../../src/engine/farmSelection';
import { getFaProgress } from '../../src/engine/contract';
const all = t => [...t.players, ...t.farm];
const sum = v => Object.values(v).reduce((a, b) => a + b, 0);
const distribution = (players, f) => players.reduce((a, p) => { const k = f(p); a[k] = (a[k] ?? 0) + 1; return a; }, {});
const marketKinds = ['cpu-acquisition', 'human-acquisition'];
const outcomeCounts = offers => Object.fromEntries(['pending', 'accepted', 'rejected', 'lost', 'invalidated', 'expired', 'cancelled', 'replaced']
  .map(status => [status, offers.filter(d => d.status === status).length]));
const salaryDistribution = contracts => {
  const salaries = contracts.map(c => c.annualSalaryManYen).sort((a, b) => a - b);
  return { count: salaries.length, minimumManYen: salaries[0] ?? null,
    medianManYen: salaries.length ? (salaries[Math.floor((salaries.length - 1) / 2)] + salaries[Math.floor(salaries.length / 2)]) / 2 : null,
    maximumManYen: salaries.at(-1) ?? null, totalAnnualManYen: salaries.reduce((a, b) => a + b, 0),
    termYears: distribution(contracts, c => c.termYears) };
};
export function marketActivity(s, decisions = []) {
  const proposals = new Map([...s.spending.reservations, ...s.spending.resolvedReservations]
    .filter(h => h.kind === 'offer').map(h => [h.proposal.id, h.proposal]));
  const offers = decisions.filter(d => marketKinds.includes(d.kind)).map(d => ({ ...d, proposal: proposals.get(d.proposalId) }));
  const bidders = new Map();
  for (const d of offers) {
    const key = JSON.stringify([d.playerId, d.proposal?.marketEntry?.id]);
    const row = bidders.get(key) ?? { playerId: d.playerId, teamIds: new Set() };
    row.teamIds.add(d.teamId); bidders.set(key, row);
  }
  const competition = [...bidders.values()].filter(r => r.teamIds.size > 1);
  const contracts = offers.filter(d => d.status === 'accepted').map(d => {
    const record = s.spending.ledger.records.find(r => r.actionId === d.proposalId);
    if (!record) throw Error(`market accepted contract missing:${d.proposalId}`);
    return { proposalId: d.proposalId, teamId: record.initialTeamId, ...record.contract, effectiveDate: record.effectiveDate };
  });
  const cpuContracts = s.transactions.filter(t => t.cpuContracts).flatMap(t => t.cpuContracts.rows);
  return { formalOffers: offers.length, outcomes: outcomeCounts(offers), competedPlayerIds: [...new Set(competition.map(r => r.playerId))], offers,
    supply: { remaining: s.faPool.length, remainingKinds: distribution(s.faPool, p => p.marketEntry?.kind ?? 'unrecorded'),
      cpuContractOutcomes: distribution(cpuContracts, r => r.outcome),
      cpuDepartures: cpuContracts.filter(r => !['renewed', 'continuing'].includes(r.outcome)) },
    teams: s.teams.map(t => {
      const own = offers.filter(d => d.teamId === t.id);
      return { teamId: t.id, formalOffers: own.length, outcomes: outcomeCounts(own),
        competedPlayerIds: competition.filter(r => r.teamIds.has(t.id)).map(r => r.playerId),
        contracts: contracts.filter(c => c.teamId === t.id),
        offerTerms: salaryDistribution(own.map(d => d.proposal.contract)),
        acceptedTerms: salaryDistribution(contracts.filter(c => c.teamId === t.id)),
        supplyOutcomes: distribution(cpuContracts.filter(r => r.teamId === t.id), r => r.outcome),
        pendingCompensations: (s.spending.faCompensations ?? []).filter(c => own.some(d => d.proposalId === c.proposalId) && c.resolution === 'pending') };
    }) };
}
export function rosterSummary(t, { includePlayers = true } = {}) {
  const players = all(t), controlled = players.filter(p => !isIkuseiPlayer(p));
  // Read-only dry run of the current manager/selection, not a spring builder.
  const ready = applyManagementPolicy(structuredClone(t), { teams: [t], force: true, gameDay: 1,
    includeRosterChanges: true, automationMode: ROSTER_AUTOMATION_MODES.FULL });
  const farm = selectFarmTeam(ready, { round: 1 });
  return { controlled: controlled.length, development: players.length - controlled.length,
    roles: distribution(controlled, roleOf), activeRoles: distribution(t.players, roleOf), farmRoles: distribution(t.farm, roleOf),
    age: distribution(players, p => p.age < 25 ? '<25' : p.age < 30 ? '25-29' : p.age < 35 ? '30-34' : '35+'),
    foreign: controlled.filter(p => p.isForeign).length,
    ability50: controlled.filter(p => ownedDraftCurrent(p) >= 50).length,
    abilityMean: controlled.length ? controlled.reduce((n, p) => n + ownedDraftCurrent(p), 0) / controlled.length : null,
    potentialMean: players.length ? players.reduce((n, p) => n + (p.potential ?? 0), 0) / players.length : null,
    activeValidation: validateTeamRoster(ready), farmSelection: { status: farm.status, reasons: farm.reasons, warnings: farm.warnings },
    // Per-player load and usage, including explicit zero, for drill-down.
    ...(includePlayers ? { players: players.map(p => ({ id: p.id, name: p.name, age: p.age, role: roleOf(p), development: isIkuseiPlayer(p),
      salary: p.salary, salaryDemand: p.salaryDemand, personality: p.personality, trust: p.trust,
      ability: ownedDraftCurrent(p), potential: p.potential, condition: p.condition, injuryDaysLeft: p.injuryDaysLeft,
      stats: p.stats, fa: getFaProgress(p) })) } : {}) };
}
export function capture(stage, w, { marketReport } = {}) {
  const s = toAnnualState(w), rows = quoteAnnualSpendingPlan(s.spending), isMarketTurn = /^market-turn-/.test(stage);
  const inspectMarket = stage === 'cpu-contracts-and-market' || stage === 'market-turn-37';
  const activity = marketActivity(s, w.contractEconomy.decisions);
  const evaluation = marketReport ?? (inspectMarket ? evaluateCpuReinforcements(s, { humanTeamId: w.myId }) : null);
  if (evaluation && !evaluation.ok) throw Error(evaluation.error);
  const future = isMarketTurn || inspectMarket ? nextAnnualRosters(s) : [];
  return { stage, year: w.year, gameDay: w.gameDay, date: s.date, revision: w.contractEconomy.revision,
    offseasonTurn: w.contractEconomy.clock.offseasonTurn, marketActivity: activity,
    marketEvaluation: { source: marketReport ? 'cpu-producer' : inspectMarket ? 'read-only-boundary' : 'not-evaluated',
      evaluatedAtTurn: evaluation ? w.contractEconomy.clock.offseasonTurn - (marketReport ? 1 : 0) : null,
      teamIds: evaluation?.teams.map(t => t.teamId) ?? [] },
    market: s.faPool.map(p => ({ id: p.id, name: p.name, marketEntry: p.marketEntry })),
    teams: s.teams.map(t => ({ teamId: t.id, name: t.name, human: t.id === w.myId,
      record: { wins: t.wins, losses: t.losses, draws: t.draws },
      finance: { income: t.clubFinance.income, costs: t.clubFinance.costs, revenue: sum(t.clubFinance.income), nonSalaryCosts: sum(t.clubFinance.costs),
        operatingResources: t.clubFinance.operatingSurplus, postedRounds: t.clubFinance.postedRounds.length,
        homeGames: t.clubFinance.homeGames, awayGames: t.clubFinance.awayGames },
      budgets: rows.filter(r => r.teamId === t.id), roster: rosterSummary(t, { includePlayers: !isMarketTurn }),
      market: activity.teams.find(row => row.teamId === t.id),
      ...(isMarketTurn || inspectMarket ? { needs: evaluation?.teams.find(row => row.teamId === t.id)?.needs ?? null,
        reinforcement: (() => {
          const e = evaluation?.teams.find(row => row.teamId === t.id);
          return e ? { decision: e.decision, reason: e.reason, mode: e.mode, plan: e.plan,
            candidateCount: e.candidates.length, candidateStatuses: distribution(e.candidates, c => c.status),
            candidateReasons: distribution(e.candidates.flatMap(c => c.reasons), reason => reason) } : null;
        })(),
        future: { ...rosterSummary(future.find(row => row.id === t.id), { includePlayers: false }),
          nextRoster: future.find(row => row.id === t.id).nextRoster } } : {}) })) };
}
export function finalReport(w) {
  const s = toAnnualState(w), evaluation = evaluateCpuReinforcements(s, { humanTeamId: w.myId });
  if (!evaluation.ok) throw Error(evaluation.error);
  const future = nextAnnualRosters(s);
  const turn = w.contractEconomy.clock.offseasonTurn;
  return { reached: turn > 0 ? `market-turn-${turn}` : 'cpu-contracts-and-market', continuousYears: 0, playedSeasons: 1,
    stopReason: turn === 37 ? '第37ターンまで正式市場提示と共通回答を実行。自球団判断・FA補償精算/新人・正式翌春builder/年度切替は未接続。'
      : '市場ターンの途中停止。自球団判断・FA補償精算/新人・正式翌春builder/年度切替は未接続。',
    market: marketActivity(s, w.contractEconomy.decisions),
    games: { regular: Object.values(w.allTeamResultsMap).reduce((n, v) => n + Object.keys(v).length, 0) / 2,
      farmPlayed: w.farmCompetition.cards.filter(c => c.status === 'played').length,
      farmUnplayed: w.farmCompetition.cards.filter(c => c.status !== 'played'),
      farmWarnings: w.farmCompetition.cards.flatMap(c => c.summary?.warnings ?? []),
      postseason: ['cs1_se','cs1_pa','cs2_se','cs2_pa','jpSeries'].reduce((n, k) => n + w.offseasonPlan.playoff[k].games.length, 0) },
    future: future.map(t => ({ teamId: t.id, human: t.id === w.myId, ...rosterSummary(t), nextRoster: t.nextRoster })),
    evaluation: evaluation.teams.map(t => ({ teamId: t.teamId, needs: t.needs, plan: t.plan, roster: t.roster })),
    cpuDecisions: s.transactions.find(t => t.cpuContracts)?.cpuContracts,
    retirements: s.retirementReservations, posting: s.postingApplications,
    growth: s.transactions.find(t => t.yearEndGrowth)?.yearEndGrowth,
    unmodeled: ['現金残高/借入/税/減価償却', 'postseason興行収支', '正式スタッフ契約への初期coach接続', '設備投資のannual接続'],
  };
}
