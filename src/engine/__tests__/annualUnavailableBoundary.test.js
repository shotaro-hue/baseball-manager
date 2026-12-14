import { beforeAll,afterEach,expect,it,vi } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { annualGameRequest,produceAnnualGames,validateAnnualGameCandidate } from '../annualGameProgress';
import { validateEconomySave } from '../economyPersistence';
import { economyClockFor } from '../economyCalendar';
import { regularSeasonProgress } from '../seasonProgress';
import * as simulation from '../simulation';
import * as roster from '../rosterAutomation';
import { calcClubGameFinance } from '../clubFinance';
import { matchHistoryForSave } from '../matchHistory';
let real;beforeAll(()=>{real=initialWorld(20261129);});
afterEach(()=>vi.restoreAllMocks());
const play=(w,n=1)=>produceAnnualGames({snapshot:w,request:annualGameRequest(w,n),archiveRunId:'unavailable'});
const injure=(w,ids)=>w.teams.filter(t=>ids.includes(t.id)).forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injury='不能境界';p.injuryDaysLeft=30;}));
it.each(['human','cpu','both'])('consumes an approved regular %s unavailable fixture without mutating the formal base',who=>{
 const w=structuredClone(real),pair=w.schedule[1].matchups.find(m=>[m.homeId,m.awayId].includes(w.myId));
 const cpu=pair.homeId===w.myId?pair.awayId:pair.homeId;
 w.teams.filter(t=>who==='both'?[w.myId,cpu].includes(t.id):t.id===(who==='human'?w.myId:cpu))
  .forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injury='不能境界';p.injuryDaysLeft=30;}));
 const before=structuredClone(w);
 const r=play(w),g=r.nextState.gameResultsMap[1],t=r.nextState.teams.find(t=>t.id===w.myId);
 expect(g.outcome).toBe(who==='both'?'no-contest':'forfeit');
 expect(g.myScore).toBe(who==='both'?null:who==='human'?0:9);
 expect(g.oppScore).toBe(who==='both'?null:who==='human'?9:0);
 expect(g.drew).toBe(false);expect(g.log).toEqual([]);expect(g.inningSummary).toEqual([]);
 expect(regularSeasonProgress(t).playedGames).toBe(1);
 expect(t.noContests??0).toBe(who==='both'?1:0);
 expect(r.nextState.farmCompetition.nextRound).toBe(2);
 for(const id of [w.myId,cpu]) {
  const beforeTeam=w.teams.find(t=>t.id===id),after=r.nextState.teams.find(t=>t.id===id);
  const all=new Map([...after.players,...after.farm].map(p=>[p.id,p]));
  for(const p of [...beforeTeam.players,...beforeTeam.farm])expect(all.get(p.id).stats).toEqual(p.stats);
  expect(after.popularity).toBe(beforeTeam.popularity);expect(after.rotIdx).toBe(beforeTeam.rotIdx);
  const q=calcClubGameFinance(beforeTeam,id===pair.homeId,1),a=after.clubFinance,b=beforeTeam.clubFinance;
  for(const k of ['ticket','food','merch'])expect(a.income[k]).toBe(b.income[k]);
  for(const k of ['sponsor','broadcast','membership'])expect(a.income[k]-b.income[k]).toBe(q.income[k]);
  expect(a.costs.fixed-b.costs.fixed).toBe(q.costs.fixed);
  for(const k of ['matchday','goods'])expect(a.costs[k]).toBe(b.costs[k]);
  expect(a.unplayedRounds).toEqual([1]);
 }
 expect(validateEconomySave(r.nextState)).toBe('annual');
 expect(w).toEqual(before);
});

it('handles both home/away CPU-only failures and CPU vs CPU no-contests',()=>{
 const w=structuredClone(real),pair=w.schedule[1].matchups.find(m=>m.homeId!==w.myId&&m.awayId!==w.myId);
 for(const ids of [[pair.homeId],[pair.awayId],[pair.homeId,pair.awayId]]) {
  const b=structuredClone(w);injure(b,ids);const n=play(b).nextState;
  const h=n.allTeamResultsMap[pair.homeId][1],a=n.allTeamResultsMap[pair.awayId][1];
  expect(h.myScore).toBe(ids.length===2?null:ids[0]===pair.homeId?0:9);
  expect(h.oppScore).toBe(a.myScore);expect(a.oppScore).toBe(h.myScore);
  expect(h.outcome).toBe(ids.length===2?'no-contest':'forfeit');
 }
});
it('keeps single and batch canonical worlds equal across unplayed fixtures and recovers injury once',()=>{
 const w=structuredClone(real);injure(w,[w.myId]);
 const a=play(w,2).nextState,b=play(play(w).nextState).nextState;
 expect(a.teams).toEqual(b.teams);expect(matchHistoryForSave(a)).toEqual(matchHistoryForSave(b));
 const t=a.teams.find(t=>t.id===w.myId),p=[...t.players,...t.farm].find(p=>p.id===w.teams.find(t=>t.id===w.myId).players[0].id);expect(p.injuryDaysLeft).toBe(28);
});
it('executes legal emergency repair before deciding an unavailable result',()=>{
 const w=structuredClone(real),t=w.teams.find(t=>t.id===w.myId);
 const p=t.players.find(p=>!p.isPitcher);p.injuryDaysLeft=30;p.injury='修復対象';
 expect(play(w).nextState.gameResultsMap[1].outcome).toBeUndefined();
});
it('repairs a failed long-injury automatic roster when the existing farm players recover',()=>{
 const w=structuredClone(real);injure(w,[w.myId]);
 const damaged=roster.applyEmergencyRosterMaintenance(w.teams.find(t=>t.id===w.myId));
 expect(damaged.rosterMaintenance.validation.valid).toBe(false);
 // Diagnostic recovery fixture after the injury and registration rest elapsed;
 // never a product supplement or a shortcut in the E acceptance journey.
 const heal=p=>({...p,injuryDaysLeft:0,injury:null,registrationCooldownDays:0});
 const recovered=roster.applyEmergencyRosterMaintenance({...damaged,players:damaged.players.map(heal),farm:damaged.farm.map(heal)});
 expect(()=>roster.prepareTeamForGame(recovered,false)).not.toThrow();expect(()=>roster.prepareTeamForGame(recovered,true)).not.toThrow();
 expect(new Set([...recovered.players,...recovered.farm].map(p=>p.id))).toEqual(new Set([...damaged.players,...damaged.farm].map(p=>p.id)));
});
it('does not use failed automatic repair metadata to override explicit manual mode',()=>{
 const t=structuredClone(real.teams[0]);t.rosterAutomationMode='manual';t.lineupDh=[];t.lineupNoDh=[];t.rotation=[];
 t.rosterMaintenance={changed:true,validation:{valid:false}};
 const result=roster.applyEmergencyRosterMaintenance(t);
 expect(result.lineupDh).toEqual([]);expect(result.lineupNoDh).toEqual([]);expect(result.rotation).toEqual([]);
 expect(result.rosterMaintenance.reason).toBe('manual-mode');
});
it('accepts a batch that loses by forfeit, recovers and wins normally after a prior winning streak',()=>{
 const w=structuredClone(real),t=w.teams.find(t=>t.id===w.myId);t.winStreak=5;t.loseStreak=0;
 injure(w,[w.myId]);[...t.players,...t.farm].forEach(p=>p.injuryDaysLeft=1);
 vi.spyOn(simulation,'quickSimGame').mockReturnValue({score:{my:1,opp:0},won:true,log:[],inningSummary:[]});
 const r=play(w,2),n=r.nextState.teams.find(t=>t.id===w.myId);
 expect(r.nextState.gameResultsMap[1].outcome).toBe('forfeit');expect(r.nextState.gameResultsMap[2].outcome).toBeUndefined();
 expect(n.winStreak).toBe(1);expect(n.loseStreak).toBe(0);
 expect(validateAnnualGameCandidate(w,annualGameRequest(w,2),r)).toBe(true);
});
it('never converts a simulator exception, including a roster exception, into a forfeit',()=>{
 for(const error of [new Error('system failure'),new roster.RosterValidationError({valid:false,errors:['internal'],warnings:[]})]) {
  const w=structuredClone(real),before=structuredClone(w);
  vi.spyOn(simulation,'quickSimGame').mockImplementation(()=>{throw error;});
  expect(()=>play(w)).toThrow(error);expect(w).toEqual(before);vi.restoreAllMocks();
 }
});
it('connects a final no-contest round to the dated postseason with 143 consumed rounds',()=>{
 const w=structuredClone(real);w.gameDay=143;w.allStarDone=true;
 w.teams.forEach(t=>{t.wins=142;t.losses=0;t.draws=0;});
 delete w.farmCompetition;delete w.farmCompetitionVersion;
 w.contractEconomy.clock=economyClockFor({season:w.year,phase:'season',schedule:w.schedule,gameDay:143});
 const pair=w.schedule[143].matchups.find(m=>[m.homeId,m.awayId].includes(w.myId));injure(w,[pair.homeId,pair.awayId]);
 const n=play(w).nextState;
 expect(n.gameDay).toBe(144);expect(n.contractEconomy.cycle.stage).toBe('postseason');
 expect(n.teams.every(t=>regularSeasonProgress(t).playedGames===143)).toBe(true);
 expect(n.offseasonPlan.playoff.calendar.progression).toBe('date');expect(validateEconomySave(n)).toBe('annual');
});
it('rejects forged unplayed results, counters, earnings, reasons and personal records',()=>{
 const w=structuredClone(real),pair=w.schedule[1].matchups.find(m=>[m.homeId,m.awayId].includes(w.myId));injure(w,[pair.homeId,pair.awayId]);
 const r=play(w),request=annualGameRequest(w,1);
 for(const corrupt of [
  n=>n.gameResultsMap[1].drew=true,
  n=>n.gameResultsMap[1].myScore=0,
  n=>n.allTeamResultsMap[w.myId][1].unavailable=[],
  n=>n.teams.find(t=>t.id===w.myId).noContests=0,
  n=>n.teams.find(t=>t.id===w.myId).clubFinance.income.ticket++,
  n=>{const t=n.teams.find(t=>t.id===w.myId);[...t.players,...t.farm][0].stats.H++;},
  n=>n.gameResultsMap[1].log.push({result:'hr'}),
 ]){const q=structuredClone(r);corrupt(q.nextState);expect(()=>validateAnnualGameCandidate(w,request,q)).toThrow();}
});
