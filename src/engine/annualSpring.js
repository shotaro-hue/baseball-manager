import { regularSeasonProgress } from './seasonProgress';
import { projectCoachTeams } from './coachPolicy';
import { yieldToBrowser } from './yieldToBrowser';
import { recordedSpringFinances, springFinanceProof, isNativeInitialSeason } from './annualSpringEvidence';
import { rankLeague, standingsContext } from './standings';
import { annualDraftProof } from './annualDraftEvidence';
import { toAnnualState, fromAnnualState } from './contractEconomy';
import { annualRookieProgress, annualDraftStartIssue } from './annualDraft';
import { validateEconomySave } from './economyPersistence';
import { faCompensationProgress } from './annualFaCompensation';
import { yearEndGrowthId } from './annualYearEndGrowth';
import { yearEndRetirementsId } from './annualYearEndRetirements';
import { postingApplicationViews } from './annualPostingApplications';
import { postingPhaseId } from './annualPostingPhase';
import { cpuContractsId } from './annualCpuContracts';
import { createAnnualSpringJoinBatch, projectAnnualState } from './annualTransactions';
import { contractEmploymentAt, closeContractLedgerThrough } from './contractLedger';
import { projectEmploymentPlayer } from './seasonContract';
import { economyClockFor } from './economyCalendar';
import { inspectAnnualAcquisitions } from './annualAcquisitions';
import { inspectFaPersonnelMoves } from './faPersonnel';
import { draftCapacityContext, isIkuseiPlayer } from './rosterCapacity';
import { appendCareerEntryToPlayer, getCareerEntryKey, makeCareerEntry } from './careerStats';
import { hasRecordedFirstTeamSeason } from './seasonParticipants';
import { prepareOffseasonFreeAgent } from './offseasonMarket';
import { emptyStats } from './playerCore';
import { startClubFinance } from './clubFinance';
import { pruneRosterReferences } from './offseasonReview';
import { buildFullRosterPlan } from './rosterAutomation';
import { generateSeasonSchedule, calcAllStarTriggerDay } from './scheduleGen';
import { SEASON_PARAMS, getDefaultParams } from '../data/scheduleParams';
import { nextSeasonMatchHistory } from './matchHistory';
import { advanceFarmYear, validateFarmSaveState } from './farmMigration';
import { economyRandomContext } from './economyRandom';
import { generateSpringTraining } from './springTraining';
import { clamp, rng } from '../utils';
import { generateForeignFaPool } from './player';
import { FOREIGN_FA_COUNT_MIN, FOREIGN_FA_COUNT_MAX, CAMP_MIN_CONDITION } from '../constants';

const kind = 'annual-spring';
const fail = message => { throw Error(message); };
const stable = v => JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const springTransitionId = (world, year = world.year) => JSON.stringify([world.saveId, world.contractEconomy.epoch, year, kind]);
export const springTransitionRequest = world => ({ saveId: world.saveId, epoch: world.contractEconomy?.epoch,
  season: world.year, baseRevision: world.contractEconomy?.revision });
const native = w => w.offseasonPlan?.draftViews?.lottery?.annualVersion === 1
  || w.contractEconomy.cycle.transitionReceipts.some(r => r.kind === 'open-offseason' && r.season === w.year);

// Same engine gate is used by the review UI, builder and persisted year boundary.
export function springTransitionIssue(world, state = toAnnualState(world)) {
  const e = world.contractEconomy;
  if (e.clock.phase !== 'offseason' || world.offseasonPlan?.year !== world.year) return '同年度のオフシーズンで翌春への準備をしてください。';
  if (native(world)) {
    for (const [id, label] of [[yearEndRetirementsId(world.year), '年度末の引退判断'], [yearEndGrowthId(world.year), '年度末成長・要求年俸'],
      [postingPhaseId(world.year), '海外挑戦'], [cpuContractsId(world.year), 'CPU契約整理']])
      if (!state.transactions.some(t => t.id === id)) return `${label}を先に保存してください。`;
    const issue = annualDraftStartIssue(world, state); if (issue) return issue;
    if (!state.transactions.some(t => { try { const r=JSON.parse(t.signature); return t.annualDraft && r.season===world.year && r.action?.type==='handoff'; } catch { return false; } }))
      return '新人契約画面で正式な春引き渡しを保存してください。';
  }
  const issue = annualRookieProgress(world, state).issue ?? faCompensationProgress(state).issue;
  if (issue) return issue;
  if (e.decisions.some(d => d.status === 'pending') || state.spending.reservations.some(h => h.kind !== 'rookie')) return '契約画面・受信箱で未回答の契約交渉を解決してください。';
  if (postingApplicationViews(state).some(a => a.season === world.year && ['pending', 'approved'].includes(a.status))) return '受信箱でポスティング申請・海外交渉を確定してください。';
  if ((state.retirementReservations ?? []).some(r => r.season <= world.year && !r.finalization)) return '受信箱で未完了の引退判断を確定してください。';
  const nextDate = `${world.year + 1}-02-01`, next = new Map(contractEmploymentAt(state.spending.ledger, nextDate).map(e => [e.contract.playerId, e]));
  for (const t of world.teams) for (const p of [...t.players, ...t.farm])
    if (!next.has(p.id)) return `${t.name}の${p.name}は翌年度契約が未確定です。契約更改または退団を確定してください。`;
  if (e.cycle.stage !== 'ready-for-spring') return '新人契約画面で新人判断の完了を保存してください。';
  return null;
}
// No partial world is saved. In particular, raw state carries the OLD cohort
// until every join-rookie has consumed its unchanged signed-season terms.
function* springTransitionSteps(original, request) {
  try {
    yield;
    validateEconomySave(original);
    const e = original.contractEconomy, r = request;
    if (!r || Object.keys(r).length !== 4 || Object.keys(r).some(k => !['saveId','epoch','season','baseRevision'].includes(k))
      || r.saveId !== original.saveId || r.epoch !== e.epoch || !Number.isInteger(r.season)
      || !Number.isSafeInteger(r.baseRevision) || r.baseRevision < 0) fail('年度移行のセーブ・年度・revisionを確認してください。');
    const id = springTransitionId(original, r.season), existing = e.cycle.transitionReceipts.find(t => t.id === id);
    if (existing) {
      if (existing.baseRevision !== r.baseRevision) fail('年度移行の操作が異なります。');
      return { ok:true, world:original, replayed:true };
    }
    if (r.season !== original.year || r.baseRevision !== e.revision || original.year >= 9999) fail('年度移行の操作が古くなっています。');
    let state = toAnnualState(original);
    const issue = springTransitionIssue(original, state); if (issue) fail(issue);
    validateFarmSaveState(original);
    const started = performance.now(), year = original.year, nextYear = year + 1;
    const clock = economyClockFor({season:nextYear, phase:'preseason'});
    const pendingFa = inspectAnnualAcquisitions(state), personnel = inspectFaPersonnelMoves(state);
    // Capture the completed season before joins/projected contracts reset fields
    // (notably ikuseiYears). A future employer is never a previous-season owner.
    const clubs = new Map(original.teams.map(t => [t.id,t]));
    const previousPlayers = new Map(original.teams.flatMap(t=>[...t.players,...t.farm].map(p=>[p.id,p])));
    for (const p of [...original.faPool,...pendingFa.map(m=>m.player),...personnel.map(m=>m.player)]) previousPlayers.set(p.id,p);
    const oldOwners = new Map(original.teams.flatMap(t=>[...t.players,...t.farm].map(p=>[p.id,
      p.faArchivedYear===year&&p.faOriginTeamId!==t.id?clubs.get(p.faOriginTeamId):t])));
    for (const p of previousPlayers.values()) if (!oldOwners.has(p.id) && p.faEnteredYear===year)
      oldOwners.set(p.id,clubs.get(p.faOriginTeamId)); // legacy observed origin only
    // Formal departure/declaration records take precedence over listing metadata.
    for (const d of [...(state.offseasonDepartures??[]),...(state.faDeclarations??[])]) if (d.season===year) {
      oldOwners.set(d.player.id,clubs.get(d.teamId));
    }
    for (const m of personnel) oldOwners.set(m.player.id,clubs.get(m.fromTeamId));
    const pendingIds = new Set([...pendingFa, ...personnel].map(m => m.player.id));
    const employment = new Map(contractEmploymentAt(state.spending.ledger, clock.date).map(e => [e.contract.playerId,e]));
    // Registration/contract terms change only through the authoritative ledger.
    const teams = original.teams.map(t => ({ ...t, ...Object.fromEntries(['players','farm'].map(bucket => [bucket,t[bucket].map(p => {
      const job = employment.get(p.id); if (!job || job.teamId !== t.id || pendingIds.has(p.id)) fail('翌年度の雇用と所属が一致しません。');
      return {...projectEmploymentPlayer(p,job,nextYear),育成:job.registrationType==='development',isIkusei:job.registrationType==='development'};
    })])) }));
    state = projectAnnualState({...state,...clock,gameDay:1,teams,draftContext:draftCapacityContext(original.offseasonPlan,year,teams),
      yearEndGrowthContext:undefined,economyIdentity:{...state.economyIdentity,baseRevision:e.revision+1}});
    const commands = [
      ...state.spending.reservations.filter(h => h.kind==='rookie' && h.proposal.contract.signedSeason===year)
        .map(h=>({type:'join-rookie',proposalId:h.proposal.id})),
      ...pendingFa.filter(h=>h.proposal.contract.startSeason===nextYear && h.proposal.effectiveDate<=clock.date).map(h=>({type:'join-fa',proposalId:h.proposalId})),
      ...personnel.filter(h=>h.effectiveDate<=clock.date).map(h=>({type:'join-fa-personnel',proposalId:h.proposalId}))];
    const joinsStarted = performance.now();
    const batch=createAnnualSpringJoinBatch(state);
    for (const c of commands) {
      const result = batch.apply({id:JSON.stringify([id,c.type,c.proposalId]),...c});
      if (!result.ok) fail(result.error);
      yield;
    }
    state=batch.finish();
    const joinsMs = performance.now()-joinsStarted, rookieIds = new Set(commands.filter(c=>c.type==='join-rookie').map(c=>
      state.spending.resolvedReservations.find(h=>h.proposal.id===c.proposalId).proposal.contract.playerId));
    const careers=[];
    const annualPlayer = (p, wasActive) => {
      if (rookieIds.has(p.id)) return p;
      let archived=p;
      const previous=previousPlayers.get(p.id)??p, origin=oldOwners.get(p.id);
      if (p.faArchivedYear !== year && origin && (wasActive || (previous.faEnteredYear===year && previous.faOriginRoster!=='farm')
        || hasRecordedFirstTeamSeason(p) || hasRecordedFirstTeamSeason({stats:p.playoffStats}))) {
        const entry=makeCareerEntry(p.stats,p.playoffStats,year,origin.id,origin.name);
        const saved=[...(p.recentCareerLog??[]),...(p.careerLog??[])].some(row=>getCareerEntryKey(row)===getCareerEntryKey(entry));
        if (!saved) { archived=appendCareerEntryToPlayer(p,entry);careers.push({playerId:String(p.id),careerEntry:entry}); }
      } else if (!origin) {
        archived=prepareOffseasonFreeAgent(p,year);
        if (archived.recentCareerLog !== p.recentCareerLog) {
          const entry=makeCareerEntry(p.stats,p.playoffStats,year,p.faOriginTeamId,p.faOriginTeamName);
          careers.push({playerId:String(p.id),careerEntry:entry});
        }
      }
      const worked=!!origin || previous.faEnteredYear===year;
      const development=isIkuseiPlayer(previous), age=Number.isFinite(p.age)?p.age+1:p.age;
      const context=economyRandomContext(e.randomRoot,{saveId:original.saveId,epoch:e.epoch,season:year,subjectId:p.id,operationId:id},'annual-player');
      return {...archived,age,stats:emptyStats(),playoffStats:emptyStats(),recentPitchingDays:[],lastPitched:false,injury:null,injuryDaysLeft:0,
        fatigue:0,registrationCooldownDays:0,condition:clamp((p.condition??100)+20,60,100),postingRequested:false,
        growthPhase:age<=24?'growth':age<=29?'peak':age<=33?'earlyDecline':'decline',
        retireStyle:p.retireStyle??(age>=35?rng(0,100,context):undefined),
        serviceYears:!worked?previous.serviceYears:development?(previous.serviceYears??0):(previous.serviceYears??0)+1,
        ikuseiYears:!worked?previous.ikuseiYears:development?(previous.ikuseiYears??0)+1:0};
    };
    const active=new Set(original.teams.flatMap(club=>club.players.map(p=>p.id)));
    const annualStarted=performance.now();
    let nextTeams=projectCoachTeams(state.teams,e.staffContracts,nextYear).map(t=>{
      return {...startClubFinance(t,nextYear),wins:0,losses:0,draws:0,...(t.noContests!==undefined?{noContests:0}:{}),rf:0,ra:0,rotIdx:0,winStreak:0,loseStreak:0,
        players:t.players.map(p=>annualPlayer(p,active.has(p.id))),farm:t.farm.map(p=>annualPlayer(p,active.has(p.id))),
        managementMeta:{...t.managementMeta,lastRosterDay:0,lastLineupDay:0}};
    });
    const camp=generateSpringTraining(nextTeams,original.myId,economyRandomContext(e.randomRoot,
      {saveId:original.saveId,epoch:e.epoch,season:year,subjectId:original.myId,operationId:id},'spring-camp'));
    nextTeams=nextTeams.map(t=>{
      const condition=p=>({...p,condition:isIkuseiPlayer(p)?p.condition:clamp((p.condition??100)+(camp?.conditionDeltas[p.id]??0),CAMP_MIN_CONDITION,100)});
      const live=new Set(t.players.map(p=>p.id));
      const removed=new Set([...(t.lineup??[]),...(t.rotation??[])].filter(id=>!live.has(id)));
      const prepared={...t,players:t.players.map(condition),farm:t.farm.map(condition),...pruneRosterReferences(t,removed)};
      const plan=buildFullRosterPlan(prepared);
      // No fabricated players: invalid small rosters remain visible for GM repair.
      return {...plan.team,rosterAutomationMode:t.rosterAutomationMode,springRosterIssues:plan.validation.valid?[]:plan.validation.errors};
    });
    const annualUpdateMs=performance.now()-annualStarted, scheduleStarted=performance.now();
    const nextSchedule=generateSeasonSchedule(nextYear,nextTeams), params=SEASON_PARAMS[nextYear]??getDefaultParams(nextYear);
    let world=original.farmCompetition?advanceFarmYear(original,{year:nextYear,teams:nextTeams,nextSchedule}):
      {...original,...nextSeasonMatchHistory(original,year,original.schedule,original.myId),year:nextYear,gameDay:1,teams:nextTeams,schedule:nextSchedule};
    const foreignRandom=economyRandomContext(e.randomRoot,{saveId:original.saveId,epoch:e.epoch,season:year,subjectId:original.myId,operationId:id},'foreign-supply');
    const nextFaPool=[...state.faPool.map(p=>annualPlayer(p,false)),...generateForeignFaPool(rng(FOREIGN_FA_COUNT_MIN,FOREIGN_FA_COUNT_MAX,foreignRandom),nextYear,foreignRandom)];
    const standings=original.seasonHistory?.standingsHistory??[];
    const rank=league=>rankLeague(original.teams,league,standingsContext(original.seasonHistory,original.allTeamResultsMap,year)).teams
      .map(t=>Object.fromEntries(['id','name','emoji','wins','losses','draws','noContests','rf','ra'].filter(k=>t[k]!==undefined).map(k=>[k,t[k]])));
    const standingsHistory=standings.some(r=>r.year===year)?standings:[...standings,{year,central:rank('セ'),pacific:rank('パ')}];
    const clubFinances=recordedSpringFinances(original);
    const receipt={id,kind,version:1,financeArchiveVersion:1,financeProof:springFinanceProof(clubFinances),draftProof:annualDraftProof(original),season:year,nextSeason:nextYear,baseRevision:e.revision,revision:e.revision+1,
      joinIds:commands.map(c=>JSON.stringify([id,c.type,c.proposalId])),careerEntries:careers.length};
    world={...world,seasonHistory:{...world.seasonHistory,standingsHistory,annualOffseasons:[...(world.seasonHistory?.annualOffseasons??[]),{year,plan:original.offseasonPlan,clubFinances}]},faPool:nextFaPool,faYears:{},
      allStarTriggerDay:calcAllStarTriggerDay(nextSchedule,params.allStarSkipDates),
      offseasonPlan:{version:1,year:nextYear,myId:original.myId,stage:'new_season',resumeScreen:'new_season',completedYear:year,
        spring:camp,seasonInfo:{...original.offseasonPlan.seasonInfo,draftCount:state.teams.find(t=>t.id===original.myId).farm.filter(p=>rookieIds.has(p.id)).length,draftNames:state.teams.find(t=>t.id===original.myId).farm.filter(p=>rookieIds.has(p.id)).slice(0,3).map(p=>p.name)}},
      contractEconomy:{...e,revision:e.revision+1,clock,cycle:{...e.cycle,season:nextYear,stage:'new-season',transitionReceipts:[...e.cycle.transitionReceipts,receipt]}}};
    state={...state,teams:nextTeams,faPool:world.faPool,draftContext:draftCapacityContext(world.offseasonPlan,nextYear,nextTeams),
      spending:{...state.spending,ledger:closeContractLedgerThrough(state.spending.ledger,year)}};
    const { staffContracts, offseasonDepartures, ...spending } = state.spending;
    world={...world,contractEconomy:{...world.contractEconomy,engine:{...Object.fromEntries(Object.keys(e.engine).map(k=>[k,state[k]])),spending}}};
    world=fromAnnualState(world,state);
    validateEconomySave(world);validateFarmSaveState(world);
    return {ok:true,world,replayed:false,careerEntries:careers,metrics:{builderMs:performance.now()-started,joinsMs,annualUpdateMs,scheduleFarmAndFinalValidationMs:performance.now()-scheduleStarted}};
  } catch(error) {return {ok:false,world:original,replayed:false,error:error.message};}
}

export function reduceSpringTransitionRequest(world,request) {
  const steps=springTransitionSteps(world,request);let step;
  do {step=steps.next();}while(!step.done);
  return step.value;
}
export async function reduceSpringTransitionRequestAsync(world,request) {
  const steps=springTransitionSteps(world,request);let step,lastYield=-Infinity;
  while(!(step=steps.next()).done) {
    if(performance.now()-lastYield>=16){await yieldToBrowser();lastYield=performance.now();}
  }
  return step.value;
}

// A1-1a's pre-integration domain factory predates the live annual lifecycle.
// Its trusted-clock saves have no plan or lifecycle receipts. Keep that narrow
// persistence contract; a formal CAS operation never opts into this exception.
function preIntegrationDomainYearChange(previous,next) {
  const emptyLifecycle=w=>{
    const e=w.contractEconomy,id=JSON.stringify(['new-game',w.saveId]);
    return !w.offseasonPlan && e.epoch===id && e.migration?.migrationId===id
      && e.cycle.stage==='new-season' && e.cycle.transitionReceipts.length===0
      && !e.engine.transactions.some(t=>t.annualDraft);
  };
  return next.year===previous.year+1 && next.contractEconomy.clock.phase==='preseason'
    && emptyLifecycle(previous) && emptyLifecycle(next);
}
export function validateSpringYearChange(previous,next,{allowPreIntegrationDomain=false}={}) {
  if (previous.year===next.year) return;
  if (allowPreIntegrationDomain && preIntegrationDomainYearChange(previous,next)) return;
  const receipt=next.contractEconomy.cycle.transitionReceipts.find(r=>r.id===springTransitionId(previous));
  const issue=springTransitionIssue(previous);
  const archive=next.seasonHistory?.annualOffseasons?.find(a=>a.year===previous.year);
  if (issue || next.year!==previous.year+1 || !receipt || receipt.baseRevision!==previous.contractEconomy.revision
    || receipt.revision!==receipt.baseRevision+1 || next.contractEconomy.revision!==receipt.revision
    || next.contractEconomy.clock.phase!=='preseason' || next.contractEconomy.cycle.stage!=='new-season'
    || receipt.financeArchiveVersion!==1 || stable(archive?.clubFinances)!==stable(recordedSpringFinances(previous))
    || stable(receipt.draftProof)!==stable(annualDraftProof(previous)) || stable(archive?.plan)!==stable(previous.offseasonPlan)
    || next.gameDay!==1 || receipt.joinIds.some(id=>!next.contractEconomy.engine.transactions.some(t=>t.id===id)))
    fail(issue??'正式な翌春への年度移行証跡が必要です。');
}

// A single player-facing completion, not another simulation/camp pass.
export function reduceStartAnnualSeasonRequest(world,request) {
  try {
    validateEconomySave(world);const e=world.contractEconomy,r=request;
    if(!r || Object.keys(r).length!==5 || Object.keys(r).some(k=>!['saveId','epoch','season','baseRevision','goal'].includes(k))
      || r.saveId!==world.saveId || r.epoch!==e.epoch || r.season!==world.year
      || !['cs','champion','pennant','rebuild'].includes(r.goal))fail('新シーズン開始の操作・目標を確認してください。');
    const id=JSON.stringify([world.saveId,e.epoch,world.year,'annual-season-start']);
    const old=e.cycle.transitionReceipts.find(t=>t.id===id);
    if(old){if(old.goal!==r.goal||old.baseRevision!==r.baseRevision)fail('保存済みの開始操作が異なります。');return {ok:true,world,replayed:true};}
    const initial=isNativeInitialSeason(world,world.year) && e.cycle.transitionReceipts.length===0
      && world.offseasonPlan===null && world.gameDay===1
      && world.teams.every(t=>{const p=regularSeasonProgress(t);return p.valid&&p.playedGames===0;})
      && !world.allStarDone && world.allStarResult==null
      && !Object.values(world.allTeamBoxScoresMap??{}).some(rows=>Object.keys(rows).length)
      && !Object.keys(world.gameResultsMap??{}).length && !Object.values(world.allTeamResultsMap??{}).some(rows=>Object.keys(rows).length)
      && !world.seasonHistory?.championships?.length && !world.seasonHistory?.annualOffseasons?.length;
    const spring=world.offseasonPlan?.stage==='new_season' && e.cycle.transitionReceipts.some(t=>t.kind===kind&&t.nextSeason===world.year);
    if(r.baseRevision!==e.revision || e.clock.phase!=='preseason' || e.cycle.stage!=='new-season' || !initial&&!spring)
      fail('保存済みの開幕前画面で開始してください。');
    const next={...world,offseasonPlan:null,teams:world.teams.map(t=>t.id===world.myId?{...t,ownerGoal:r.goal}:t),
      contractEconomy:{...e,revision:e.revision+1,cycle:{...e.cycle,transitionReceipts:[...e.cycle.transitionReceipts,
        {id,kind:'annual-season-start',season:world.year,baseRevision:e.revision,revision:e.revision+1,goal:r.goal}]}}};
    validateEconomySave(next);return {ok:true,world:next,replayed:false};
  }catch(error){return {ok:false,world,replayed:false,error:error.message};}
}
