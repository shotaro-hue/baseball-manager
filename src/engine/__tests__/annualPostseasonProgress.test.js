import * as simulation from '../simulation';
import * as playerRules from '../player';
import { nextPlayoffFixture } from '../playoff';
import { beforeAll, afterEach, expect, it, vi } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { produceAnnualGames, annualGameRequest, validateAnnualGameCandidate } from '../annualGameProgress';
import { economyClockFor } from '../economyCalendar';
import { validateEconomySave } from '../economyPersistence';
import { RosterValidationError } from '../rosterAutomation';
import { inspectPlayoffInjuryRecovery } from '../playoffGame';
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

it('does not postpone a manual registration problem because an unrelated player is injured',()=>{
 const w=structuredClone(base),id=w.offseasonPlan.playoff.cs1_se.teams[0].id;
 w.myId=id;w.offseasonPlan.myId=id;
 w.gameResultsMap=Object.fromEntries(Object.entries(w.allTeamResultsMap[id]).map(([day,g])=>[day,{...g,isHome:g.homeId===id}]));
 const t=w.teams.find(t=>t.id===id);t.rosterAutomationMode='manual';t.rotation=[];
 t.farm[0].injuryDaysLeft=3;t.farm[0].injury='無関係な負傷';
 const before=structuredClone(w);
 expect(()=>play(w)).toThrow(/編成/);
 expect(w).toEqual(before);
});

it('does not relabel an unexpected simulator roster error as an injury postponement',()=>{
 const w=structuredClone(base);w.teams.forEach(t=>{t.farm[0].injuryDaysLeft=3;t.farm[0].injury='控えの負傷';});
 const error=new RosterValidationError({valid:false,errors:['unexpected simulator error'],warnings:[]});
 vi.spyOn(simulation,'quickSimGame').mockImplementation(()=>{throw error;});
 expect(()=>play(w)).toThrow(error);
 expect(w.offseasonPlan.playoff.cs1_se.games).toHaveLength(0);
});

it.each(['human','cpu','both'])('does not classify permanent %s pitcher shortages as recoverable because a fielder is injured',who=>{
 const w=structuredClone(base),series=w.offseasonPlan.playoff.cs1_se,ids=series.teams.map(t=>t.id);
 for(const t of w.teams.filter(t=>who==='both'?ids.includes(t.id):t.id===ids[who==='human'?0:1])) {
  // Deliberately broken input to the read-only classifier; no candidate is adopted.
  t.players=t.players.filter(p=>!p.isPitcher);t.farm=t.farm.filter(p=>!p.isPitcher);
  t.farm[0].injuryDaysLeft=3;t.farm[0].injury='無関係な野手負傷';
 }
 const before=structuredClone(w);
 expect(inspectPlayoffInjuryRecovery(series,w.teams,nextPlayoffFixture(series),{myId:ids[0],repairUser:true}))
  .toEqual({unavailable:true,recoverable:false});
 expect(w).toEqual(before);
});

it('resumes both leagues after consecutive postponements, keeping batch and cold-loaded single operations equal',()=>{
 vi.spyOn(simulation,'quickSimGame').mockReturnValue({score:{my:1,opp:0},log:[],inningSummary:[]});
 const w=structuredClone(base);
 w.teams.forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injuryDaysLeft=3;p.injury='連続延期';}));
 const batch=play(w,10).nextState;let single=w,lastDate=w.contractEconomy.clock.date;
 for(let i=0;i<10;i++) {
  single=JSON.parse(JSON.stringify(play(single).nextState));
  expect(validateEconomySave(single)).toBe('annual');
  expect(single.contractEconomy.clock.date>=lastDate).toBe(true);lastDate=single.contractEconomy.clock.date;
 }
 expect(batch.offseasonPlan.playoff).toEqual(single.offseasonPlan.playoff);
 expect(batch.teams).toEqual(single.teams);
 expect(batch.contractEconomy.clock).toEqual(single.contractEconomy.clock);
 const p=single.offseasonPlan.playoff;
 for(const league of ['se','pa']) {
  expect(p[`cs1_${league}`].delayDays[1]).toBe(3);
  expect(p[`cs1_${league}`].games).toHaveLength(2);
  expect(p[`cs2_${league}`].startDate>p[`cs1_${league}`].games.at(-1).date).toBe(true);
 }
});

it('stops at the November calendar limit without consuming an unavailable fixture or damaging its saved base',()=>{
 const late=structuredClone(final);late.schedule[143].date={month:10,day:31};
 late.contractEconomy.clock=economyClockFor({season:2026,phase:'season',schedule:late.schedule,gameDay:143});
 const lateBase=play(late).nextState;
 const tick=playerRules.tickInjuries;let injectArrays=0;
 vi.spyOn(playerRules,'tickInjuries').mockImplementation(players=>{
  if(injectArrays>0){injectArrays--;return players.map(p=>({...p,injury:'長期離脱',injuryDaysLeft:150}));}
  return tick(players);
 });
 vi.spyOn(simulation,'quickSimGame').mockImplementation((a,b,fixture)=>{
  const japan=a.league!==b.league;
  if(japan&&fixture.number===7)injectArrays=base.teams.length*2;
  return {score:{my:japan&&fixture.number<=7?0:1,opp:0},log:[],inningSummary:[]};
 });
 let w=play(lateBase,17).nextState;
 expect(w.offseasonPlan.playoff.jpSeries.games).toHaveLength(7);
 // Move in bounded, saved operations; the first step needing December is refused.
 for(let i=0;i<10;i++) {
  const before=structuredClone(w);
  try {w=JSON.parse(JSON.stringify(play(w).nextState));}
  catch(error) {
   expect(error.message).toMatch(/12月1日/);expect(w).toEqual(before);
   expect(w.contractEconomy.clock.date).toBe('2026-11-30');
   expect(w.offseasonPlan.playoff.jpSeries.games).toHaveLength(7);
   expect(validateEconomySave(w)).toBe('annual');
   expect(()=>play(w,40)).toThrow(/12月1日/);return;
  }
 }
 throw Error('unbounded postponement');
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
