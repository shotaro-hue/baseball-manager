import { activeCoaches } from './coachPolicy';
import { rngf } from '../utils';
import { INJURY_HISTORY_MAX } from '../constants';
import { applyGameStatsFromLog, applyPostGameCondition } from './postGame';
import { applyPopularityDelta } from './fanSentiment';
import { calcRevenue } from './finance';
import { applyClubGameFinance } from './clubFinance';
import { accrueFaService } from './playerEligibility';
import { isNoContest } from './unavailableFixture';

function tickCooldowns(players) {
  return players.map(p => (p.registrationCooldownDays ?? 0) > 0
    ? { ...p, registrationCooldownDays: Math.max(0, p.registrationCooldownDays - 1) } : p);
}

function applyDefenseCoachRecovery(players, coaches) {
  const bonus = (coaches || []).filter(c => c.type === 'defense').reduce((n, c) => n + (c.bonus || 0), 0);
  if (!bonus) return players;
  return players.map(p => {
    if (!p.injuryDaysLeft || rngf(0, 1) >= bonus * .1) return p;
    const days = Math.max(0, p.injuryDaysLeft - 1);
    return { ...p, injuryDaysLeft: days, injury: days > 0 ? p.injury : null, injuryPart: days > 0 ? p.injuryPart : null };
  });
}

// Perspective describes result.score/log, whereas home describes the actual
// defending inning. Neither decides which club receives lifecycle updates.
// playerRules is supplied by the caller to preserve lazy loading in React.
// This regular-season operation must not be used for playoffs or All-Star games.
export function applyRegularSeasonTeamUpdate(team, result, { isFirstTeam, isHomeTeam, gameDay, year, economyMode = 'legacy' }, playerRules) {
  if (result.outcome) {
    const noContest = isNoContest(result);
    const forScore = isFirstTeam ? result.score.my : result.score.opp;
    const againstScore = isFirstTeam ? result.score.opp : result.score.my;
    const won = !noContest && forScore > againstScore;
    const streaks = noContest ? team : applyPopularityDelta(team,won,false);
    const accounted = team.clubFinance ? applyClubGameFinance(team,{year,gameDay,isHomeTeam,played:false}) : team;
    // The round's daily lifecycle still runs once; no simulated participation,
    // new game injury, fatigue, rotation advance or personal stats are invented.
    const active = playerRules.tickPositionTraining(playerRules.tickInjuries(team.players)).map(p=>{
      const duplicate = p.eligibility?.fa.season.year === year && p.eligibility.fa.season.processedDays.includes(gameDay);
      return {...accrueFaService(p,{year,gameDay}),daysOnActiveRoster:(p.daysOnActiveRoster??0)+(duplicate||p.育成||p.isIkusei?0:1)};
    });
    return {team:{...accounted,budget:economyMode==='annual'?team.budget:accounted.budget,
      players:applyDefenseCoachRecovery(tickCooldowns(active),activeCoaches(team,year)),farm:tickCooldowns(playerRules.tickInjuries(team.farm??[])),
      wins:team.wins+Number(won),losses:team.losses+Number(!noContest&&!won),draws:team.draws??0,
      winStreak:streaks.winStreak,loseStreak:streaks.loseStreak,
      rf:(team.rf??0)+(forScore??0),ra:(team.ra??0)+(againstScore??0),
      ...(noContest?{noContests:(team.noContests??0)+1}:{})},injuries:[]};
  }
  const scoreFor = isFirstTeam ? result.score.my : result.score.opp;
  const scoreAgainst = isFirstTeam ? result.score.opp : result.score.my;
  const won = scoreFor > scoreAgainst, drew = scoreFor === scoreAgainst;
  const log = result.log || [];
  // Quote this game's receipts from the pre-game budget, popularity, record and
  // ticket policy. Win/loss and fan sentiment changes only influence NEXT game.
  // Keep this calculation in the shared regular-season path used by both Workers.
  const accounted = team.clubFinance !== undefined
    ? applyClubGameFinance(team, { year, gameDay, isHomeTeam }) : null;
  let players = applyGameStatsFromLog(team.players, log, isFirstTeam, won, gameDay);
  players = applyPostGameCondition(players, log, isFirstTeam, gameDay, isHomeTeam);
  players = playerRules.tickPositionTraining(playerRules.tickInjuries(players));
  players = tickCooldowns(players.map(p => {
    const credited = accrueFaService(p, { year, gameDay });
    const duplicate = p.eligibility?.fa.season.year === year && p.eligibility.fa.season.processedDays.includes(gameDay);
    return { ...credited, daysOnActiveRoster: (p.daysOnActiveRoster ?? 0) + (duplicate || p.育成 || p.isIkusei ? 0 : 1) };
  }));
  players = applyDefenseCoachRecovery(players, activeCoaches(team,year));
  const injuries = playerRules.checkForInjuries(players, year);
  const injuriesById = new Map(injuries.map(i => [i.id, i]));
  players = players.map(p => {
    const injury = injuriesById.get(p.id);
    return injury ? { ...p, injury: injury.type, injuryDaysLeft: injury.days, injuryPart: injury.part,
      injuryHistory: [...(p.injuryHistory || []), { part: injury.part, year }].slice(-INJURY_HISTORY_MAX) } : p;
  });
  const updated = { ...team, players, farm: tickCooldowns(playerRules.tickInjuries(team.farm || [])),
    wins: (team.wins ?? 0) + (won ? 1 : 0), losses: (team.losses ?? 0) + (!won && !drew ? 1 : 0),
    draws: (team.draws ?? 0) + (drew ? 1 : 0), rf: (team.rf ?? 0) + scoreFor, ra: (team.ra ?? 0) + scoreAgainst,
    rotIdx: (team.rotIdx ?? 0) + 1, ...applyPopularityDelta(team, won, drew) };
  if (accounted) {
    return { team: { ...updated, // Annual revenue informs the next approval; it is not another wallet.
      budget: economyMode === 'annual' ? team.budget : accounted.budget,
      revenueThisSeason: accounted.revenueThisSeason, clubFinance: accounted.clubFinance }, injuries };
  }
  // A pre-model save completes its current year using its original receipts.
  const revenue = calcRevenue(updated);
  const total = revenue.ticket + revenue.sponsor + revenue.merch;
  updated.budget = economyMode === 'annual' ? team.budget : (team.budget ?? 0) + total;
  updated.revenueThisSeason = (team.revenueThisSeason ?? 0) + total;
  return { team: updated, injuries };
}
