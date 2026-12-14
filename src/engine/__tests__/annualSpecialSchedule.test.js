import { beforeAll, expect, it } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { annualGameRequest, produceAnnualGames, validateAnnualGameCandidate } from '../annualGameProgress';
import { economyClockFor } from '../economyCalendar';
import { annualGameEvidenceProof } from '../annualGameEvidence';
import { validateEconomySave } from '../economyPersistence';
let base, result, request;
beforeAll(()=>{
 base=initialWorld(20261129);
 base.gameDay=base.allStarTriggerDay;
 base.teams.forEach(t=>{t.wins=base.gameDay-1;t.losses=0;t.draws=0;});
 // Synthetic standings isolate the event boundary. The optional validation CLI
 // and browser acceptance build this same position from all real formal games.
 delete base.farmCompetition;delete base.farmCompetitionVersion;
 base.contractEconomy.clock=economyClockFor({season:base.year,phase:'season',schedule:base.schedule,gameDay:base.gameDay});
 request=annualGameRequest(base,5);
 result=produceAnnualGames({snapshot:base,request,archiveRunId:'special-test'});
});
it('completes the scheduled exhibitions once and stops before the next official round',()=>{
 expect(result.nextState.gameDay).toBe(base.gameDay+1);
 expect(result.nextState.allStarDone).toBe(true);
 expect(result.nextState.allStarResult.gameResult.game1.score).toBeTruthy();
 expect(result.batchResults).toHaveLength(1);
 expect(result.batchMeta.specialSchedule.dates).toEqual(['2026-07-15','2026-07-16']);
 expect(result.gameProgress.stopReason).toBe('all-star');
 expect(validateEconomySave(result.nextState)).toBe('annual');
});
it('rejects an omitted event, altered results, selection counts and removed saved evidence',()=>{
 for(const corrupt of [
  w=>{w.allStarResult.gameResult.game1.score.ce++;},
  w=>{const id=w.allStarResult.rosters.ce[0].id;w.teams.flatMap(t=>t.players).find(p=>p.id===id).allStarSelections++;},
  w=>{w.allStarDone=false;w.allStarResult=null;delete w.contractEconomy.cycle.transitionReceipts.at(-1).specialSchedule;w.teams.forEach(t=>t.players.forEach(p=>{p.allStarSelections=0;}));},
 ]) {
  const r=structuredClone(result);corrupt(r.nextState);
  expect(()=>validateAnnualGameCandidate(base,request,r)).toThrow();
  if(!r.nextState.allStarResult || r.nextState.allStarResult.gameResult.game1.score.ce!==result.nextState.allStarResult.gameResult.game1.score.ce)
   expect(()=>validateEconomySave(r.nextState)).toThrow();
 }
});

it('rejects a nonexistent selection even if its result checksum is recomputed',()=>{
 const r=structuredClone(result);r.nextState.allStarResult.rosters.ce[0].id='ghost';
 r.nextState.contractEconomy.cycle.transitionReceipts.at(-1).specialSchedule.resultProof=annualGameEvidenceProof(r.nextState.allStarResult);
 expect(()=>validateAnnualGameCandidate(base,request,r)).toThrow();
});
