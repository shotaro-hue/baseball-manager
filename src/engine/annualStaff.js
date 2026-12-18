import { economyRandomContext } from './economyRandom';
import { coachTerms, coachName, coachPolicyVersion, COACH_POLICY_VERSION, isAnnualCoachContract, projectCoachTeams } from './coachPolicy';
import { requiresYearEndGrowth, yearEndGrowthId, hasSeasonPosting } from './annualYearEndGrowth';
import { toAnnualState, projectAnnualWorld } from './contractEconomy';
import { assessAnnualStaffChange, quoteAnnualSpendingPlan } from './annualSpending';

const fail = message => { throw Error(message); };
const stable = value => JSON.stringify(value, (_, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const kinds = ['hire-coach', 'renew-coach', 'fire-coach'];
const fields = ['kind','saveId','epoch','baseRevision','season','teamId','role','grade','sourceId'].sort();
const operationId = r => JSON.stringify(['staff-contract',r.kind,r.saveId,r.epoch,r.baseRevision,r.season,r.teamId,r.role]);
export const staffSeason = world => world.year + Number(world.contractEconomy.clock.phase === 'offseason');
export function staffRequest(world, kind, { role, grade, sourceId = null }) {
  return { kind, saveId: world.saveId, epoch: world.contractEconomy?.epoch, baseRevision: world.contractEconomy?.revision,
    season: world.year, teamId: world.myId, role, grade, sourceId };
}
function normalize(r, version = COACH_POLICY_VERSION) {
  if (!r || stable(Object.keys(r).sort()) !== stable(fields) || !kinds.includes(r.kind)
    || !Number.isInteger(r.season) || r.season < 1 || r.season > 9999
    || !Number.isSafeInteger(r.baseRevision) || r.baseRevision < 0
    || (r.kind === 'hire-coach' ? r.sourceId !== null : typeof r.sourceId !== 'string' || !r.sourceId))
    fail('コーチ操作の種類・年度・入力を確認してください。');
  coachTerms(r.role, r.grade, version); return { ...r };
}
function contractFor(world, r, phase, previous, version) {
  const id = operationId(r), season = r.season + Number(phase === 'offseason'), terms = coachTerms(r.role,r.grade,version);
  const random = economyRandomContext(world.contractEconomy.randomRoot,
    { saveId:r.saveId,epoch:r.epoch,season:r.season,subjectId:r.teamId,operationId:id }, 'coach-name');
  return { id, kind:'specialist-coach', teamId:r.teamId, role:r.role, season, annualSalaryManYen:terms.annualSalaryManYen,
    coachId:previous?.coachId ?? id, coach:{ ...terms.coach, name:previous?.coach.name ?? coachName(random, version) },
    ...(previous ? { renewedFrom:previous.id } : {}) };
}
function change(world, contracts, r, phase, version = COACH_POLICY_VERSION) {
  const target = r.season + Number(phase === 'offseason'), previous = contracts.find(c => c.id === r.sourceId);
  if (r.kind !== 'hire-coach' && (!previous || previous.teamId !== r.teamId || previous.role !== r.role
    || previous.coach.grade !== r.grade || previous.endedBy)) fail('コーチの元契約が変更されています。');
  if (r.kind === 'fire-coach') {
    if (previous.season !== target) fail('解任する年度の有効なコーチ契約を選んでください。');
    return contracts.map(c => c.id === previous.id ? { ...c, endedBy:operationId(r) } : c);
  }
  if (r.kind === 'renew-coach' && previous.season !== target - 1) fail('直前年度のコーチ契約を選んでください。');
  if (contracts.some(c => c.teamId === r.teamId && c.season === target && c.role === r.role && !c.endedBy))
    fail('同じ職種のコーチはグレードを問わず1人だけ雇用できます。');
  return [...contracts, contractFor(world,r,phase,previous,version)];
}

// Reconstruct native staff from immutable transaction proofs. No second live roster.
export function inspectAnnualStaff(world) {
  const e=world.contractEconomy, provenIds=new Set(), contracts=[];
  let priorRevision=-1;
  for (const [index,t] of e.engine.transactions.entries()) {
    if (t.clubStaff === undefined) continue;
    const p=t.clubStaff, version=coachPolicyVersion(p.policyVersion), r=normalize(p.request, version);
    if (r.saveId!==world.saveId || r.epoch!==e.epoch || !world.teams.some(t=>t.id===r.teamId)
      || r.season>world.year || r.baseRevision>=e.revision || r.baseRevision<=priorRevision
      || !['preseason','offseason'].includes(p.phase) || t.id!==operationId(r) || t.signature!==stable(r))
      fail('コーチ契約の確定履歴が一致しません。');
    if (p.phase==='offseason' && e.cycle.transitionReceipts.some(t=>t.kind==='open-offseason'&&t.season===r.season)
      && !e.engine.transactions.slice(0,index).some(t=>t.id===yearEndGrowthId(r.season))
      && !hasSeasonPosting({...e.engine,transactions:e.engine.transactions.slice(0,index),
        postingApplications:(e.engine.postingApplications??[]).filter(p=>e.engine.transactions.slice(0,index).some(t=>t.id===p.id)),
        postingMarketResults:(e.engine.postingMarketResults??[]).filter(p=>e.engine.transactions.slice(0,index).some(t=>t.id===p.id)),
        postingDepartures:(e.engine.postingDepartures??[]).filter(p=>e.engine.transactions.slice(0,index).some(t=>t.id===p.id))},r.season))
      fail('年度末成長より前に翌年度コーチを変更できません。');
    const next=change(world,contracts,r,p.phase,version); contracts.splice(0,contracts.length,...next);
    priorRevision=r.baseRevision;provenIds.add(t.id);
  }
  const actual=e.staffContracts.filter(isAnnualCoachContract);
  if (stable(actual)!==stable(contracts)) fail('コーチの正式契約と取引履歴が一致しません。');
  for (const c of e.staffContracts) if (typeof c.id==='string'&&c.id.startsWith('["staff-contract",')&&!provenIds.has(c.id))
    fail('コーチの正式契約の確定履歴がありません。');
  const expected=projectCoachTeams(world.teams,e.staffContracts,world.year);
  for (let i=0;i<world.teams.length;i++) if (stable(expected[i].coaches)!==stable(world.teams[i].coaches))
    fail('コーチ効果の年度・担当者と正式契約が一致しません。');
}
export function staffChangeIssue(world) {
  const e=world.contractEconomy;
  if (!['preseason','offseason'].includes(e.clock.phase)) return 'コーチの採用・更新・解任はオフ〜開幕前に行ってください。';
  if (requiresYearEndGrowth(world)) return '年度末成長を保存してから翌年度コーチを変更してください。';
  const team=world.teams.find(t=>t.id===world.myId);
  if ((team?.coaches??[]).some(c=>!e.staffContracts.some(n=>isAnnualCoachContract(n)&&n.id===c.staffContractId
      &&n.teamId===world.myId&&n.season===world.year&&!n.endedBy))
    || e.staffContracts.some(c=>c.teamId===world.myId&&!isAnnualCoachContract(c)))
    return '旧コーチの契約・給与が未確認です。元データを保持し、正式なコーチ変更を保留しています。';
  return null;
}
export function reduceStaffRequest(world, request) {
  try {
    const state=toAnnualState(world), e=world.contractEconomy, r=normalize(request), id=operationId(r);
    if (r.saveId!==world.saveId || r.epoch!==e.epoch || r.teamId!==world.myId) fail('コーチ操作のセーブ・世代・球団が変更されています。');
    const receipt=state.transactions.find(t=>t.id===id);
    if (receipt) { if (receipt.signature!==stable(r)) fail('コーチ操作の履歴が一致しません。'); return {ok:true,world,replayed:true}; }
    if (r.baseRevision!==e.revision || r.season!==world.year) fail('状態が変更されています。コーチの条件を確認し直してください。');
    const issue=staffChangeIssue(world);if(issue)fail(issue);
    const native=e.staffContracts.filter(isAnnualCoachContract), changed=change(world,native,r,e.clock.phase);
    const staffContracts=[...e.staffContracts.filter(c=>!isAnnualCoachContract(c)),...changed];
    const spending={...state.spending,staffContracts}, q=assessAnnualStaffChange(state.spending,spending);
    if(!q.ok)fail('選手契約・留保を含む正式予算の残枠が不足しています。');
    const base={...world,contractEconomy:{...e,revision:e.revision+1,staffContracts}};
    const next=projectAnnualWorld(base,{...state,spending,transactions:[...state.transactions,{id,signature:stable(r),clubStaff:{request:r,phase:e.clock.phase,policyVersion:COACH_POLICY_VERSION}}]});
    toAnnualState(next);
    return {ok:true,world:next,replayed:false};
  }catch(error){return {ok:false,world,replayed:false,error:error.message};}
}
export function staffView(world) {
  const e=world.contractEconomy, season=staffSeason(world), issue=staffChangeIssue(world);
  const contracts=e.staffContracts.filter(c=>isAnnualCoachContract(c)&&c.teamId===world.myId);
  const team=world.teams.find(t=>t.id===world.myId);
  return {season,issue,unverifiedCoaches:(team?.coaches??[]).filter(c=>!contracts.some(n=>n.id===c.staffContractId&&n.season===world.year&&!n.endedBy)),contracts:contracts.filter(c=>c.season===season),
    expiring:contracts.filter(c=>c.season===season-1&&!c.endedBy&&!contracts.some(n=>n.renewedFrom===c.id)),
    row:quoteAnnualSpendingPlan({...e.engine.spending,staffContracts:e.staffContracts}).find(r=>r.teamId===world.myId&&r.season===season)};
}
