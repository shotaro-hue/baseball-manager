import { beforeAll,expect,it } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { annualGameRequest,produceAnnualGames } from '../annualGameProgress';
let real;beforeAll(()=>{real=initialWorld(20261129);});
it.each(['human','cpu','both'])('keeps the formal world unchanged for undefined regular %s unavailability results',who=>{
 const w=structuredClone(real),pair=w.schedule[1].matchups.find(m=>[m.homeId,m.awayId].includes(w.myId));
 const cpu=pair.homeId===w.myId?pair.awayId:pair.homeId;
 w.teams.filter(t=>who==='both'?[w.myId,cpu].includes(t.id):t.id===(who==='human'?w.myId:cpu))
  .forEach(t=>[...t.players,...t.farm].forEach(p=>{p.injury='不能境界';p.injuryDaysLeft=30;}));
 const before=structuredClone(w);
 expect(()=>produceAnnualGames({snapshot:w,request:annualGameRequest(w,1),archiveRunId:'unavailable'})).toThrow();
 expect(w).toEqual(before);
});
