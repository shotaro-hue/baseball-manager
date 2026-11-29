import { expect } from 'vitest';
import { evaluateCpuReinforcements } from '../../annualCpuReinforcement';
import { createSeasonContract } from '../../seasonContract';
import { createContractLedger, applyContractLedgerAction } from '../../contractLedger';
export const json = x => JSON.parse(JSON.stringify(x));
export const freeze = x => { if(x && typeof x==='object') {Object.values(x).forEach(freeze); Object.freeze(x);} return x; };
export function player(id, role='先発', ability=65, extra={}) {
 const isPitcher=['先発','中継ぎ','抑え'].includes(role);
 return {id,name:String(id),pos:role,subtype:isPitcher?role:undefined,isPitcher,age:27,potential:ability,salary:1000,
  pitching:Object.fromEntries(['velocity','control','breaking','stamina'].map(k=>[k,ability])),
  batting:Object.fromEntries(['contact','power','eye','speed','defense','catching','arm'].map(k=>[k,ability])),...extra};
}
export const free = (id,role='先発',ability=75,extra={}) => player(id,role,ability,{isFA:true,
 marketEntry:{id:`listing-${id}`,kind:'released',enteredDate:'2026-12-01'},...extra});
export const success = r => {expect(r.ok,r.error).toBe(true);return r.state;};
export const report = s => {const r=evaluateCpuReinforcements(s,{humanTeamId:0});expect(r.ok,r.error).toBe(true);return r.teams.find(t=>t.teamId===1);};
export function fixture(roster=[player('owned')],pool=[free('starter'),free('outfield','左翼手',85)]) {
 const teams=[{id:0,players:[player('human')],farm:[]},{id:1,players:roster.slice(0,28),farm:roster.slice(28)}]
  .map(t=>({...t,budget:1,wins:80,losses:60,league:'C'}));
 let ledger=createContractLedger();
 for(const t of teams)for(const p of [...t.players,...t.farm])ledger=applyContractLedgerAction(ledger,{id:`initial-${p.id}`,type:'sign',teamId:t.id,effectiveDate:'2026-02-01',
  contract:createSeasonContract({contractId:`old-${p.id}`,playerId:p.id,signedSeason:2026,agreementPhase:'preseason',purpose:'acquisition',termYears:3,
   annualSalaryManYen:p.isIkusei||p.育成?240:1000,guaranteed:true,registrationType:p.isIkusei||p.育成?'development':'controlled'})});
 return {version:1,season:2026,phase:'offseason',date:'2026-12-01',transactions:[],teams,faPool:pool,
  draftContext:{draftPool:[],drafted:{},confirmedPicks:{}},
  rosterRequirements:teams.flatMap(t=>Array.from({length:7},(_,i)=>({teamId:t.id,season:2027+i,requiredControlledCount:1}))),
  spending:{version:1,budgetSeason:2027,ledger,reservations:[],resolvedReservations:[],oneOffCosts:[],
   authorizations:teams.flatMap(t=>Array.from({length:7},(_,i)=>({teamId:t.id,season:2027+i,approvedManYen:1000000,minimumRosterReserveManYen:0})))}};
}
