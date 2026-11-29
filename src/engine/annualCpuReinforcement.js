import { CPU_FA_BUDGET_RESERVE_RATIO, MIN_SALARY_IKUSEI, MIN_SALARY_SHIHAKA, MAX_SHIHAKA_TOTAL, MAX_ROSTER } from '../constants';
import { contractEmploymentAt } from './contractLedger';
import { createSeasonContract } from './seasonContract';
import { projectAnnualState, createAnnualAcquisitionPreview } from './annualTransactions';
import { quoteAnnualSpendingPlan, snapshotAnnualSpendingProposals } from './annualSpending';
import { validateMarketPlayer } from './annualAcquisitions';
import { ownedPlayers, isIkuseiPlayer } from './renewalRules';
import { ownedDraftCurrent } from './draftReports';
import { evaluateOrganizationNeeds } from './organizationNeeds';
import { evaluateRosterCapacity } from './rosterCapacity';
import { roleOf, roleComparison, CPU_ROSTER_TARGET, CONTINGENCY_UPDATE_MARGIN, reservesCatcherSlot } from './rosterPlanning';
import { activeMinimum, depthMinimum } from './cpuRosterCycle';
import { getFrontOfficePlanPublic } from './trade';
import { proficiencyAt, canAddToActiveRoster } from './rosterAutomation';
import { faCashCompensationManYen, requiresFaCompensation } from './faCompensation';

const order = (a,b) => JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0;
const sortIds = ids => [...new Set(ids)].sort(order);
const clone = x => JSON.parse(JSON.stringify(x));
const outfield = ['左翼手','中堅手','右翼手','外野手'];
const planningRole = p => p._reinforcementRole??(!p.isPitcher&&outfield.includes(p.pos)?'外野手':roleOf(p));
const roles = ['先発','中継ぎ','抑え','捕手','遊撃手','二塁手','三塁手','一塁手','外野手'];
const minimum = p => p.pos==='外野手'?3:activeMinimum(p);
const proficiency = (p,role) => role==='外野手'?Math.max(...outfield.map(pos=>proficiencyAt(p,pos))):proficiencyAt(p,role);
const layerRow = p => ({p:{...p,pos:planningRole(p)},current:p._reinforcementCurrent??ownedDraftCurrent(p),future:p._reinforcementFuture??p.potential});
const sample = role => ({isPitcher:['先発','中継ぎ','抑え'].includes(role),pos:role,subtype:role});
const round = n => Math.round(n*100)/100;

// Only official future employment and binding rookie reservations are strength.
// Assignment-only rookies and unanswered renewal/FA offers remain uncertain;
// their slots, money and guarantees are still charged by the common quote.
function nextRosters(state) {
  const people = new Map(state.teams.flatMap(ownedPlayers).map(p=>[p.id,p]));
  for(const p of state.draftContext.draftPool) if(!people.has(p.id)) people.set(p.id,p);
  for(const h of state.acquisitions??[]) if(!h.joinedDate) people.set(h.player.id,h.player);
  for(const h of state.faPersonnelMoves??[]) if(!h.joinedDate) people.set(h.player.id,h.player);
  const employed = contractEmploymentAt(state.spending.ledger,`${state.season+1}-02-01`);
  return state.teams.map(t=>{
    const future=new Map();
    const add=(p,registrationType,active=false)=>{
      if(!p)throw Error('来季契約の選手情報が見つかりません。');
      const development=registrationType===undefined?isIkuseiPlayer(p):registrationType==='development';
      future.set(p.id,{...p,isFA:false,isIkusei:development,育成:development,_nextActive:active&&!development});
    };
    for(const e of employed.filter(e=>e.teamId===t.id))add(people.get(e.contract.playerId),e.registrationType,t.players.some(p=>p.id===e.contract.playerId));
    for(const h of state.spending.reservations.filter(h=>h.kind==='rookie'&&h.proposal.teamId===t.id)) {
      const c=h.proposal.contract;
      if(c.startSeason<=state.season+1&&c.endSeason>=state.season+1&&!future.has(c.playerId))add(people.get(c.playerId),c.registrationType);
    }
    const all=[...future.values()].sort((a,b)=>order(a.id,b.id));
    const capacity=evaluateRosterCapacity(t,{...state.draftContext,teams:state.teams});
    const uncertain=sortIds([...ownedPlayers(t),...capacity.acceptedPicks,...capacity.acceptedDevelopmentPicks,
      ...state.spending.reservations.filter(h=>h.proposal.teamId===t.id).map(h=>({id:h.proposal.contract.playerId}))]
      .filter(p=>!future.has(p.id)).map(p=>p.id));
    const reserved=sortIds([...capacity.acceptedPicks.map(p=>p.id),...state.spending.reservations
      .filter(h=>h.proposal.teamId===t.id&&(h.proposal.contract.registrationType??(isIkuseiPlayer(people.get(h.proposal.contract.playerId))?'development':'controlled'))==='controlled')
      .map(h=>h.proposal.contract.playerId)].filter(id=>!future.has(id)));
    return {...t,players:all.filter(p=>p._nextActive),farm:all.filter(p=>!p._nextActive),
      nextRoster:{playerIds:all.map(p=>p.id),controlledCount:all.filter(p=>!isIkuseiPlayer(p)).length,
        developmentCount:all.filter(isIkuseiPlayer).length,uncertainPlayerIds:uncertain,reservedControlledPlayerIds:reserved}};
  });
}

function needsFor(team) {
  const all=ownedPlayers(team),controlled=all.filter(p=>!isIkuseiPlayer(p));
  const organization=evaluateOrganizationNeeds(team);
  return roles.map(role=>{
    const p=sample(role),peers=controlled.filter(x=>planningRole(x)===role),current=peers.map(layerRow);
    const comparison=roleComparison(current,p,minimum(p));
    const futureComparison=roleComparison(all.filter(x=>planningRole(x)===role).map(layerRow),p,minimum(p));
    const existing=Object.values(organization.roles??{}).find(r=>r.label===role);
    const countMinimum=Math.max(role==='外野手'?minimum(p)*2:depthMinimum(p),existing?.organizationMinimum??0);
    return {role,count:peers.length,developmentCount:all.filter(p=>isIkuseiPlayer(p)&&planningRole(p)===role).length,
      countMinimum,countShortage:Math.max(0,countMinimum-peers.length),operatingMinimum:minimum(p),
      currentBaseline:round(comparison.currentBaseline),futureBaseline:round(futureComparison.futureBaseline),
      abilityShortage:round(Math.max(0,60-comparison.currentBaseline)),
      youngCount:peers.filter(p=>(p.age??25)<=24).length,veteranCount:peers.filter(p=>(p.age??25)>=31).length};
  });
}

function additionValue(team,p,needs) {
  const mode=getFrontOfficePlanPublic(team).mode;
  const all=ownedPlayers(team),controlled=all.filter(p=>!isIkuseiPlayer(p));
  const evaluate=need=>{
    const fitness=p.isPitcher?100:proficiency(p,need.role);
    const current=ownedDraftCurrent(need.role==='外野手'?p:{...p,pos:need.role})*(.5+fitness/200);
    const future=(p.potential??60)*(.5+fitness/200);
    const currentGain=isIkuseiPlayer(p)?0:Math.max(0,current-need.currentBaseline);
    const youngGain=(p.age??25)<=24?Math.max(0,future-need.futureBaseline):0;
    const active=team.players.filter(x=>x.id!==p.id);
    // Allow a genuine foreign upgrade to replace a weaker foreign in its role.
    const replace=active.filter(x=>x.isForeign&&planningRole(x)===need.role&&ownedDraftCurrent(x)<current).sort((a,b)=>ownedDraftCurrent(a)-ownedDraftCurrent(b))[0];
    const operating=canAddToActiveRoster(p,active.filter(x=>x.id!==replace?.id));
    const countBonus=!isIkuseiPlayer(p)&&operating&&need.countShortage>0&&current>=50?20+5*Math.min(4,need.countShortage):0;
    const reasons=[];
    if(countBonus)reasons.push('organization-shortage');
    if(current>=50&&currentGain>=10&&operating)reasons.push('current-upgrade');
    if(future>=60&&youngGain>=10)reasons.push('future-upgrade');
    // Beyond the usual 67, preserve the existing strong-upgrade contingency.
    if(controlled.length>=CPU_ROSTER_TARGET&&!isIkuseiPlayer(p)&&!(need.role==='捕手'&&need.countShortage>0)
      &&need.count>=need.operatingMinimum&&currentGain<CONTINGENCY_UPDATE_MARGIN&&youngGain<CONTINGENCY_UPDATE_MARGIN) reasons.length=0;
    const currentWeight=mode==='contend'?1.4:mode==='rebuild'?.8:1;
    const futureWeight=mode==='rebuild'?.8:.4;
    const value=countBonus+(operating?currentGain*currentWeight:0)+youngGain*futureWeight-Math.max(0,(p.age??25)-32);
    return {role:need.role,current:round(current),currentGain:round(currentGain),futureGain:round(youngGain),future:round(future),countBonus,
      value:round(value),reasons,operating,replaceForeignId:replace?.id??null,...(!operating&&!isIkuseiPlayer(p)?{registrationReason:'active-registration-unavailable'}:{})};
  };
  // A utility player has one best use, never a separate person in each role.
  const options=needs.filter(n=>p.isPitcher?n.role===roleOf(p):!sample(n.role).isPitcher&&proficiency(p,n.role)>=50).map(evaluate);
  return options.sort((a,b)=>Number(b.reasons.length>0)-Number(a.reasons.length>0)||b.value-a.value||order(a.role,b.role))[0]
    ?? {role:roleOf(p),current:0,currentGain:0,futureGain:0,countBonus:0,value:0,reasons:[]};
}

function proposalFor(state,team,p,years) {
  const salary=Math.max(isIkuseiPlayer(p)?MIN_SALARY_IKUSEI:MIN_SALARY_SHIHAKA,p.salary);
  const id=JSON.stringify(['cpu-acquisition-evaluation',state.season,team.id,p.marketEntry?.id,p.id,years]);
  return {id,type:'sign',teamId:team.id,offeredDate:state.date,marketEntry:clone(p.marketEntry),effectiveDate:`${state.season+1}-02-01`,
    contract:createSeasonContract({contractId:JSON.stringify(['contract',id]),playerId:p.id,signedSeason:state.season,
      agreementPhase:'offseason',purpose:'acquisition',termYears:years,annualSalaryManYen:salary,guaranteed:true,
      registrationType:isIkuseiPlayer(p)?'development':'controlled'})};
}

const acquisitionScore = (value,proposal,compensation) => round(value/(1+proposal.contract.annualSalaryManYen/5000
  +compensation.cashManYen/5000+proposal.contract.annualSalaryManYen*(proposal.contract.termYears-1)/15000)
  -(compensation.personnelRisk?5:0));

// The same bounded term policy and official quote serve independent candidates
// and the sequential plan. A plan adds only its reserve policy to admission.
function candidateFor(state,team,p,needs,preview,{priorProposals=[],reserveRows,headroom,includeRows=false}={}) {
  const value=additionValue(team,p,needs),attempts=[];
  const result={playerId:p.id,teamId:team.id,name:p.name??String(p.id),...value,attempts,status:'skip'};
  if(state.spending.reservations.some(h=>h.kind==='offer'&&h.proposal.teamId===team.id&&h.proposal.contract.playerId===p.id))return {...result,reasons:['pending-offer']};
  if(!Number.isSafeInteger(p.salary)||p.salary<0)return {...result,status:'constrained',reasons:['market-salary-missing']};
  try {validateMarketPlayer(p);}catch(e){return {...result,status:'constrained',reasons:[e.message]};}
  const years=!isIkuseiPlayer(p)&&p.age<=28&&(value.currentGain>=10||value.futureGain>=10)?[2,1]:[1];
  for(const term of years) {
    const proposal=proposalFor(state,team,p,term);
    let cash;try {cash=faCashCompensationManYen(proposal);}catch{return {...result,proposal,status:'constrained',reasons:['compensation-basis-missing']};}
    const compensation={cashManYen:cash,personnelRisk:requiresFaCompensation(proposal),rank:p.marketEntry.compensationRank??null};
    const annualCosts=Array.from({length:term},(_,i)=>({season:state.season+1+i,salaryManYen:proposal.contract.annualSalaryManYen,
      compensationManYen:i===0?cash:0}));
    Object.assign(result,{proposal,annualCosts,compensation,totalSalaryManYen:proposal.contract.annualSalaryManYen*term});
    result.score=acquisitionScore(value.value,proposal,compensation);
    if(!value.reasons.length||result.score<=0)return {...result,reasons:['no-marginal-upgrade']};
    const slots=MAX_SHIHAKA_TOTAL-ownedPlayers(team).filter(p=>!isIkuseiPlayer(p)).length-team.nextRoster.reservedControlledPlayerIds.length;
    if(!isIkuseiPlayer(p)&&slots<=0)return {...result,status:'constrained',reasons:[...value.reasons,'roster-full-with-reservations']};
    const assigned={...team,players:team.players.map(p=>({...p,pos:planningRole(p)})),farm:team.farm.map(p=>({...p,pos:planningRole(p)}))};
    if(reservesCatcherSlot(assigned,{...p,pos:value.role},{remainingSlots:slots}))return {...result,status:'constrained',reasons:[...value.reasons,'catcher-reserve']};
    const q=preview.quote(proposal,priorProposals);
    const reserveIssue=q.ok&&reserveRows&&reserveIssueFor(team.id,reserveRows,q.rows,headroom);
    const ok=q.ok&&!reserveIssue;
    attempts.push({years:term,ok,...(!ok?{reason:q.ok?reserveIssue:q.error}:{})});
    if(ok)return {...result,status:'available',...(includeRows?{quoteRows:q.rows}:{})};
  }
  return {...result,status:'constrained',reasons:[...value.reasons,attempts.at(-1).reason]};
}
const statusOrder = {available:0,constrained:1,skip:2};
const ranked = candidates => candidates.sort((a,b)=>statusOrder[a.status]-statusOrder[b.status]||(b.score??-Infinity)-(a.score??-Infinity)||order(a.playerId,b.playerId)).map((c,i)=>({...c,priority:i+1}));

function reserveIssueFor(teamId,beforeRows,afterRows,headroom) {
  const before=new Map(beforeRows.filter(r=>r.teamId===teamId).map(r=>[r.season,r]));
  // Compare the common quote's financial rows, not contract dates. Salary,
  // compensation, existing holds and minimum-roster funding can offset each
  // other. Unchanged debt and improvements consume no additional contingency.
  return afterRows.some(row=>{
    const old=before.get(row.season);
    return row.teamId===teamId&&old&&Object.keys(row).some(k=>row[k]!==old[k])
      &&row.remainingManYen<old.remainingManYen
      &&row.remainingManYen<(headroom.get(row.season)??0)*CPU_FA_BUDGET_RESERVE_RATIO;
  })?'reinforcement-contingency':null;
}

function planFor(state,team,candidates,rows,preview) {
  let projected=team,planRows=rows;
  const playerIds=[],skipped=[],proposals=[],selections=[];
  // Hold the established 15% contingency of *available annual headroom*, not
  // the legacy wallet. All accounting itself stays inside the common quote.
  const headroom=new Map(rows.filter(r=>r.teamId===team.id).map(r=>[r.season,Math.max(0,r.remainingManYen)]));
  const remaining=new Map(candidates.filter(c=>c.status==='available').map(c=>[c.playerId,c]));
  while(remaining.size) {
    const needs=needsFor(projected);
    const choices=ranked([...remaining.values()].map(c=>{
      const p=state.faPool.find(p=>p.id===c.playerId),v=additionValue(projected,p,needs);
      return {...c,...v,score:acquisitionScore(v.value,c.proposal,c.compensation)};
    }));
    const choice=choices[0];remaining.delete(choice.playerId);
    const p=state.faPool.find(p=>p.id===choice.playerId);
    const {quoteRows,...c}=candidateFor(state,projected,p,needs,preview,
      {priorProposals:proposals,reserveRows:planRows,headroom,includeRows:true});
    if(c.status!=='available') {
      skipped.push({playerId:p.id,reason:c.status==='skip'?'need-covered':c.reasons.at(-1),attempts:c.attempts});continue;
    }
    planRows=quoteRows;
    playerIds.push(p.id);proposals.push(clone(c.proposal));selections.push({playerId:p.id,role:c.role,score:c.score,reasons:c.reasons,attempts:c.attempts});
    const addition={...p,isFA:false,_reinforcementRole:c.role,_reinforcementCurrent:c.current,_reinforcementFuture:c.future};
    if(p.isForeign&&c.operating) {
      // Share the actual foreign place (including the 4-of-one-side rule)
      // across the plan; a second arrival cannot spend the same place again.
      const displaced=projected.players.find(p=>p.id===c.replaceForeignId)
        ??(projected.players.length>=MAX_ROSTER?[...projected.players].filter(p=>!p.isForeign)
          .sort((a,b)=>ownedDraftCurrent(a)-ownedDraftCurrent(b)||order(a.id,b.id))[0]:null);
      projected={...projected,players:[...projected.players.filter(p=>p.id!==displaced?.id),addition],
        farm:[...projected.farm,...(displaced?[displaced]:[])]};
    }else projected={...projected,farm:[...projected.farm,addition]};
  }
  return {playerIds,proposals,selections,skipped,scope:'club-only-no-competition-or-consent'};
}

/** Read-only derived handoff for GM-01's later CPU offer stage. No persistence,
 * random draws, formal offers, acceptance, roster changes or settlements. */
export function evaluateCpuReinforcements(input,{humanTeamId}={}) {
  try {
    if(input.phase!=='offseason'||!input.teams.some(t=>t.id===humanTeamId))throw Error('オフシーズンと人間操作球団を確認してください。');
    const checked=projectAnnualState(input);
    const state={...checked,spending:snapshotAnnualSpendingProposals(checked.spending)};
    const teams=nextRosters(state),rows=quoteAnnualSpendingPlan(state.spending),preview=createAnnualAcquisitionPreview(state);
    const reports=teams.filter(t=>t.id!==humanTeamId).sort((a,b)=>order(a.id,b.id)).map(team=>{
      const needs=needsFor(team),candidates=ranked([...state.faPool].sort((a,b)=>order(a.id,b.id)).map(p=>candidateFor(state,team,p,needs,preview)));
      const plan=planFor(state,team,candidates,rows,preview);
      return {teamId:team.id,roster:team.nextRoster,mode:getFrontOfficePlanPublic(team).mode,needs,candidates,plan,
        decision:plan.playerIds.length?'reinforce':'pass',reason:!candidates.length?'empty-market':plan.playerIds.length?'marginal-upgrades':candidates.some(c=>c.status==='constrained')?'constraints-or-no-upgrade':'no-marginal-upgrade'};
    });
    // Return snapshots, never references that can mutate canonical sources.
    return clone({ok:true,season:state.season+1,teams:reports});
  }catch(e){return {ok:false,error:e.message};}
}
