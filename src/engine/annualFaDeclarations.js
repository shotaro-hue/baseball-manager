import { parseContractDate } from './contractCalendar';
import { contractEmploymentAt } from './contractLedger';
import { employmentContractId, isLegacyOpening } from './seasonContract';
import { getFaProgress, getLegacyFaProgress } from './contract';
import { initializePlayerEligibility, getHistoricalPlayerFaProgress } from './playerEligibility';
import { isIkuseiPlayer } from './rosterCapacity';
import { removeDepartingPlayers } from './tradeTransaction';
import { validateMarketPlayer } from './annualAcquisitions';
import { inspectAnnualOverseasDepartures } from './annualOverseasDepartures';

const fail = (message='FA宣言・元契約・資格・補償根拠・確定証跡を確認してください。') => { throw new Error(message); };
const id = n => (typeof n === 'string' && n.trim()) || (Number.isSafeInteger(n) && n >= 0);
const stable = value => JSON.stringify(value,(_,v)=>v && !Array.isArray(v) && typeof v==='object'
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
const day = (year,suffix) => `${String(year).padStart(4,'0')}-${suffix}`;
const owned = t => [...t.players,...t.farm];
const declarations = s => s.faDeclarations === undefined ? [] : s.faDeclarations;
const ordered = list => [...list].sort((a,b)=>stable(a.contractId)<stable(b.contractId)?-1:1);
export const isFaDeclarationCommand = c => c?.type === 'declare-fa';
export function normalizeFaDeclarationCommand(c) {
  if (!c || c.type!=='declare-fa' || ![c.id,c.teamId,c.playerId,c.contractId].every(id)
    || !['domestic-fa','overseas-fa'].includes(c.kind)
    || Object.keys(c).some(k=>!['id','type','teamId','playerId','contractId','kind'].includes(k))) fail();
  return {id:c.id,type:c.type,teamId:c.teamId,playerId:c.playerId,contractId:c.contractId,kind:c.kind};
}

// Explicit game history, not a claim about real-life FA exercises. Missing old
// v2/migration origins stay unknown. Initial market evidence survives acceptance.
export function nativeFaExerciseOrigins(world) {
  return [...world.contractEconomy.engine.spending.ledger.records.map(r=>({playerId:r.contract.playerId,sourceType:'contract',
    sourceId:employmentContractId(r.contract),basis:'native-new-game',count:0})),
  ...world.faPool.map(p=>({playerId:p.id,sourceType:'market',sourceId:p.marketEntry.id,sourceEntry:structuredClone(p.marketEntry),basis:'native-new-game',count:0}))];
}
function inspectOrigins(state) {
  const origins=state.faExerciseOrigins===undefined?[]:state.faExerciseOrigins,seen=new Set();
  if (!Array.isArray(origins)) fail();
  const saveId=state.economyIdentity?.saveId;
  const records=new Map(state.spending.ledger.records.map(r=>[employmentContractId(r.contract),r]));
  // This creation manifest is authoritative envelope metadata, not an origin
  // row. Old v2 saves cannot acquire a native zero merely by adding engine rows.
  const birth=state.faExerciseBirth;
  if (birth===undefined) { if(origins.length)fail('新規ゲームのFA行使出生証跡がありません。');return origins; }
  if (!birth || Object.keys(birth).sort().join(',')!=='marketPlayerIds,season,version' || birth.version!==1
    || !Number.isSafeInteger(birth.season) || birth.season<1 || birth.season>state.season || !Array.isArray(birth.marketPlayerIds)) fail();
  const initial=[...records.values()].filter(r=>r.actionId===JSON.stringify(['initial-sign',saveId,r.contract.playerId]));
  if(initial.some(r=>r.effectiveDate!==day(birth.season,'02-01') || r.contract.signedSeason!==birth.season))fail();
  const expectedTypes=new Map(initial.map(r=>[r.contract.playerId,'contract'])),birthIds=new Set([...expectedTypes.keys()].map(String));
  for(const playerId of birth.marketPlayerIds) {
    if(!id(playerId) || birthIds.has(String(playerId)))fail();
    birthIds.add(String(playerId));expectedTypes.set(playerId,'market');
  }
  if(origins.length!==expectedTypes.size)fail('新規ゲームのFA行使出生名簿と行使証跡が一致しません。');
  const legacyPlayers=new Set(state.spending.ledger.records.filter(r=>isLegacyOpening(r.contract)).map(r=>r.contract.playerId));
  for (const o of origins) {
    if (!o || !id(o.playerId) || seen.has(String(o.playerId)) || o.basis!=='native-new-game' || o.count!==0
      || !['contract','market'].includes(o.sourceType) || Object.keys(o).sort().join(',')!==(o.sourceType==='market'?'basis,count,playerId,sourceEntry,sourceId,sourceType':'basis,count,playerId,sourceId,sourceType')) fail();
    if(expectedTypes.get(o.playerId)!==o.sourceType)fail('新規ゲームのFA行使出生名簿にない選手です。');
    if (legacyPlayers.has(o.playerId)) fail('旧移行契約の行使歴を新規ゲームの0回へ変換できません。');
    seen.add(String(o.playerId));
    const expected=JSON.stringify([o.sourceType==='contract'?'initial-contract':'initial-market',saveId,o.playerId]);
    if (o.sourceId!==expected) fail();
    if (o.sourceType==='contract') {
      const r=records.get(o.sourceId);
      if (!r || isLegacyOpening(r.contract) || r.contract.playerId!==o.playerId
        || r.actionId!==JSON.stringify(['initial-sign',saveId,o.playerId])) fail();
    } else {
      // A birth record outlives delisting/relisting, retirement and acquisition.
      // Never require the original listing to remain live. Its immutable source
      // snapshot is seeded only at new-game construction and frozen on overwrite.
      if (records.get(JSON.stringify(['initial-contract',saveId,o.playerId]))?.actionId===JSON.stringify(['initial-sign',saveId,o.playerId])) fail();
      const date=parseContractDate(o.sourceEntry?.enteredDate);
      if(date.year!==birth.season || stable(o.sourceEntry)!==stable({id:o.sourceId,kind:'released',enteredDate:day(birth.season,'02-01')}))fail();
    }
  }
  return origins;
}
function exerciseFor(state,playerId,season,origins,player) {
  const origin=origins.find(o=>o.playerId===playerId);
  const prior=declarations(state).filter(d=>d.player?.id===playerId && d.season<season).sort((a,b)=>a.season-b.season);
  const openingCount=player?.eligibility?.fa.openingExerciseCount??0;
  const complete=!player?.eligibility || player.eligibility.fa.exerciseBasis?.coverage === 'complete';
  const countBefore=origin&&complete?openingCount+prior.length:null;
  return {origin:origin?structuredClone(origin):null,priorDeclarationIds:prior.map(d=>d.id),countBefore,
    countAfter:countBefore===null?null:countBefore+1,exercise:prior.length||openingCount?'repeat':origin&&complete?'first':'legacy-conservative-max'};
}
function employmentLookup(state) {
  const dates=new Map();
  return season=>{if(!dates.has(season))dates.set(season,contractEmploymentAt(state.spending.ledger,day(season,'11-30')));return dates.get(season);};
}
function classificationPlayers(state) {
  return [...state.teams.flatMap(owned),
    ...(state.offseasonDepartures??[]).map(d=>d.player),...(state.postingDepartures??[]).map(d=>d.player),...(state.retirementReservations??[]).flatMap(r=>r.finalization?[r.finalization.player]:[]),
    ...declarations(state).map(d=>d.player),...(state.acquisitions??[]).map(a=>a.player),
    ...(state.faPersonnelMoves??[]).map(m=>m.player),...state.faPool];
}
// Use cumulative days, never the post-exercise qualifying balance. Legacy
// players use the existing explicit 120->145/tenure and birth-date model;
// absence of its source information is not a zero-day/young-player advantage.
function rankingKeys(player,season) {
  if(player.eligibility===undefined && (
    (player.birthDate==null && (!Number.isSafeInteger(player.age) || player.age<0))
    || ((player.daysOnActiveRoster===undefined || (player.daysOnActiveRoster===0 && player.dataQuality?.serviceTime==='game-baseline-unknown'))
      && (!Number.isFinite(player.serviceYears) || player.serviceYears<0))
    || (player.daysOnActiveRoster!==undefined && (!Number.isFinite(player.daysOnActiveRoster) || player.daysOnActiveRoster<0))))
    fail('FA順位の累積登録日数・生年月日の根拠がありません。');
  const p=initializePlayerEligibility(player,{year:season});
  return {registrationDays:p.eligibility.fa.days,birthDate:p.birthDate};
}
const compareIds = (a,b) => typeof a===typeof b ? (a<b?-1:a>b?1:0) : (typeof a<typeof b?-1:1);
// FA regulation 10.2 still excludes foreign entrants exempted from the roster
// quota under agreement 82(4). Do not change their roster quota flag itself.
const rankForeign = p => Boolean(p.isForeign) || p.foreignQuotaStatus==='exempt';
const compareRank = (a,b) => b.annualSalaryManYen-a.annualSalaryManYen
  || a.registrationDays-b.registrationDays || (a.birthDate>b.birthDate?-1:a.birthDate<b.birthDate?1:0)
  || compareIds(a.playerId,b.playerId);
function rankingFor(state,teamId,season,at) {
  const metadata=at.metadata??=classificationPlayers(state);
  const members=at(season).filter(e=>e.teamId===teamId).map(e=>{
    const p=metadata.find(p=>p?.id===e.contract.playerId && p.contractId===employmentContractId(e.contract));
    if(!p)fail('年俸順位の元名簿・外国人区分を確認できません。');
    const isForeign=rankForeign(p);
    return {playerId:e.contract.playerId,contractId:employmentContractId(e.contract),annualSalaryManYen:e.annualSalaryManYen,
      registrationType:e.registrationType,isForeign,
      ...(e.registrationType==='controlled' && !isForeign ? rankingKeys(p,season) : {})};
  });
  return {ruleVersion:2,season,teamId,date:day(season,'11-30'),members:ordered(members)};
}
function inspectRanking(state,r,at) {
  const b=r.ranking;
  if (!b || b.season!==r.season || b.teamId!==r.teamId || b.date!==day(r.season,'11-30') || !Array.isArray(b.members)) fail();
  const actual=at(r.season).filter(e=>e.teamId===r.teamId).map(e=>({playerId:e.contract.playerId,contractId:employmentContractId(e.contract),
    annualSalaryManYen:e.annualSalaryManYen,registrationType:e.registrationType}));
  const currentRule=b.ruleVersion===2;
  if (stable(ordered(b.members.map(m=>{
    const {isForeign,...rest}=m;
    if(currentRule){delete rest.registrationDays;delete rest.birthDate;}
    return rest;
  })))!==stable(ordered(actual))
    || b.members.some(m=>typeof m.isForeign!=='boolean') || stable(ordered(b.members))!==stable(b.members)) fail();
  if(currentRule)for(const m of b.members) {
    if(m.registrationType==='controlled' && !m.isForeign) {
      if(!Number.isFinite(m.registrationDays) || m.registrationDays<0)fail();
      parseContractDate(m.birthDate);
      if(m.birthDate>=b.date)fail();
    } else if(m.registrationDays!==undefined || m.birthDate!==undefined)fail();
  }
  if (r.season===state.season || currentRule) {
    const historical=r.season!==state.season;
    // Current rosters keep accumulating service after the closing year. Only
    // same-season immutable departures can corroborate historical tie keys.
    const metadata=historical
      ? (at.historicalMetadata??=[...(state.offseasonDepartures??[]),...(state.postingDepartures??[]),...declarations(state),
        ...(state.retirementReservations??[]).filter(d=>d.finalization).map(d=>({season:d.season,player:d.finalization.player}))])
        .filter(d=>d.season===r.season).map(d=>d.player)
      : (at.metadata??=classificationPlayers(state));
    for (const member of b.members) {
      const p=metadata.find(p=>p?.id===member.playerId && p.contractId===member.contractId);
      if(historical && !p)continue;
      if (!p || (currentRule?rankForeign(p):Boolean(p.isForeign))!==member.isForeign) fail('FA順位の外国人区分が元名簿・退団証跡と一致しません。');
      if(currentRule && member.registrationType==='controlled' && !member.isForeign
        && stable(rankingKeys(p,r.season))!==stable({registrationDays:member.registrationDays,birthDate:member.birthDate}))
        fail('FA順位の累積登録日数・生年月日が元名簿・退団証跡と一致しません。');
    }
  }
  const own=b.members.find(m=>m.playerId===r.player.id && m.contractId===r.sourceContractId);
  if(!own || own.isForeign!==(currentRule?rankForeign(r.player):Boolean(r.player.isForeign)) || own.registrationType!=='controlled')fail();
  if(own.isForeign)return 'exempt';
  const peers=b.members.filter(m=>m.registrationType==='controlled' && !m.isForeign);
  const rank=n=>n<=3?'A':n<=10?'B':'C';
  if(currentRule)return rank(1+peers.filter(m=>compareRank(m,own)<0).length);
  // Frozen pre-normalization declarations keep their original rule and bytes.
  const first=1+peers.filter(m=>m.annualSalaryManYen>own.annualSalaryManYen).length;
  const last=first+peers.filter(m=>m.annualSalaryManYen===own.annualSalaryManYen).length-1;
  if(rank(first)!==rank(last))fail('同額年俸がFA補償ランク境界をまたぐため、宣言を確定できません。');
  return rank(first);
}
function expectedRecord(state,c,player,season,ranking,origins,at,legacy = false, historicalEvidence = false) {
  const source=state.spending.ledger.records.find(r=>employmentContractId(r.contract)===c.contractId);
  const e=at(season).find(e=>employmentContractId(e.contract)===c.contractId);
  const eligibility=legacy?getLegacyFaProgress(player):historicalEvidence?getHistoricalPlayerFaProgress(player):getFaProgress(player);
  if(!source || !e || e.teamId!==c.teamId || e.contract.playerId!==c.playerId || e.contract.endSeason!==season
    || e.registrationType!=='controlled' || player?.id!==c.playerId || player.contractId!==c.contractId
    || player.isRetired || player._retireNow || isIkuseiPlayer(player) || !eligibility.recorded
    || !eligibility[c.kind==='domestic-fa'?'domestic':'overseas'].eligible) fail('FA宣言の所属・満了契約・支配下区分・資格を確認してください。');
  const r={id:c.id,season,teamId:c.teamId,player:structuredClone(player),sourceContractId:c.contractId,sourceRecord:structuredClone(source),
    sourceAnnualSalaryManYen:e.annualSalaryManYen,kind:c.kind,notifiedDate:day(season,'12-01'),effectiveDate:day(season,'12-01'),
    eligibility,ranking:structuredClone(ranking),exercise:exerciseFor(state,c.playerId,season,origins,player)};
  const rank=inspectRanking(state,r,at);
  r.marketEntry={id:JSON.stringify([c.id,'fa-market']),kind:c.kind,enteredDate:r.notifiedDate,originTeamId:c.teamId,compensationRank:rank,
    ...(['A','B'].includes(rank)?{compensationBasis:{previousAnnualSalaryManYen:e.annualSalaryManYen,exercise:r.exercise.exercise}}:{})};
  return r;
}
const reason = d=>d.kind==='domestic-fa'?'国内FA宣言':'海外FA宣言';
const history = d=>({...d.player,exitYear:d.season,exitReason:reason(d),tenure:d.player.serviceYears??1,faDeclarationId:d.id,marketEntry:d.marketEntry});

export function inspectAnnualFaDeclarations(state) {
  const overseas = new Set(inspectAnnualOverseasDepartures(state).map(d => d.declarationId));
  const list=declarations(state),origins=inspectOrigins(state),at=employmentLookup(state),seen=new Set(),people=new Set();
  const contexts=state.faDeclarationContexts===undefined?[]:state.faDeclarationContexts;
  if(!Array.isArray(list) || !Array.isArray(contexts) || (state.version!==2 && (list.length||origins.length||contexts.length)))fail();
  const contextIds=new Set(),contextKeys=new Set();
  for(const b of contexts){
    const key=stable([b?.teamId,b?.season,b?.ruleVersion??1]);
    if(!b || !id(b.id) || contextIds.has(String(b.id)) || contextKeys.has(key)
      || (b.ruleVersion!==undefined && b.ruleVersion!==2)
      || Object.keys(b).sort().join(',')!==(b.ruleVersion===2?'date,id,members,ruleVersion,season,teamId':'date,id,members,season,teamId')
      || !list.some(d=>b.id===JSON.stringify([d.id,'fa-ranking']) && d.teamId===b.teamId && d.season===b.season && d.ranking?.id===b.id))fail();
    contextIds.add(String(b.id));contextKeys.add(key);
  }
  for(const d of list) {
    if(!d || !id(d.id) || seen.has(String(d.id)) || !Number.isInteger(d.season) || d.season<1 || d.season>state.season
      || (d.season===state.season && (state.phase!=='offseason' || state.date<d.notifiedDate)))fail();
    const identity=JSON.stringify([String(d.player?.id),d.season]);if(people.has(identity))fail();people.add(identity);seen.add(String(d.id));
    const receipts=state.transactions.filter(t=>t.id===d.id),receipt=receipts[0];let c;
    try{c=normalizeFaDeclarationCommand(JSON.parse(receipt?.signature));}catch{fail();}
    const context=contexts.find(b=>b.id===d.ranking?.id && b.teamId===d.teamId && b.season===d.season);
    if(!context || stable(context)!==stable(d.ranking))fail('FA年俸順位の独立した確定根拠が一致しません。');
    const expected=expectedRecord(state,c,d.player,d.season,context,origins,at,d.eligibility?.ruleVersion !== 2,
      d.eligibility?.evidenceVersion === undefined);
    if(receipts.length!==1 || c.id!==d.id || receipt.signature!==stable(c) || stable(receipt.faDeclaration)!==stable(d) || stable(expected)!==stable(d))fail();
    const alumni=state.teams.find(t=>t.id===d.teamId)?.history?.filter(p=>p.faDeclarationId===d.id)??[];
    if(alumni.length!==1 || stable(alumni[0])!==stable(history(d)))fail();
    const acquired=state.spending.resolvedReservations.some(h=>h.kind==='offer' && h.resolution==='accepted'
      && h.proposal.contract.playerId===d.player.id && stable(h.proposal.marketEntry)===stable(d.marketEntry));
    if(!acquired && !overseas.has(d.id)) {
      const p=state.faPool.find(p=>p.id===d.player.id && stable(p.marketEntry)===stable(d.marketEntry));
      if(!p || p.faDeclarationId!==d.id || p.contractId!==d.sourceContractId || p.isFA!==true || p.isWaiverReleased!==false
        || p.departureReason!==d.kind || p.faPreviousSalary!==d.sourceAnnualSalaryManYen || p.marketEntryReason!==reason(d)
        || p.faEnteredYear!==d.season || p.faOriginTeamId!==d.teamId)fail();
      validateMarketPlayer(p);
    }
  }
  for(const t of state.transactions) {
    let c;try{c=JSON.parse(t.signature);}catch{/* opaque legacy */}
    if((isFaDeclarationCommand(c)||t.faDeclaration!==undefined) && !seen.has(String(t.id)))fail();
  }
  for(const p of [...state.teams.flatMap(t=>t.history??[]),...state.faPool,...(state.acquisitions??[]).map(a=>a.player)])
    if(p?.faDeclarationId!==undefined && !list.some(d=>d.id===p.faDeclarationId && d.player.id===p.id))fail();
  return list;
}

export function createFaDeclaration(state,c,signature) {
  if(state.version!==2 || state.phase!=='offseason' || state.date!==day(state.season,'12-01'))fail('FA宣言は同年度12月1日のオフに確定してください。');
  const team=state.teams.find(t=>t.id===c.teamId),player=team && owned(team).find(p=>p.id===c.playerId);
  if(!player || declarations(state).some(d=>d.player.id===c.playerId && d.season===state.season))fail();
  if(state.spending.reservations.some(h=>h.proposal.contract.playerId===c.playerId))fail('回答待ちの正式留保を解決してからFA宣言してください。');
  if(state.spending.ledger.records.some(r=>r.contract.playerId===c.playerId && r.effectiveDate>state.date
    && contractEmploymentAt(state.spending.ledger,r.effectiveDate).some(e=>employmentContractId(e.contract)===employmentContractId(r.contract))))
    fail('受諾済み将来契約があるためFA宣言できません。');
  const at=employmentLookup(state),contexts=state.faDeclarationContexts??[];
  const ranking=contexts.find(b=>b.teamId===c.teamId && b.season===state.season && b.ruleVersion===2)
    ?? {id:JSON.stringify([c.id,'fa-ranking']),...rankingFor(state,c.teamId,state.season,at)};
  const d=expectedRecord(state,c,initializePlayerEligibility(player,{year:state.season}),state.season,ranking,inspectOrigins(state),at);
  const p={...d.player,salary:d.sourceAnnualSalaryManYen,isFA:true,isWaiverReleased:false,contractYearsLeft:0,marketEntry:d.marketEntry,
    faDeclarationId:d.id,departureReason:c.kind,marketEntryReason:reason(d),faPreviousSalary:d.sourceAnnualSalaryManYen,
    marketLastStats:player.stats,faEnteredYear:state.season,faOriginTeamId:team.id,faOriginTeamName:team.name,
    faOriginRoster:team.farm.some(p=>p.id===player.id)?'farm':'active'};
  return {...state,teams:state.teams.map(t=>t===team?{...removeDepartingPlayers(t,new Set([player.id])),history:[...(t.history??[]),history(d)]}:t),
    faDeclarationContexts:contexts.some(b=>b.id===ranking.id)?contexts:[...contexts,structuredClone(ranking)],
    faPool:[...state.faPool,p],faDeclarations:[...declarations(state),d],transactions:[...state.transactions,{id:c.id,signature,faDeclaration:structuredClone(d)}]};
}
