import { ownedPlayers } from './renewalRules';
import { yieldToBrowser } from './yieldToBrowser';
import { hasSavedAnnualDraftConference, resumeAnnualDraftWorld } from './annualDraftResume';
import { annualDraftProof, validateAnnualDraftEvidence } from './annualDraftEvidence';
import { toAnnualState, fromAnnualState } from './contractEconomy';
import { prepareAnnualDraftWorld } from './annualDraftPreparation';
import { draftRulesFor, draftParticipation } from './draftConference';
import { chooseDraftProspect, drawDraftWinner, draftRefused, rankDraftProspects } from './draftRules';
import { ensureDraftEvaluation, startDraftEvaluation, scoutDraftCandidate, rememberDraftReport } from './draftReports';
import { evaluateDraftContinuation } from './draftContinuation';
import { nextAnnualRosters } from './annualNextRosters';
import { quoteAnnualSpendingPlan } from './annualSpending';
import { applyAnnualTransaction, createAnnualRookiePreview, createAnnualRookieBatch } from './annualTransactions';
import { prepareRookieReservation, snapshotRookieOperationWorld } from './rookieContracts';
import { draftContractSalary } from './draftSalary';
import { evaluateRosterCapacity, isIkuseiPlayer, draftCapacityContext } from './rosterCapacity';
import { economyRandomContext } from './economyRandom';
import { cpuContractsId } from './annualCpuContracts';
import { faCompensationProgress } from './annualFaCompensation';
import { requiresYearEndGrowth } from './annualYearEndGrowth';

const fail = message => { throw Error(message); };
const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k,x[k]])) : x);
const receiptId = r => JSON.stringify(['annual-draft', r.season, r.baseRevision]);
const sorted = teams => [...teams].sort((a,b) => a.wins-b.wins);
// Completed pre-integration saves did not record native annual prerequisites.
// Keep those results authoritative; native openings and migrated conferences
// must satisfy the same chronology at every progression boundary.
function requiresDraftProgression(world) {
  return world.offseasonPlan?.draftViews?.lottery?.annualVersion===1
    ||world.contractEconomy.cycle.transitionReceipts.some(r=>r.kind==='open-offseason'&&r.season===world.year);
}
export function annualDraftRequest(world, action) {
  return { saveId:world.saveId, epoch:world.contractEconomy?.epoch, baseRevision:world.contractEconomy?.revision,
    season:world.year, action:structuredClone(action) };
}
export function annualDraftStartIssue(world,state) {
  const e=world.contractEconomy;
  if(e?.mode!=='annual'||e.clock.phase!=='offseason'||world.offseasonPlan?.year!==world.year)return '同年度のオフシーズンで準備してください。';
  if(requiresYearEndGrowth(world))return '先に年度末成長・要求年俸を保存してください。';
  if(!e.engine.transactions.some(t=>t.id===cpuContractsId(world.year)))return '先に契約画面でCPU契約整理を保存してください。';
  if(e.clock.offseasonTurn<37)return 'FA市場の最終回答（第37ターン）を先に確認してください。';
  return faCompensationProgress(state??toAnnualState(snapshotRookieOperationWorld(world))).issue;
}
function accepted(w,s=toAnnualState(w)) {
  return s.teams.flatMap(t=>{const q=evaluateRosterCapacity(t,{...s.draftContext,teams:s.teams});
    if(!q.ok)fail('新人指名の人数データを確認できません。');
    return [...q.acceptedPicks,...q.acceptedDevelopmentPicks].map(player=>({teamId:t.id,player}));});
}
// All unfunded assignments are quoted together through the real reservation
// rules, including existing FA/personnel/future contracts and unanswered money.
export function quoteAnnualDraftPicks(world) {
  try {
    let state=toAnnualState(world);
    for(const {teamId,player} of accepted(world,state)) {
      if(state.spending.reservations.some(h=>h.kind==='rookie'&&h.proposal.contract.playerId===player.id))continue;
      const id=JSON.stringify(['draft-quote',world.year,teamId,player.id]);
      const {proposal,draftPool}=prepareRookieReservation(state,teamId,player,id,world.year);
      const result=applyAnnualTransaction({...state,draftContext:{...state.draftContext,draftPool}},
        {id:JSON.stringify(['draft-quote-command',world.year,teamId,player.id]),type:'reserve-rookie',proposal});
      if(!result.ok)fail(result.error);state=result.state;
    }
    return {ok:true,rows:quoteAnnualSpendingPlan(state.spending)};
  } catch(error) {return {ok:false,error:error.message};}
}
export function annualRookieProgress(world,state=toAnnualState(world)) {
  const p=world.offseasonPlan;
  if(p?.year!==world.year)return {complete:false,draftComplete:false,entries:[],humanPending:[],cpuPending:[],issue:'同年度のドラフト準備が必要です。'};
  const holds=[...state.spending.reservations,...state.spending.resolvedReservations].filter(h=>h.kind==='rookie'&&h.proposal.contract.signedSeason===world.year);
  const declines=state.transactions.flatMap(t=>{try{const c=JSON.parse(t.signature);return c.type==='decline-rookie'?[c]:[];}catch{return [];}});
  const pool=p.draftResult?.pool??p.draftPool??[], current=new Set(pool.map(p=>p.id));
  const entries=accepted(world,state).map(({teamId,player})=>{
    const hold=holds.find(h=>h.proposal.teamId===teamId&&h.proposal.contract.playerId===player.id);
    return {teamId,player,status:hold?.resolution==='accepted'?'accepted':hold?'reserved':'undecided',
      contract:hold?.proposal.contract,effectiveDate:hold?.proposal.effectiveDate,
      salary:hold?.proposal.contract.annualSalaryManYen??draftContractSalary(player),development:isIkuseiPlayer(player),awaitingSpring:!!hold&&!hold.resolution};
  });
  for(const c of declines)if(current.has(c.playerId)&&!entries.some(e=>e.player.id===c.playerId)) {
    const player=pool.find(p=>p.id===c.playerId);entries.push({teamId:c.teamId,player,status:'declined',development:isIkuseiPlayer(player),awaitingSpring:false});
  }
  const humanPending=entries.filter(e=>e.status==='undecided'&&e.teamId===world.myId),cpuPending=entries.filter(e=>e.status==='undecided'&&e.teamId!==world.myId);
  const draftComplete=!!p.draftResult;
  const issue=!draftComplete?'ドラフトを完了してください。':humanPending.length?`自球団の新人${humanPending.length}人が未判断です。留保または辞退を選んでください。`
    :cpuPending.length?`CPU新人${cpuPending.length}人の契約処理を保存してください。`:null;
  return {draftComplete,entries,humanPending,cpuPending,complete:!issue,issue};
}
function conferenceOperations(base,source=toAnnualState(base)) {
  const preview=createAnnualRookiePreview(source);
  let planning,plannedPool,plannedDrafted;
  const stateFor=w=>({...source,teams:w.teams,draftContext:draftCapacityContext(w.offseasonPlan,w.year,w.teams)});
  function quotePicks(w,previous) {
    try {
      let state=stateFor(w);const proposals=[];
      for(const team of state.teams) {
        const q=evaluateRosterCapacity(team,{...state.draftContext,teams:state.teams});if(!q.ok)fail('新人指名の人数データを確認できません。');
        for(const player of [...q.acceptedPicks,...q.acceptedDevelopmentPicks]) {
          if(state.spending.reservations.some(h=>h.kind==='rookie'&&h.proposal.contract.playerId===player.id))continue;
          const prepared=prepareRookieReservation(state,team.id,player,JSON.stringify(['draft-quote',w.year,team.id,player.id]),w.year);
          proposals.push(prepared.proposal);state={...state,draftContext:{...state.draftContext,draftPool:prepared.draftPool}};
        }
      }
      return previous?preview.quoteIncremental(stateFor(previous).draftContext,state.draftContext,proposals):preview.quote(state.draftContext,proposals);
    }catch(error){return {ok:false,error:error.message};}
  }
function projection(world) {
  const pool=world.offseasonPlan.draftPool,drafted=world.offseasonPlan.draftViews?.draft?.drafted;
  if(planning&&pool===plannedPool&&drafted===plannedDrafted)return planning;
  plannedPool=pool;plannedDrafted=drafted;
  const state=stateFor(world),rows=quoteAnnualSpendingPlan(state.spending);
  return planning=nextAnnualRosters(state).map(t=>({...t,budget:rows.find(r=>r.teamId===t.id&&r.season===world.year+1)?.remainingManYen}));
}
function conference(world) {
  const p=world.offseasonPlan, pool=p.draftPool, lottery=p.draftViews?.lottery??{}, draft=p.draftViews?.draft??{};
  const teams=projection(world);
  // Binding holds already belong to nextAnnualRosters. Remove those duplicate
  // assignment copies only from the planner projection; never from the save.
  return {p,pool,lottery,draft,teams,rules:p.draftRules,evaluation:p.draftEvaluation,
    annualDraft:true,drafted:draft.drafted??{},endedTeams:draft.endedTeams??lottery.endedTeams??{}};
}
function saveViews(w,lottery,draft,extra={}) {
  return {...w,offseasonPlan:{...w.offseasonPlan,...extra,draftViews:{...w.offseasonPlan.draftViews,lottery,draft}}};
}
function nomination(w,teamId,playerId,first) {
  const previous=w;
  const c=conference(w),team=c.teams.find(t=>t.id===teamId),player=c.pool.find(p=>p.id===playerId);
  if(!team||!player||player._drafted||Object.hasOwn(c.drafted,playerId)
    ||w.teams.some(t=>ownedPlayers(t).some(p=>p.id===playerId)))fail('指名済み・不適格な候補です。');
  const participation=draftParticipation(team,c.pool,c.drafted,{...c,log:c.draft.log});
  if(!participation.eligible)fail(`指名できません：${participation.reason}`);
  if(!first) {
    const refused=teamId===w.myId&&draftRefused(player,true,randomFor(w,player.id,'refusal'));
    const drafted={...c.drafted,[player.id]:refused?'refused':teamId};
    const log=[...(c.draft.log??[]),{round:Math.floor((c.draft.pickIdx??0)/c.teams.length)+2,team:teamId,player:player.id,...(refused?{refused:true}:{})}];
    w=saveViews(w,c.lottery,{...c.draft,drafted,log,pickIdx:(c.draft.pickIdx??0)+1});
  } else {
    const pool=c.pool.map(p=>p.id===player.id?{...p,_drafted:true,_r1winner:teamId}:p);
    w=saveViews(w,{...c.lottery,confirmedPicks:{...c.lottery.confirmedPicks,[teamId]:playerId}},c.draft,{draftPool:pool});
  }
  const q=quotePicks(w,previous);if(!q.ok)fail(q.error);
  if(teamId===w.myId)w={...w,offseasonPlan:{...w.offseasonPlan,draftEvaluation:rememberDraftReport(w.offseasonPlan.draftEvaluation,playerId)}};
  return w;
}
function randomFor(w,subjectId,purpose) {
  return economyRandomContext(w.contractEconomy.randomRoot,{saveId:w.saveId,epoch:w.contractEconomy.epoch,season:w.year,
    subjectId,operationId:JSON.stringify(['draft',w.contractEconomy.revision,w.offseasonPlan.draftViews?.lottery?.hazureRound??0])},purpose);
}
function* cpuChoice(w,teamId,first,available) {
  const c=conference(w),team=c.teams.find(t=>t.id===teamId),pool=available??c.pool.filter(p=>!p._drafted&&!Object.hasOwn(c.drafted,p.id));
  const round=first?1:Math.floor((c.draft.pickIdx??0)/c.teams.length)+2;
  const context={...c,draftPool:c.pool,log:c.draft.log};
  const continuation=draftRulesFor(c.rules).version===2?evaluateDraftContinuation(team,pool,round,[],context):null;
  const pick=chooseDraftProspect(team,pool,round,[],{...context,continuation});
  if(!pick)return {reason:continuation?.reason??'no-upgrade'};
  const alternatives=rankDraftProspects(team,continuation?.candidates??pool,round,[],context).map(r=>r.p);
  let lastFailure;
  for(const candidate of [pick,...alternatives.filter(p=>p.id!==pick.id)]) {
    yield;
    try {nomination(w,teamId,candidate.id,first);return {pick:candidate};}catch(error) { lastFailure=error.message; }
  }
  return {reason:/登録枠|人数/.test(lastFailure)?'roster-full':/余力|予算|年俸/.test(lastFailure)?'rookie-budget':'formal-rejection',detail:lastFailure};
}
function finish(w) {
  const c=conference(w);
  return saveViews(w,{...c.lottery,phase:'done'},{...c.draft,done:true},
    {draftResult:{pool:c.pool,drafted:c.drafted},resumeScreen:'draft_review'});
}
function* advanceCpu(w,auto=false) {
  // Finite order: each attempt either increments pickIdx or ends this club.
  for(let i=0;i<10*w.teams.length+1;i++) {
    yield;
    const c=conference(w),idx=c.draft.pickIdx??0,max=(draftRulesFor(c.rules).maxPicks-1)*c.teams.length;
    if(idx>=max)return finish(w);
    const team=sorted(c.teams)[idx%c.teams.length];
    const participation=draftParticipation(team,c.pool,c.drafted,{...c,log:c.draft.log});
    if(!participation.eligible) {w=saveViews(w,c.lottery,{...c.draft,pickIdx:idx+1});continue;}
    if(team.id===w.myId&&!auto)return w;
    const result=yield* cpuChoice(w,team.id,false);
    if(result.pick)w=nomination(w,team.id,result.pick.id,false);
    else w=saveViews(w,c.lottery,{...c.draft,pickIdx:idx+1,endedTeams:{...c.endedTeams,[team.id]:result.reason},endDetails:{...c.draft.endDetails,[team.id]:result.detail}});
  }
  fail('ドラフト処理の有限上限を超えました。');
}
function* nominateRound(w,playerId,auto=false,end=false) {
  let c=conference(w),nominations={},ended={...c.endedTeams},endDetails={...c.draft.endDetails};
  const confirmed=new Set(Object.keys(c.lottery.confirmedPicks??{})),available=c.pool.filter(p=>!p._drafted);
  const active=(c.lottery.activeTeams??sorted(c.teams).map(t=>t.id)).filter(id=>!confirmed.has(String(id))&&!ended[id]);
  if(active.includes(w.myId)&&!end&&!auto&&playerId==null)fail('自球団の候補または選択終了を指定してください。');
  for(const teamId of active) {
    if(teamId===w.myId&&end) {ended[teamId]='manual';continue;}
    if(teamId===w.myId&&!auto) {nomination(w,teamId,playerId,true);nominations[teamId]=playerId;}
    else {const result=yield* cpuChoice(w,teamId,true,available);if(result.pick)nominations[teamId]=result.pick.id;else {ended[teamId]=result.reason;endDetails[teamId]=result.detail;}}
  }
  const groups=new Map();for(const [tid,pid] of Object.entries(nominations)){if(!groups.has(pid))groups.set(pid,[]);groups.get(pid).push(w.teams.find(t=>String(t.id)===tid).id);}
  const conflicts=[...groups].filter(([,ids])=>ids.length>1).map(([pid,tids])=>({pid,tids}));
  if(nominations[w.myId]!=null)w={...w,offseasonPlan:{...w.offseasonPlan,
    draftEvaluation:rememberDraftReport(w.offseasonPlan.draftEvaluation,nominations[w.myId])}};
  w=saveViews(w,{...c.lottery,nominations,conflicts,phase:'lottery',endedTeams:ended,auto}, {...c.draft,endedTeams:ended,endDetails});
  for(const [pid,tids] of groups)if(tids.length===1)w=nomination(w,tids[0],pid,true);
  return conflicts.length?w:yield* nextRound(w,[]);
}
function* nextRound(w,losers) {
  const c=conference(w);
  if(losers.length) {
    if((c.lottery.hazureRound??0)>=c.pool.length)fail('外れ指名の上限に到達しました。');
    return saveViews(w,{...c.lottery,phase:'select',lotteryLosers:[],activeTeams:losers,hazureRound:(c.lottery.hazureRound??0)+1,conflicts:[]},c.draft);
  }
  return yield* advanceCpu(saveViews(w,{...c.lottery,phase:'done',conflicts:[]},c.draft,{resumeScreen:'draft'}),c.lottery.auto);
}
function* drawRound(world) {
  const c=conference(world);
  const losers=[...(c.lottery.lotteryLosers??[])],results=[];
  for(const {pid,tids} of c.lottery.conflicts) {
    const winner=drawDraftWinner(tids,randomFor(world,pid,'lottery'));
    world=nomination(world,winner,pid,true);losers.push(...tids.filter(id=>id!==winner));results.push({player:pid,winner,teams:tids});
  }
  const now=conference(world);world=saveViews(world,{...now.lottery,results:[...(now.lottery.results??[]),...results]},now.draft);
  world=yield* nextRound(world,losers);
  return world;
}
  return {conference,finish,advanceCpu,nomination,nominateRound,drawRound,saveViews};
}
function* annualDraftSteps(world,r) {
  const original=world;let cpuRookies;
  try {
    const e=world.contractEconomy;
    if(!r||Object.keys(r).sort().join(',')!=='action,baseRevision,epoch,saveId,season'||r.saveId!==world.saveId||r.epoch!==e?.epoch||r.season!==world.year
      ||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0||r.baseRevision>e.revision)fail('ドラフトのセーブ・世代・年度を確認してください。');
    const a=r.action,fields={resume:[],prepare:[],start:[],nominate:['playerId'],draw:[],pick:['playerId'],end:[],auto:[],scout:['playerId'],allocation:['pitcher'], 'cpu-contracts':[],handoff:[]};
    if(!a||!Object.hasOwn(fields,a.type)||Object.keys(a).some(k=>k!=='type'&&!fields[a.type].includes(k)))fail('ドラフト操作を確認してください。');
    const id=receiptId(r),prior=e.engine.transactions.find(t=>t.id===id),signature=stable(r);
    world=snapshotRookieOperationWorld(world);
    const validatedState=toAnnualState(world); validateAnnualDraftEvidence(world);
    if(prior){if(prior.signature!==signature)fail('同じ操作IDの内容が異なります。');return {ok:true,world:original,replayed:true};}
    if(r.baseRevision!==e.revision)fail('ドラフトのrevisionが古くなっています。');
    const {conference,finish,advanceCpu,nomination,nominateRound,drawRound,saveViews}=['prepare','cpu-contracts','handoff'].includes(a.type)?{}:conferenceOperations(world,validatedState);
    if(e.clock.phase!=='offseason'||world.offseasonPlan?.year!==world.year||world.offseasonPlan.draftApplied)fail('冬の正式ドラフトで操作してください。');
    if(!['prepare','allocation','scout','cpu-contracts','handoff'].includes(a.type)
      ||a.type==='handoff'&&requiresDraftProgression(world)) {
      const issue=annualDraftStartIssue(world,validatedState);if(issue)fail(issue);
    }
    if(a.type==='resume') {
      if(!hasSavedAnnualDraftConference(world.offseasonPlan))fail('再開する保存済みの会議がありません。');
      world=resumeAnnualDraftWorld(prepareAnnualDraftWorld(world));
      const c=conference(world);if(c.draft.done&&!world.offseasonPlan.draftResult)world=finish(world);
      else if(c.lottery.phase==='done'&&!world.offseasonPlan.draftResult)world=yield* advanceCpu(world);
    } else if(a.type==='prepare') {
      if(requiresYearEndGrowth(world))fail('先に年度末成長を保存してください。');
      world=prepareAnnualDraftWorld(world);
      const p=world.offseasonPlan;
      if(!p.draftResult&&!p.draftViews?.lottery?.phase&&p.draftViews?.draft?.pickIdx==null)
        world={...world,offseasonPlan:{...p,resumeScreen:'draft_preview'}};
    } else if(a.type==='cpu-contracts') {
      if(!world.offseasonPlan.draftResult)fail('先にドラフトを完了してください。');
      let state=validatedState;const rows=[],batch=createAnnualRookieBatch(state);
      for(const entry of annualRookieProgress(world,validatedState).cpuPending) {
        yield;
        const childId=type=>JSON.stringify(['human-rookie',world.saveId,e.epoch,e.revision,world.year,entry.teamId,type,entry.player.id]);
        const id=childId('reserve');let result,reason='正式な給与・予算・登録枠の審査を通過';
        try {
          const {proposal,draftPool}=prepareRookieReservation(state,entry.teamId,entry.player,id,world.year);
          result=batch.apply({id,type:'reserve-rookie',proposal},{...state.draftContext,draftPool});
        } catch(error) {result={ok:false,error:error.message};}
        let outcome='reserved',transactionId=id;
        if(!result.ok) {
          reason=result.error;outcome='declined';transactionId=childId('decline');
          result=batch.apply({id:transactionId,type:'decline-rookie',teamId:entry.teamId,playerId:entry.player.id});
        }
        if(!result.ok)fail(result.error);state=result.state;
        rows.push({teamId:entry.teamId,playerId:entry.player.id,outcome,reason,transactionId});
      }
      world=fromAnnualState(world,batch.finish());cpuRookies=rows;
    } else if(a.type==='handoff') {
      const progress=annualRookieProgress(world,validatedState);if(!progress.complete)fail(progress.issue);
      const issue=faCompensationProgress(validatedState).issue;if(issue)fail(issue);
      world={...world,contractEconomy:{...world.contractEconomy,cycle:{...world.contractEconomy.cycle,stage:'ready-for-spring'}}};
    } else {
      if(world.offseasonPlan.draftResult)fail('正式ドラフトは完了済みです。');
      const c=conference(world);if(!c.pool||!c.evaluation)fail('先に新人候補を準備してください。');
      if(!['allocation','scout','start'].includes(a.type)&&c.lottery.annualVersion!==1)fail('保存済みの会議を再開してください。');
      if(a.type==='allocation') {
        if(c.evaluation.locked||!Number.isInteger(a.pitcher)||a.pitcher<10||a.pitcher>90)fail('観測開始後の配分変更はできません。');
        const allocation={pitcher:a.pitcher,batter:100-a.pitcher};
        world={...world,offseasonPlan:{...c.p,draftAllocation:allocation,draftEvaluation:ensureDraftEvaluation({existing:{...c.evaluation,allocation},teams:world.teams,pool:c.pool,year:world.year,myId:world.myId})}};
      } else if(a.type==='scout') {
        const evaluation=scoutDraftCandidate(c.evaluation,c.pool,a.playerId);
        if(evaluation===c.evaluation)fail('調査済み、または調査ポイントがありません。');
        world={...world,offseasonPlan:{...c.p,draftEvaluation:evaluation}};
      } else if(a.type==='start') {
        if(hasSavedAnnualDraftConference(world.offseasonPlan))fail('保存済みの会議を再開してください。');
        world=saveViews(world,{...c.lottery,annualVersion:1,phase:'select',activeTeams:sorted(c.teams).map(t=>t.id),confirmedPicks:{},hazureRound:0},c.draft,
          {draftEvaluation:startDraftEvaluation(c.evaluation,c.pool),resumeScreen:'draft_lottery'});
      } else if(a.type==='draw') {
        if(c.lottery.phase!=='lottery'||!c.lottery.conflicts?.length)fail('未抽選の競合がありません。');
        world=yield* drawRound(world);
      } else if(c.lottery.phase==='select'&&['nominate','end','auto'].includes(a.type)) {
        world=yield* nominateRound(world,a.playerId,a.type==='auto',a.type==='end');
      } else if(c.lottery.phase==='done'&&['pick','end','auto'].includes(a.type)) {
        const team=sorted(c.teams)[(c.draft.pickIdx??0)%c.teams.length];
        if(team?.id!==world.myId)fail('自球団の指名順ではありません。');
        if(a.type==='end')world=saveViews(world,c.lottery,{...c.draft,endedTeams:{...c.endedTeams,[world.myId]:'manual'},pickIdx:(c.draft.pickIdx??0)+1});
        else if(a.type==='pick')world=nomination(world,world.myId,a.playerId,false);
        world=yield* advanceCpu(world,a.type==='auto');
      } else fail('現在の会議段階では実行できません。');
    }
    if(a.type==='auto')for(let i=0;!world.offseasonPlan.draftResult;i++) {
      if(i>world.offseasonPlan.draftPool.length+1)fail('自動指名の有限上限に到達しました。');
      const c=conference(world);
      world=c.lottery.phase==='lottery'?yield* drawRound(world):c.lottery.phase==='select'?yield* nominateRound(world,null,true):yield* advanceCpu(world,true);
    }
    const current=world.contractEconomy;
    world={...world,contractEconomy:{...current,revision:current.revision+1,engine:{...current.engine,transactions:[...current.engine.transactions,{id,signature,annualDraft:annualDraftProof(world),...(cpuRookies?{cpuRookies}:{})}]}}};
    world=fromAnnualState(world,toAnnualState(world));
    return {ok:true,world,replayed:false};
  } catch(error){return {ok:false,world:original,replayed:false,error:error.message};}
}

export function reduceAnnualDraftRequest(world,request) {
  const steps=annualDraftSteps(world,request);let step;
  do {step=steps.next();}while(!step.done);
  return step.value;
}
export async function reduceAnnualDraftRequestAsync(world,request) {
  await yieldToBrowser();
  const steps=annualDraftSteps(world,request);let step,lastYield=performance.now();
  while(!(step=steps.next()).done) {
    if(performance.now()-lastYield>=16){await yieldToBrowser();lastYield=performance.now();}
  }
  return step.value;
}
