import { quickSimGame } from './simulation';
import { applyGameStatsFromLog } from './postGame';
import { prepareTeamForGame, applyEmergencyRosterMaintenance, applyManagementPolicy, ROSTER_AUTOMATION_MODES } from './rosterAutomation';
import { advancePlayoff, nextPlayoffFixture, recordSeriesGame } from './playoff';

function preparePlayoffClubs(series, teams, fixture, { myId, repairUser = false, strict = true } = {}) {
  const clubs = series.teams.map(snapshot => teams.find(t => t.id === snapshot.id));
  if (clubs.some(t => !t)) throw new Error('出場球団のデータが見つかりません');
  const ready = clubs.map(t => t.id === myId ? repairUser ? applyEmergencyRosterMaintenance(t) : t : applyManagementPolicy(t, {
    teams, includeRosterChanges: true, automationMode: ROSTER_AUTOMATION_MODES.FULL,
  }));
  return { clubs, ready, prepared: ready.map(t => prepareTeamForGame(t, fixture.useDh, { strict })) };
}

// Diagnostic copies only: never adopt healed players or change the legal repair
// policy. Incidental injuries cannot turn a permanent/registration error into rest.
export function inspectPlayoffInjuryRecovery(series, teams, fixture, options) {
  const current = preparePlayoffClubs(series, teams, fixture, { ...options, strict: false });
  const unavailable = current.prepared.some(t => !t.rosterGameValidation.valid);
  if (!unavailable) return { unavailable: false, recoverable: false };
  const recovered = teams.map(t => ({ ...t, players: recover(t.players), farm: recover(t.farm) }));
  const healed = preparePlayoffClubs(series, recovered, fixture, { ...options, strict: false });
  return { unavailable, recoverable: healed.prepared.every(t => t.rosterGameValidation.valid) };
}
function recover(players) {
  return players.map(p => (p.injuryDaysLeft ?? 0) > 0 ? { ...p, injuryDaysLeft: 0, injury: null, injuryPart: null } : p);
}

export function simulateNextPlayoffGame(playoff, teams, year, simulate = quickSimGame, { myId, repairUser = false } = {}) {
  const state = advancePlayoff(playoff, year);
  if (state.champion) return { playoff: state, teams, message: '全試合終了' };
  const key = state.phase, series = state[key], fixture = nextPlayoffFixture(series, year);
  // CPU clubs can enter October with an injured regular-season assignment.
  // Use the existing CPU management; leave the user roster to the normal UI.
  const { clubs, ready, prepared } = preparePlayoffClubs(series, teams, fixture, { myId, repairUser });
  const result = simulate(prepared[0], prepared[1], fixture);
  const updated = recordSeriesGame(series, result, fixture);
  // Score/log remain in series team order even when team 1 is the home club.
  const updatedTeams = teams.map(team => {
    const i = clubs.findIndex(t => t.id === team.id);
    if (i < 0) return team;
    const won = i === 0 ? result.score.my > result.score.opp : result.score.opp > result.score.my;
    return { ...ready[i], players: applyGameStatsFromLog(prepared[i].players, result.log || [], i === 0, won, 0, 'playoffStats'),
      rotIdx: (team.rotIdx ?? 0) + 1 };
  });
  const game = updated.games.at(-1);
  const outcome = game.drew ? '引分' : `${clubs[game.winner].name}が勝利`;
  return { playoff: advancePlayoff({ ...state, [key]: updated }, year), teams: updatedTeams,
    message: `${series.label} 第${fixture.number}戦：${outcome}（${game.score}）${updated.done ? ` → ${clubs[updated.winner].name}が突破` : ''}` };
}
