import * as simulation from '../simulation';
import * as playerRules from '../player';
import { nextPlayoffFixture } from '../playoff';
import { beforeAll, afterEach, expect, it, vi } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { produceAnnualGames, annualGameRequest, validateAnnualGameCandidate } from '../annualGameProgress';
import { economyClockFor } from '../economyCalendar';
import { validateEconomySave } from '../economyPersistence';
const play=(w,count=1)=>produceAnnualGames({snapshot:w,request:annualGameRequest(w,count),archiveRunId:'ps-test'});
let final,base;
afterEach(()=>vi.restoreAllMocks());
beforeAll(()=>{
 final=initialWorld(20261129);final.gameDay=143;final.allStarDone=true;
 final.teams.forEach(t=>{t.wins=142;t.losses=0;t.draws=0;});
 delete final.farmCompetition;delete final.farmCompetitionVersion;
 final.contractEconomy.clock=economyClockFor({season:2026,phase:'season',schedule:final.schedule,gameDay:143});
 base=play(final).nextState;
});
it('plays the 143rd scheduled game and freezes final standings without inventing a July day144',()=>{
 expect(base.teams.every(t=>t.wins+t.losses+t.draws===143)).toBe(true);
 expect(base.gameResultsMap[143]).toBeTruthy();expect(base.offseasonPlan.stage).toBe('postseason');
 expect(base.contractEconomy.clock.date>'2026-09-01').toBe(true);
 expect(()=>play(base,0)).toThrow();
 expect(()=>produceAnnualGames({snapshot:base,request:annualGameRequest(final,1)})).toThrow();
});
it('saves a chronological position and keeps single vs batch/retry outcomes and regular statistics equal',()=>{
 const a=play(base,2),retry=play(base,2),single=play(play(base).nextState).nextState;
 expect(a).toEqual(retry);expect(a.nextState.teams).toEqual(single.teams);
 expect(a.nextState.offseasonPlan).toEqual(single.offseasonPlan);
 expect(a.nextState.teams.map(t=>[t.wins,t.losses,t.draws,t.clubFinance,[...t.players,...t.farm].map(p=>[p.id,p.stats]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]))
  .toEqual(base.teams.map(t=>[t.wins,t.losses,t.draws,t.clubFinance,[...t.players,...t.farm].map(p=>[p.id,p.stats]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]));
 const p=a.nextState.offseasonPlan.playoff;
 expect(p.cs1_se.games[0].date).toBe(p.cs1_pa.games[0].date);
 expect(a.nextState.contractEconomy.clock.date>p.cs1_se.games[0].date).toBe(true);
 expect(validateEconomySave(a.nextState)).toBe('annual');
});
it('rejects altered scores, progress, prior official history, finance, regular and playoff statistics',()=>{
 const r=play(base);
 for(const change of [
  w=>{w.offseasonPlan.playoff.cs1_se.games[0].scores[0]++;},
  w=>{w.contractEconomy.clock.date='2026-07-15';},
  w=>{w.gameResultsMap[143].myScore++;},
  w=>{w.teams[0].clubFinance.income.ticket++;},
  w=>{w.teams[0].players[0].stats.HR++;},
  w=>{w.teams[0].players[0].playoffStats={HR:999};},
  w=>{w.teams[0].rotIdx++;},
  w=>{w.teams[0].players[0].age++;},
 ]) {const bad=structuredClone(r);change(bad.nextState);expect(()=>validateAnnualGameCandidate(base,annualGameRequest(base,1),bad)).toThrow();}
});
it('rests both unavailable clubs without a draw, score or series-game increment, then resumes legally',()=>{
 let w=structuredClone(base);w.teams.forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injuryDaysLeft=2;p.injury='休養検証';}));
 let r=play(w);expect(r.postseasonProgress.completed).toBe(0);
 expect(r.nextState.offseasonPlan.playoff.cs1_se.games).toHaveLength(0);
 expect(r.message).toContain('休養');
 for(let i=0;i<5 && !r.postseasonProgress.completed;i++)r=play(r.nextState);
 expect(r.postseasonProgress.completed).toBe(1);
 expect(r.nextState.teams.every(t=>t.wins+t.losses+t.draws===143)).toBe(true);
});

it('rejects a batch relabeled as a single-game result even if completed is forged',()=>{
 const r=play(base,2);r.nextState.contractEconomy.cycle.transitionReceipts.at(-1).completed=1;
 expect(()=>validateAnnualGameCandidate(base,annualGameRequest(base,1),r)).toThrow();
});

it('rejects removing every formal PS receipt from a played saved plan',()=>{
 const r=play(base);r.nextState.contractEconomy.cycle.transitionReceipts=r.nextState.contractEconomy.cycle.transitionReceipts.filter(r=>r.kind!=='annual-postseason');
 expect(()=>validateEconomySave(r.nextState)).toThrow();
});

it('rejects negative records of a non-participant even when the total remains 143',()=>{
 const r=play(base),p=r.nextState.offseasonPlan.playoff,entrants=[p.se1.id,p.pa1.id,...p.cs1_se.teams.map(t=>t.id),...p.cs1_pa.teams.map(t=>t.id)];
 const t=r.nextState.teams.find(t=>!entrants.includes(t.id));t.wins-=1000;t.losses+=1000;
 expect(()=>validateEconomySave(r.nextState)).toThrow();
});

it('completes the league-wide postseason when the human club did not qualify',()=>{
 const w=structuredClone(base),p=w.offseasonPlan.playoff;
 const entrants=[p.se1.id,p.pa1.id,...p.cs1_se.teams.map(t=>t.id),...p.cs1_pa.teams.map(t=>t.id)];
 w.myId=w.teams.find(t=>!entrants.includes(t.id)).id;w.offseasonPlan.myId=w.myId;
 // Project the same authoritative fixture results into the selected human viewpoint.
 w.gameResultsMap=Object.fromEntries(Object.entries(w.allTeamResultsMap[w.myId]).map(([day,g])=>[day,{...g,isHome:g.homeId===w.myId}]));
 const r=play(w,40);expect(r.nextState.offseasonPlan.playoff.champion).toBeTruthy();
 expect(r.nextState.offseasonPlan.playoff.champion.id).not.toBe(w.myId);
 expect(r.nextState.teams.map(t=>[t.id,t.wins,t.losses,t.draws])).toEqual(w.teams.map(t=>[t.id,t.wins,t.losses,t.draws]));
});

it('rests both injured Japan Series clubs before game eight without recording a draw, cold-loads and retries the same fixture',()=>{
 const tick=playerRules.tickInjuries;let injectArrays=0;
 vi.spyOn(playerRules,'tickInjuries').mockImplementation(players=>{
  if(injectArrays>0){injectArrays--;return players.map(p=>({...p,injury:'第8戦休養検証',injuryDaysLeft:2}));}
  return tick(players);
 });
 vi.spyOn(simulation,'quickSimGame').mockImplementation((a,b,fixture)=>{
  const japan=a.league!==b.league;
  if(japan&&fixture.number===7)injectArrays=base.teams.length*2;
  return {score:{my:japan&&fixture.number<=7?0:1,opp:0},log:[],inningSummary:[]};
 });
 // Four CS first games + six final games + seven Japan Series draws.
 const opening=play(base,17).nextState;
 expect(opening.offseasonPlan.playoff.phase).toBe('jpSeries');
 expect(opening.offseasonPlan.playoff.jpSeries.games).toHaveLength(7);
 expect(nextPlayoffFixture(opening.offseasonPlan.playoff.jpSeries).maxInnings).toBeNull();
 const rest=play(opening),cold=JSON.parse(JSON.stringify(rest.nextState));
 expect(rest.postseasonProgress.completed).toBe(0);expect(cold.offseasonPlan.playoff.jpSeries.games).toHaveLength(7);
 expect(cold.offseasonPlan.playoff.jpSeries.delayDays[8]).toBe(1);
 expect(validateEconomySave(cold)).toBe('annual');
 const healed=play(cold).nextState,resumed=play(healed);
 expect(resumed.postseasonProgress.completed).toBe(1);
 expect(resumed.nextState.offseasonPlan.playoff.jpSeries.games).toHaveLength(8);
 expect(resumed.nextState.offseasonPlan.playoff.jpSeries.games[7].scores).toEqual([1,0]);
 expect(resumed.nextState.teams.map(t=>[t.wins,t.losses,t.draws,t.clubFinance])).toEqual(base.teams.map(t=>[t.wins,t.losses,t.draws,t.clubFinance]));
});
