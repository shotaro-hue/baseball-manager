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
export function rosterSummary(t) {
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
    players: players.map(p => ({ id: p.id, name: p.name, age: p.age, role: roleOf(p), development: isIkuseiPlayer(p),
      salary: p.salary, salaryDemand: p.salaryDemand, personality: p.personality, trust: p.trust,
      ability: ownedDraftCurrent(p), potential: p.potential, condition: p.condition, injuryDaysLeft: p.injuryDaysLeft,
      stats: p.stats, fa: getFaProgress(p) })) };
}
export function capture(stage, w) {
  const s = toAnnualState(w), rows = quoteAnnualSpendingPlan(s.spending);
  return { stage, year: w.year, gameDay: w.gameDay, date: s.date, revision: w.contractEconomy.revision,
    market: s.faPool.map(p => ({ id: p.id, name: p.name, marketEntry: p.marketEntry })),
    teams: s.teams.map(t => ({ teamId: t.id, name: t.name, human: t.id === w.myId,
      record: { wins: t.wins, losses: t.losses, draws: t.draws },
      finance: { income: t.clubFinance.income, costs: t.clubFinance.costs, revenue: sum(t.clubFinance.income), nonSalaryCosts: sum(t.clubFinance.costs),
        operatingResources: t.clubFinance.operatingSurplus, postedRounds: t.clubFinance.postedRounds.length,
        homeGames: t.clubFinance.homeGames, awayGames: t.clubFinance.awayGames },
      budgets: rows.filter(r => r.teamId === t.id), roster: rosterSummary(t) })) };
}
export function finalReport(w) {
  const s = toAnnualState(w), evaluation = evaluateCpuReinforcements(s, { humanTeamId: w.myId });
  if (!evaluation.ok) throw Error(evaluation.error);
  const future = nextAnnualRosters(s);
  return { reached: 'cpu-contracts-and-market', continuousYears: 0, playedSeasons: 1,
    stopReason: 'CPU正式提示/競争・自球団判断・FA補償精算/新人・正式翌春builder/年度切替は未接続。',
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
