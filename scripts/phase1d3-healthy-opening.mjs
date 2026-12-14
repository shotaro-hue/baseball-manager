// Acceptance suffix only. All roster, contract, game and persistence work stays
// in the product reducers/producer and the existing CAS/cold-load runner.
import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';

export async function validateHealthyOpening({server,getWorld,play,out,report,checkpoint}) {
 const load=name=>server.ssrLoadModule(`/src/engine/${name}.js`);
 const {prepareTeamForGame,validateTeamRoster,applyManagementPolicy,applyEmergencyRosterMaintenance,ROSTER_AUTOMATION_MODES}=await load('rosterAutomation');
 const {selectFarmTeam}=await load('farmSelection');
 const {selectFarmUsage}=await load('farmSelectors');
 const {rankLeague,standingsContext}=await load('standings');
 const {contractEmploymentAt}=await load('contractLedger');
 const {readCareerGeneration}=await load('saveGenerations');
 const {compactCareerStats}=await load('careerStats');
 const old=JSON.parse(await readFile(`${out}/offseason.json`,'utf8'));
 const check=async()=>{
  const w=getWorld(),employment=contractEmploymentAt(w.contractEconomy.engine.spending.ledger,w.contractEconomy.clock.date);
  // Opening must already be legal. Later diagnostics use exactly the normal
  // pregame repair on copies, since a played game can injure a CPU regular.
  const ready=structuredClone(w.teams).map(t=>w.gameDay===1?t:t.id===w.myId?applyEmergencyRosterMaintenance(t):applyManagementPolicy(t,{teams:w.teams,gameDay:w.gameDay,includeRosterChanges:true,automationMode:ROSTER_AUTOMATION_MODES.FULL,farmUsage:selectFarmUsage(w.farmCompetition)}));
  const roster=ready.map(t=>{
   const validation=validateTeamRoster(t);
   if(!validation.valid)throw Error(`opening roster ${t.id}: ${validation.errors.join(', ')}`);
   for(const useDh of [false,true])prepareTeamForGame(t,useDh);
   const farm=selectFarmTeam(t,{round:w.gameDay,usage:selectFarmUsage(w.farmCompetition)});
   if(farm.status!=='ready')throw Error(`opening farm roster ${t.id}: ${JSON.stringify(farm.reasons)}`);
   for(const p of [...t.players,...t.farm]) {
    const jobs=employment.filter(e=>e.contract.playerId===p.id);
    if(jobs.length!==1||jobs[0].teamId!==t.id||jobs[0].annualSalaryManYen!==p.salary)throw Error(`opening employment ${p.id}`);
   }
   return {teamId:t.id,active:t.players.length,farm:t.farm.length,catchers:t.players.filter(p=>p.pos==='捕手').length,rotation:t.rotation.length,budget:t.budget,farmReady:true};
  });
  const archive=w.seasonHistory.annualOffseasons.find(a=>a.year===old.year);
  if(!isDeepStrictEqual(archive?.plan.playoff,old.offseasonPlan.playoff)||!isDeepStrictEqual(w.seasonHistory.championships,old.seasonHistory.championships))throw Error('opening past PS/championship changed');
  const standings=w.seasonHistory.standingsHistory.find(s=>s.year===old.year);
  for(const [league,key] of [['セ','central'],['パ','pacific']]) {
   const expected=rankLeague(old.teams,league,standingsContext(old.seasonHistory,old.allTeamResultsMap,old.year)).teams;
   if(!isDeepStrictEqual(standings?.[key]?.map(t=>[t.id,t.wins,t.losses,t.draws]),expected.map(t=>[t.id,t.wins,t.losses,t.draws])))throw Error(`opening past standings ${league}`);
  }
  const careers=new Map((await readCareerGeneration(w)).players),live=new Set([...w.teams.flatMap(t=>[...t.players,...t.farm]),...w.faPool].map(p=>String(p.id)));
  let careerCount=0,departureCount=0;
  for(const t of old.teams)for(const p of [...t.players,...t.farm].filter(p=>[p.stats,p.playoffStats].some(s=>['G','GS','PA','IP'].some(k=>(s?.[k]??0)>0)))) {
   const entries=careers.get(String(p.id))??[];
   const entry=entries.find(e=>e.year===old.year&&e.teamId===t.id);
   if(entry) {
    if(!isDeepStrictEqual(entry.stats,compactCareerStats(p.stats))||!isDeepStrictEqual(entry.playoffStats,compactCareerStats(p.playoffStats)))throw Error(`opening career changed ${p.id}`);
    careerCount++;
   } else {
    const departed=!live.has(String(p.id))&&w.teams.find(x=>x.id===t.id).history.find(x=>x.id===p.id&&x.exitYear===old.year);
    if(!departed||!isDeepStrictEqual(compactCareerStats(departed.stats),compactCareerStats(p.stats))||!isDeepStrictEqual(compactCareerStats(departed.playoffStats),compactCareerStats(p.playoffStats)))throw Error(`opening missing career ${p.id}`);
    departureCount++;
   }
  }
  return {year:w.year,gameDay:w.gameDay,revision:w.contractEconomy.revision,roster,careerCount,departureCount};
 };
 report.healthyOpening??={boundaries:[]};
 if(getWorld().gameDay===1)report.healthyOpening.boundaries.push({label:'before-opening',...await check()});
 while(getWorld().gameDay<=2) {
  const day=getWorld().gameDay;
  await play(1,true,day===1?'healthy-first-game':'healthy-second-game');
  const w=getWorld();
  if(w.gameDay!==day+1||w.teams.some(t=>t.wins+t.losses+t.draws!==day)||!w.gameResultsMap[day])throw Error('opening game did not complete');
  if(!w.gameResultsMap[day].log?.length||w.teams.some(t=>w.allTeamResultsMap[t.id]?.[day]?.outcome))throw Error('healthy opening requires played games, not unplayed outcomes');
  report.healthyOpening.boundaries.push({label:day===1?'first-game-cold':'second-game-cold',...await check()});
  await checkpoint({oldYear:old.year,playoff:old.offseasonPlan.playoff,championships:old.seasonHistory.championships,report});
 }
 if(getWorld().gameDay!==3)throw Error('healthy opening expects two formal next-year rounds');
 await check();
 await writeFile(`${out}/healthy-opening-report.json`,JSON.stringify(report.healthyOpening,null,2));
}
