import { createSeasonContract } from '../../seasonContract';
// Explicit synthetic clubs/FA. Not a generated real-data market observation.
import { createAnnualNewGameWorld, fromAnnualState, toAnnualState, reduceEconomyCommand } from '../../contractEconomy';
import { economyPolicy } from './economyWorld';
import { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer } from '../../acquisitionDecisions';
import { advanceOffseasonTurn, offseasonTurnRequest } from '../../economyDecisions';
export function compensationWorld({ humanTeamId = 0, clubs = 3, count = 32, turn = 0, rank = 'A', exercise = 'first', counts = {} } = {}) {
  const person = (id, i) => ({ id, name: `選手${id}`, pos: i%4 === 0 ? '先発' : i%4 === 1 ? '捕手' : i%4 === 2 ? '遊撃手' : '一塁手',
    subtype: i%4 === 0 ? '先発' : undefined, isPitcher: i%4 === 0, salary: 1000, contractYearsLeft: 3, age: 23+i%12, potential: 70,
    batting: { contact: 60+i%20, power: 65, eye: 60, speed: 60, defense: 65, catching: 65, arm: 65 }, pitching: { velocity: 65, control: 65, breaking: 65, stamina: 65 } });
  const teams = Array.from({ length: clubs }, (_, id) => ({ id, name: `球団${id}`, league: id < 6 ? 'セ' : 'パ', wins: 80-id, losses: 60+id,
    players: Array.from({ length: Math.min(counts[id] ?? count,28) }, (_,i) => person(`${id}-${i}`,i)), farm: Array.from({ length: Math.max(0,(counts[id] ?? count)-28) }, (_,i) => person(`${id}-${i+28}`,i+28)) }));
  const free = { ...person('free',0), name: '補償対象FA', daysOnActiveRoster: 1080, entryType: '高卒', trust: 90, hometown: '東京',
    personality: { money: 100, winning: 0, playing: 0, hometown: 0, loyalty: 0, stability: 0, future: 0 } };
  let w = createAnnualNewGameWorld({ teams, faPool: [free], myId: humanTeamId, saveId: 'synthetic-compensation', season: 2026,
    policy: economyPolicy(teams,2026,1000000), randomRoot: { algorithmVersion: 1, seed: 'compensation' } });
  const e = w.contractEconomy;
  for (const key of ['authorizations','rosterRequirements']) {
    const rows = key === 'authorizations' ? e.engine.spending[key] : e.engine[key];
    rows.push(...rows.filter(r=>r.season === 2033).map(r=>({...r,season:2034})));
  }
  e.budgetPolicies.push(...e.budgetPolicies.filter(r=>r.season===2033).map(r=>({...r,season:2034})));
  e.clock = { season:2026, phase:'offseason', date:'2026-12-01', offseasonTurn:turn }; e.engine.spending.budgetSeason=2027;
  e.engine.faCompensationStandings = [{ season:2026, teams:teams.map(t=>({teamId:t.id,league:t.league,wins:t.wins,losses:t.losses})) }];
  w.faPool[0].isForeign = false;
  w.faPool[0].marketEntry = { id:'synthetic-domestic', kind:'domestic-fa', originTeamId:1, enteredDate:'2026-12-01', compensationRank:rank,
    ...(rank === 'A' || rank === 'B' ? { compensationBasis:{previousAnnualSalaryManYen:1000,exercise} } : {}) };
  return fromAnnualState(w,toAnnualState(w));
}
export function offerAndAnswer(w, teamId=0) {
  const reduce = teamId === w.myId ? reduceAcquisitionRequest : reduceCpuAcquisitionOffer;
  const r = reduce(w, acquisitionRequest(w, { type:'offer', ...(teamId !== w.myId ? {teamId} : {}), playerId:'free', salary:10000, years:3 }));
  if (!r.ok) throw Error(r.error); w=r.world;
  while(w.contractEconomy.clock.offseasonTurn < 37) {
    const result=advanceOffseasonTurn(w,offseasonTurnRequest(w));
    if(!result.ok) throw Error(result.error); w=result.world;
  }
  if (!w.contractEconomy.decisions.some(d=>d.status==='accepted')) throw Error('fixture offer was not accepted');
  return w;
}

// Nonempty formal multi-claim fixture for conflict/admission regression. The
// synthetic offseason entry predates native opening; missing standings stay missing.
export function competingCompensationWorld({ humanTeamId=0, recipientCount=40, sameRecipient=false, standings='missing', clubs=4, sourceCount=31, origins = null }={}) {
  const person=(id,ability)=>({id,name:id,pos:'一塁手',isPitcher:false,age:24,potential:ability,salary:1000,contractYearsLeft:3,
    batting:Object.fromEntries(['contact','power','eye','speed','defense','catching','arm'].map(k=>[k,ability]))});
  const teams=Array.from({length:clubs},(_,id)=>({id,name:`球団${id}`,league:'セ',wins:60-id,losses:83+id,draws:0,players:[],
    farm:Array.from({length:id===1?sourceCount:id>=2?recipientCount:1},(_,i)=>person(`${id}-${i}`,id===1?90:30))}));
  let w=createAnnualNewGameWorld({teams,faPool:[],myId:humanTeamId,saveId:'synthetic-competing',season:2026,
    policy: {...economyPolicy(teams,2026,1000000),...Object.fromEntries(Object.entries(economyPolicy(teams,2026,1000000)).map(([k,rows])=>[k,[...rows,...rows.filter(r=>r.season===2033).map(r=>({...r,season:2034}))]]))},
    randomRoot:{algorithmVersion:1,seed:'competing'}});
  w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:37};w.contractEconomy.engine.spending.budgetSeason=2027;
  if(standings!=='missing')w.contractEconomy.engine.faCompensationStandings=[{season:2026,teams:teams.map(t=>({teamId:t.id,league:t.league,wins:standings==='tie'?60:t.wins,losses:standings==='tie'?83:t.losses}))}];
  const apply=c=>{const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:c});if(!r.ok)throw Error(r.error);w=r.world;};
  const oldTeams=origins ?? (sameRecipient ? [2,2] : [2,3]);
  for(let i=0;i<oldTeams.length;i++){
    const p={...person(`competing-free-${i}`,80),isFA:true,entryType:'高卒',daysOnActiveRoster:1080,marketEntry:{id:`competing-market-${i}`,kind:'domestic-fa',enteredDate:'2026-11-01',originTeamId:oldTeams[i],compensationRank:'A',compensationBasis:{previousAnnualSalaryManYen:1000,exercise:'first'}}};
    w.faPool.push(p);
    const proposal={id:`bid${i}`,type:'sign',teamId:1,offeredDate:'2026-12-01',effectiveDate:'2027-02-01',marketEntry:p.marketEntry,
      contract:createSeasonContract({contractId:`competing-contract-${i}`,playerId:p.id,signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:1000,guaranteed:true,registrationType:'controlled'})};
    apply({id:`competing-offer-${i}`,type:'offer-fa',proposal});apply({id:`competing-accept-${i}`,type:'accept-fa',proposalId:proposal.id});
  }
  return fromAnnualState(w,toAnnualState(w));
}

export function preparedHumanCompensationWorld(kind='normal') {
  let w=competingCompensationWorld({humanTeamId:2,recipientCount:kind==='capacity'?69:40,sameRecipient:true,standings:'valid'});
  const apply=c=>{const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:c});if(!r.ok)throw Error(r.error);w=r.world;};
  const protectedPlayerIds=w.teams.find(t=>t.id===1).farm.slice(0,28).map(p=>p.id);
  for(const proposalId of ['bid0','bid1'])apply({id:`human-fixture-protect-${proposalId}`,type:'submit-fa-protection',proposalId,teamId:1,protectedPlayerIds});
  if(kind==='budget'||kind==='profit'){
    const season=kind==='budget'?2028:2027, approvedManYen=kind==='budget'?41500:40100;
    for(const rows of [w.contractEconomy.engine.spending.authorizations,w.contractEconomy.budgetPolicies])
      rows.find(r=>r.teamId===2&&r.season===season).approvedManYen=approvedManYen;
    if(kind==='profit')for(const [i,salary] of [[28,420],[29,650]])
      w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId===`1-${i}`).contract.annualSalaryManYen=salary;
  }
  return fromAnnualState(w,toAnnualState(w));
}

// Explicit cross-year query fixture using the existing join command. This does
// not exercise or implement the deferred spring/annual rollover builder.
export function historicalCompensationWorld() {
  let w=offerAndAnswer(compensationWorld({humanTeamId:1}));
  const proposalId=w.contractEconomy.engine.spending.faCompensations[0].proposalId;
  const apply=c=>{const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:c});if(!r.ok)throw Error(r.error);w=r.world;};
  apply({id:'historical-cash',type:'settle-fa-compensation',proposalId,teamId:1,method:'cash-only'});
  w.year=2027;w.contractEconomy.clock={season:2027,phase:'preseason',date:'2027-02-01',offseasonTurn:0};w.contractEconomy.cycle.season=2027;
  w=fromAnnualState(w,toAnnualState(w));apply({id:'historical-join',type:'join-fa',proposalId});
  w.contractEconomy.clock={season:2027,phase:'offseason',date:'2027-12-01',offseasonTurn:37};w.contractEconomy.engine.spending.budgetSeason=2028;
  for(const key of ['authorizations','rosterRequirements']){
    const rows=key==='authorizations'?w.contractEconomy.engine.spending[key]:w.contractEconomy.engine[key];
    rows.push(...rows.filter(r=>r.season===2034).map(r=>({...r,season:2035})));
  }
  w.contractEconomy.budgetPolicies.push(...w.contractEconomy.budgetPolicies.filter(r=>r.season===2034).map(r=>({...r,season:2035})));
  w=fromAnnualState(w,toAnnualState(w));
  for(const kind of ['domestic-fa','released']){
    const id=`current-${kind}`,p={...structuredClone(w.contractEconomy.engine.acquisitions[0].player),id,name:kind==='released'?'無関係な自由契約':'現年度CランクFA',isFA:true,
      marketEntry:{id:`market-${id}`,kind,enteredDate:'2027-12-01',...(kind==='domestic-fa'?{originTeamId:1,compensationRank:'C'}:{})}};
    w.faPool.push(p);
    const proposal={id:`offer-${id}`,type:'sign',teamId:0,offeredDate:'2027-12-01',effectiveDate:'2028-02-01',marketEntry:p.marketEntry,
      contract:createSeasonContract({contractId:`contract-${id}`,playerId:id,signedSeason:2027,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:1000,guaranteed:true,registrationType:'controlled'})};
    apply({id:`submit-${id}`,type:'offer-fa',proposal});apply({id:`accept-${id}`,type:'accept-fa',proposalId:proposal.id});
  }
  return fromAnnualState(w,toAnnualState(w));
}
