import { describe, expect, it } from 'vitest';
import { TEAM_DEFS } from '../../constants';
import { startClubFinance, calcClubGameFinance, validateClubFinance } from '../clubFinance';
import { applyRegularSeasonTeamUpdate } from '../regularGameUpdates';

const rules = {
  tickPositionTraining: players => players,
  tickInjuries: players => players,
  checkForInjuries: () => [],
};
const beforeGame = (id = 0, extra = {}) => startClubFinance({
  ...TEAM_DEFS[id], players: [], farm: [], coaches: [], wins: 4, losses: 4,
  draws: 0, popularity: 42, stadiumLevel: 1, ...extra,
}, 2026);
const result = { score: { my: 7, opp: 2 }, log: [] };

describe('FIX-M2: finance uses pre-game conditions for actual receipts', () => {
  it.each([0, 500, 5000])('a home game with ticket setting %s follows the pre-game quote', ticketPrice => {
    const pre = beforeGame(0, { customAvgTicketPrice: ticketPrice });
    const quote = calcClubGameFinance(pre, true, 1);
    const { team: after } = applyRegularSeasonTeamUpdate(pre, result,
      { isFirstTeam: true, isHomeTeam: true, gameDay: 1, year: 2026 }, rules);
    expect(after.wins).toBe(pre.wins + 1);
    expect(after.popularity).not.toBe(pre.popularity);
    // Very low ticket prices may fill the park before/after the game;
    // use the unsaturated high-price case to prove the demand ordering.
    if (ticketPrice === 5000) {
      expect(calcClubGameFinance({ ...after, clubFinance: pre.clubFinance }, true, 1).attendance)
        .not.toBe(quote.attendance);
    }
    expect(after.clubFinance.income).toEqual(quote.income);
    expect(after.clubFinance.costs).toEqual(quote.costs);
    expect(after.budget).toBe(pre.budget + quote.operatingSurplus);
    expect(after.clubFinance.postedRounds).toEqual([1]);
    expect(validateClubFinance(after.clubFinance)).toBe(true);
    expect(pre.clubFinance.postedRounds).toEqual([]);
  });

  it.each([
    [true, false], [false, true], [false, false],
  ])('separates perspective %s from actual hosting %s', (isFirstTeam, isHomeTeam) => {
    const pre = beforeGame(1);
    const quote = calcClubGameFinance(pre, isHomeTeam, 1);
    const { team: after } = applyRegularSeasonTeamUpdate(pre, result,
      { isFirstTeam, isHomeTeam, gameDay: 1, year: 2026 }, rules);
    expect(after.clubFinance.income).toEqual(quote.income);
    expect(after.clubFinance.costs).toEqual(quote.costs);
    expect(after.clubFinance.homeGames).toBe(Number(isHomeTeam));
    expect(after.clubFinance.awayGames).toBe(Number(!isHomeTeam));
    expect(after.budget - pre.budget).toBe(quote.operatingSurplus);
  });

  it('does not change the historical calculation for a ledger-free legacy team', () => {
    const legacy = beforeGame(); delete legacy.clubFinance;
    const { team: after } = applyRegularSeasonTeamUpdate(legacy, result,
      { isFirstTeam: true, isHomeTeam: true, gameDay: 1, year: 2026 }, rules);
    expect(after.clubFinance).toBeUndefined();
    expect(after.wins).toBe(legacy.wins + 1);
    expect(after.revenueThisSeason).toBeGreaterThan(0);
  });
});

it('annual saves without a club ledger also keep the formally projected spending room', () => {
  const team = beforeGame(0, { budget: -9942 }); delete team.clubFinance;
  const { team: next } = applyRegularSeasonTeamUpdate(team, result,
    { isFirstTeam: true, isHomeTeam: true, gameDay: 1, year: 2026, economyMode: 'annual' }, rules);
  expect(next.budget).toBe(-9942);
  expect(next.revenueThisSeason).toBeGreaterThan(0);
  expect(next.wins).toBe(team.wins + 1);
});

it.each([false,true])('updates unplayed W/L streaks without changing popularity (win=%s)',won=>{
 const pre=beforeGame(0,{winStreak:5,loseStreak:0,popularity:50});
 const unplayed={outcome:'forfeit',score:{my:won?9:0,opp:won?0:9},log:[]};
 const after=applyRegularSeasonTeamUpdate(pre,unplayed,{isFirstTeam:true,isHomeTeam:true,gameDay:1,year:2026,economyMode:'annual'},rules).team;
 expect(after.popularity).toBe(50);expect(after.winStreak).toBe(won?6:0);expect(after.loseStreak).toBe(won?0:1);
 const next=applyRegularSeasonTeamUpdate(after,result,{isFirstTeam:true,isHomeTeam:true,gameDay:2,year:2026,economyMode:'annual'},rules).team;
 expect(next.winStreak).toBe(won?7:1);
});
it('preserves streaks for a no-contest with no win, loss or draw',()=>{
 const pre=beforeGame(0,{winStreak:5,loseStreak:0,popularity:50});
 const after=applyRegularSeasonTeamUpdate(pre,{outcome:'no-contest',score:{my:null,opp:null},log:[]},{isFirstTeam:true,isHomeTeam:true,gameDay:1,year:2026,economyMode:'annual'},rules).team;
 expect(after).toMatchObject({wins:pre.wins,losses:pre.losses,draws:pre.draws,winStreak:5,loseStreak:0,popularity:50,noContests:1});
});
