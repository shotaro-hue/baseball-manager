// Fixed commercial conditions over ten schedule years, NOT ten game seasons.
import {writeFileSync} from 'node:fs';
import {createInitialTeams} from '../../../src/engine/bootstrapTeams';
import {createFarmRng} from '../../../src/engine/farmSchedule';
import {forecastInitialAnnualBudget,OPERATING_SURPLUS_BUDGET_SETTINGS} from '../../../src/engine/annualBudgetForecast';
import {getOpeningRosters} from '../../../src/data/playerMaster2026';
const old=Math.random;Math.random=createFarmRng(['cpu-reinforcement',20261130]);
const teams=createInitialTeams();Math.random=old;
const rows=[];
for(const scenario of ['initial','low-demand'])for(let season=2026;season<=2035;season++){
 const source=teams.map(t=>scenario==='initial'?t:{...t,popularity:0});
 const r=forecastInitialAnnualBudget(source,season,{...OPERATING_SURPLUS_BUDGET_SETTINGS,supports:teams.map(t=>({teamId:t.id,supportManYen:0}))});
 for(const t of source){
  const e=r.evidence.find(e=>e.teamId===t.id&&e.season===season),salary=[...t.players,...t.farm].reduce((n,p)=>n+p.salary,0);
  rows.push({scenario,season,teamId:t.id,revenue:e.revenue.min,operatingCosts:e.operatingCosts.min,
   resource:e.range.min,initialSalaryHeldConstant:salary,afterSalaryReference:e.range.min-salary});
 }
}
const rosters=getOpeningRosters();
const contracts=teams.flatMap(t=>[...t.players,...t.farm].filter(p=>p.contractYearsLeft>1).map(p=>{
 const fact=[...rosters[t.id].batters,...rosters[t.id].pitchers].find(x=>x.playerId===p.realPlayerId||x.name===p.name);
 return {teamId:t.id,name:p.name,salary:p.salary,years:p.contractYearsLeft,openingEvidence:p.openingContractEvidence,masterFact:fact?{contractEndYear:fact.contractEndYear,dataQuality:fact.dataQuality,salaryBasis:fact.salaryBasis,contractBasis:fact.contractBasis}:null};
}));
writeFileSync('docs/validation/cpu-finance-health/resources.json',JSON.stringify({scope:'Fixed-roster/profile resource sensitivity across ten schedules. No games, growth, contracts, turnover, debt service, market or payroll payments simulated.',rows,contracts},null,2)+'\n');
