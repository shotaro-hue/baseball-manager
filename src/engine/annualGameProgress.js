import {validateRegularResult,prepareAnnualFixture,outcomeFields} from './unavailableFixture';
import { selectAllStars, runAllStarGame } from './allstar';
import { tickInjuries } from './player';
import { initPlayoff, encodePlayoff, nextPlayoffFixture } from './playoff';
import { standingsContext } from './standings';
import { produceAnnualPostseason, validateAnnualPostseasonCandidate, annualPostseasonCount } from './annualPostseasonProgress';
import { annualGameStatsProof, annualUnplayedProof, annualSpecialScheduleEvidence, validateAnnualSpecialSchedule } from './annualGameEvidence';
import { applyClubGameFinance } from './clubFinance';
import { applyPopularityDelta } from './fanSentiment';
import { calcAllStarTriggerDay } from './scheduleGen';
import { SEASON_PARAMS, getDefaultParams } from '../data/scheduleParams';
import { recordAnnualTrade } from './humanTrade';
import { contractEconomyMode, toAnnualState, fromAnnualState, projectAnnualWorld, reduceEconomyCommand } from './contractEconomy';
import { applyAnnualTransaction } from './annualTransactions';
import { resolveRenewalReplies } from './renewalDecisions';
import { resolveMarketReplies } from './acquisitionDecisions';
import { validateEconomySave } from './economyPersistence';
import { economyClockFor } from './economyCalendar';
import { economyRandomContext } from './economyRandom';
import { regularSeasonRequest, regularSeasonProgress } from './seasonProgress';
import { mergeMatchResultPatch } from './matchHistory';
import { simulateSeasonBatch, MAX_CPU_HIGHLIGHTS, applyAllStarSelections, buildAllStarNewsItems } from '../workers/seasonBatchCore';
import { createBattedBallRunEmitter } from './battedBallRun';
import { generateCpuCpuTrade, evaluateFrontOfficePlan } from './trade';
import { applyEmergencyRosterMaintenance, applyManagementPolicy, ROSTER_AUTOMATION_MODES, validateTeamRoster } from './rosterAutomation';
import { selectFarmUsage } from './farmSelectors';
import { SEASON_GAMES, TRADE_DEADLINE_CPU_CPU_PROB } from '../constants';
import { withRandomContext, rngf } from '../utils';

const fail = message => { throw Error(message); };
const same = (a,b) => JSON.stringify(a) === JSON.stringify(b);
export function annualGameStopMessage(reason) {
  return {
    'all-star': 'オールスター2試合と休養日を通過しました。結果を確認して通常公式戦を続けられます。',
    'regular-season-complete': '全143試合が終了しました。最終順位を保存し、ポストシーズンへ進めます。',
    decision: '契約回答が届いたため、判断待ちで停止しました。',
  }[reason];
}
export function annualGameRequest(world, count) {
  return { saveId: world.saveId, epoch: world.contractEconomy?.epoch, baseRevision: world.contractEconomy?.revision,
    year: world.year, startGameDay: world.gameDay, count };
}
export function annualGameCount(world, count) {
  if (contractEconomyMode(world) !== 'annual') fail('正式annual試合のworldが必要です。');
  if (world.gameDay === SEASON_GAMES+1) return annualPostseasonCount(world,count);
  const r = regularSeasonRequest(world, count);
  if (!r.count) fail(r.reason);
  if (world.teams.some(t => { const p = regularSeasonProgress(t); return !p.valid || p.playedGames !== world.gameDay - 1; }))
    fail('全球団の公式戦成績と日程の進行位置が一致しません。');
  const e = world.contractEconomy;
  if (!['playing','new-season'].includes(e.cycle.stage) || e.clock.phase === 'offseason'
    || world.offseasonPlan || (e.clock.phase === 'preseason' && !e.cycle.transitionReceipts.some(t => t.kind === 'annual-season-start' && t.season === world.year)))
    fail('正式なシーズン開始を保存してから試合へ進んでください。');
  // Complete the existing All-Star event atomically, then stop for review.
  // Final-round publication includes the dated postseason opening plan.
  const trigger = calcAllStarTriggerDay(world.schedule, (SEASON_PARAMS[world.year] ?? getDefaultParams(world.year)).allStarSkipDates);
  if (!Number.isInteger(trigger)) fail('特別日程の境界を確認できません。');
  if (!world.allStarDone && world.gameDay > trigger) fail('未実行の特別日程と公式戦の進行位置が一致しません。');
  const end = Math.min(SEASON_GAMES+1, !world.allStarDone ? trigger + 1 : SEASON_GAMES+1);
  const safe = Math.min(r.count, end - world.gameDay);
  if (safe <= 0) fail('未実行の正式日程を確認できません。');
  return safe;
}
function inspectRequest(world, request) {
  const count = annualGameCount(world, request?.count);
  const expected = annualGameRequest(world, request.count);
  if (!same(Object.keys(request).sort(), Object.keys(expected).sort())
    || Object.keys(expected).some(k => request[k] !== expected[k])) fail('正式試合の開始world・revisionが変更されています。');
  return count;
}
function nextDate(date) {
  const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate()+1);
  return d.toISOString().slice(0,10);
}

// Only unpublished domain state visits non-game dates. The persistent world
// still has the exact scheduled clock; no validator or save exception is added.
export function advanceAnnualGameDates(world, targetClock, targetGameDay, finishWorld = w => w, onDate) {
  let state = toAnnualState(world), next = world;
  if (targetClock.date < state.date || targetClock.season !== state.season) fail('日次時計を過去へ戻せません。');
  const apply = (source, command) => {
    const e = source.contractEconomy;
    state = { ...state, ...e.engine, teams: source.teams, faPool: source.faPool,
      spending: { ...e.engine.spending, staffContracts: e.staffContracts } };
    const r = applyAnnualTransaction(state, command);
    if (!r.ok) return { ok: false, error: r.error };
    state = r.state;
    return { ok: true, world: projectAnnualWorld(source, state) };
  };
  const dates = [];
  for (let date = state.date; date <= targetClock.date; date = nextDate(date)) {
    dates.push(date);
    if (date > world.contractEconomy.clock.date) next = onDate?.(next,date) ?? next;
    const clock = { ...targetClock, date };
    state = { ...state, date, phase: clock.phase };
    next = { ...next, contractEconomy: { ...next.contractEconomy, clock } };
    next = resolveRenewalReplies(next, apply);
    next = resolveMarketReplies(next, apply);
  }
  state = { ...state, ...next.contractEconomy.engine, teams: next.teams, faPool: next.faPool,
    spending: { ...next.contractEconomy.engine.spending, staffContracts: next.contractEconomy.staffContracts },
    date: targetClock.date, phase: targetClock.phase, gameDay: targetGameDay };
  next = { ...next, gameDay: targetGameDay, contractEconomy: { ...next.contractEconomy, clock: targetClock } };
  next = finishWorld(next);
  state.teams = next.teams;
  next = fromAnnualState(next, state);
  return { world: next, dates };
}

// Reuse CPU valuation/frequency, then admit through the same native transaction
// as human trades. A failed candidate has no effect, including roster repair.
export function applyAnnualCpuTrade(world, trade, operationId) {
  if (!trade || [trade.buyerId, trade.sellerId].includes(world.myId)) return { ok: false, world };
  const command = { id: JSON.stringify(['annual-cpu-trade', world.year, world.gameDay, operationId]), type: 'trade',
    fromId: trade.buyerId, toId: trade.sellerId, outgoingIds: [trade.sellerGets.id], incomingIds: [trade.buyerGets.id], cashManYen: 0, mode: 'spend' };
  const reduce = mode => reduceEconomyCommand(world, { saveId: world.saveId, epoch: world.contractEconomy.epoch,
    baseRevision: world.contractEconomy.revision, transaction: { ...command, mode } });
  let r = reduce('spend');
  if (!r.ok) r = reduce('cashless-trade');
  if (!r.ok) return { ...r, world };
  if (r.replayed) return r;
  const teams = r.world.teams.map(t => [trade.buyerId,trade.sellerId].includes(t.id)
    ? applyManagementPolicy(t, { teams: r.world.teams, gameDay: world.gameDay + 1, force: true,
      automationMode: ROSTER_AUTOMATION_MODES.FULL, includeRosterChanges: true, farmUsage: selectFarmUsage(world.farmCompetition) }) : t);
  if (teams.filter(t => [trade.buyerId,trade.sellerId].includes(t.id)).some(t => !validateTeamRoster(t).valid))
    return { ok: false, world, error: '取引後の編成が成立しません。' };
  return recordAnnualTrade(world, { ...r, world: { ...r.world, teams } }, { ...command,
    date: world.contractEconomy.clock.date });
}

export function produceAnnualGames({ snapshot, request, onProgress, onArchiveChunk, archiveRunId, isCancelled }) {
  validateEconomySave(snapshot);
  if (snapshot.gameDay === SEASON_GAMES+1) return produceAnnualPostseason({ snapshot, request, onProgress, onArchiveChunk, archiveRunId, isCancelled });
  const count = inspectRequest(snapshot, request), baseRevision = snapshot.contractEconomy.revision;
  let world = structuredClone(snapshot);
  // Hydrated saves need not retain this derived UI hint. Never trust a stale hint.
  world.allStarTriggerDay = calcAllStarTriggerDay(world.schedule, (SEASON_PARAMS[world.year] ?? getDefaultParams(world.year)).allStarSkipDates);
  const archive = createBattedBallRunEmitter(onArchiveChunk, { runId: archiveRunId });
  const results = [], dates = [], cpuTrades = [];
  let firstMeta, lastMeta, userGameResult, decisionBoundary = false;
  const injuries = [], cpuHighlights = [];
  // Stable per-round streams make retries and single vs batch independent of
  // save units, task IDs, archive IDs and publication revisions.
  const context = day => economyRandomContext(snapshot.contractEconomy.randomRoot, { saveId: snapshot.saveId,
    epoch: snapshot.contractEconomy.epoch, season: snapshot.year, subjectId: day, operationId: 'regular-games-v1' }, 'games');
  const opening = economyClockFor({ season: world.year, phase: 'season', schedule: world.schedule, gameDay: world.gameDay });
  let advanced = advanceAnnualGameDates(world, opening, world.gameDay);
  world = advanced.world; dates.push(...advanced.dates);
  world.contractEconomy = { ...world.contractEconomy, cycle: { ...world.contractEconomy.cycle, stage: 'playing' } };
  for (let index=0; index<count; index++) {
    if (isCancelled?.()) fail('正式試合の計算を破棄しました。');
    const day = world.gameDay;
    withRandomContext(context(day), () => {
      const r = simulateSeasonBatch({ snapshot: world, count: 1, autoManageMyTeam: false, processAllStar: false,
        archiveRunId, isCancelled, onArchiveChunk: chunk => archive.add(chunk.records) });
      results.push(...r.batchResults); firstMeta ??= r.batchMeta; lastMeta = r.batchMeta;
      injuries.push(...r.batchMeta.injuries);
      // The core already selects qualifying CPU games in day/pair order.
      cpuHighlights.push(...r.batchMeta.cpuHighlights.slice(0, MAX_CPU_HIGHLIGHTS - cpuHighlights.length));
      const g = r.gameResultsMapPatch[day];
      userGameResult = { ...g, score: { my: g.myScore, opp: g.oppScore }, gameNo: day };
      // Canonicalize incidental display IDs/timestamps, never game outcomes.
      const existingNews = new Set(world.news.map(n => n.id));
      const fresh = r.nextState.news.filter(n => !existingNews.has(n.id));
      const news = fresh.map((n,i) => ({ ...n, id: JSON.stringify(['annual-game-news',world.year,day,i]),
        timestamp: Date.parse(`${world.contractEconomy.clock.date}T00:00:00Z`)-i }));
      const played = { ...r.nextState, gameDay: day, contractEconomy: world.contractEconomy,
        news: [...news,...world.news].slice(0,50), ...mergeMatchResultPatch(world, r) };
      world = played;
      if (world.contractEconomy.clock.date.slice(5,7) === '07' && rngf(0,1) <= TRADE_DEADLINE_CPU_CPU_PROB) {
        world.teams.filter(t=>t.id!==world.myId).forEach(t=>{t.frontOfficePlan=evaluateFrontOfficePlan(t,world.teams,day);});
        const trade = generateCpuCpuTrade(world.teams.filter(t => t.id !== world.myId));
        if (trade) {
          const admitted = applyAnnualCpuTrade(world, trade, 'daily');
          if (admitted.ok) { world = admitted.world; cpuTrades.push({ day, id: world.contractEconomy.engine.transactions.at(-1).id }); }
        }
      }
      // Retain the existing order: finish all official games and CPU transactions,
      // then select/run the exhibitions before visiting the next official date.
      if (!world.allStarDone && day===world.allStarTriggerDay) {
        const rosters=selectAllStars(world.teams),gameResult=runAllStarGame(rosters,world.year);
        const specialDates=world.schedule.filter(d=>d?.isAllStar);
        const news=buildAllStarNewsItems(gameResult,day,world.year).map((n,i)=>({...n,
          id:JSON.stringify(['annual-allstar-news',world.year,i]),
          dateLabel:`${world.year}年${specialDates[i].date.month}月${specialDates[i].date.day}日`,
          timestamp:Date.parse(`${world.year}-${String(specialDates[i].date.month).padStart(2,'0')}-${String(specialDates[i].date.day).padStart(2,'0')}T00:00:00Z`)}));
        world={...world,teams:applyAllStarSelections(world.teams,rosters),allStarDone:true,allStarResult:{rosters,gameResult},news:[...news,...world.news].slice(0,50)};
      }
    });
    // Domain subtransactions stay unpublished; one player operation is one CAS.
    world = { ...world, contractEconomy: { ...world.contractEconomy, revision: baseRevision } };
    let plan;
    if (day === SEASON_GAMES) {
      const playoff = initPlayoff(world.teams,{year:world.year,schedule:world.schedule,chronological:true,
        ...standingsContext(world.seasonHistory,world.allTeamResultsMap,world.year)});
      plan={version:1,year:world.year,myId:world.myId,stage:'postseason',resumeScreen:'playoff',playoff:encodePlayoff(playoff)};
    }
    const clock = plan ? {...world.contractEconomy.clock,date:nextPlayoffFixture(plan.playoff[plan.playoff.phase]).date}
      : economyClockFor({ season: world.year, phase: 'season', schedule: world.schedule, gameDay: day+1 });
    advanced = advanceAnnualGameDates(world, clock, day+1, w=>plan ? {...w,offseasonPlan:plan,contractEconomy:{...w.contractEconomy,cycle:{...w.contractEconomy.cycle,stage:'postseason'}}} : w, plan ? w=>({...w,teams:w.teams.map(t=>({...t,players:tickInjuries(t.players),farm:tickInjuries(t.farm)}))}) : undefined);
    world = advanced.world; dates.push(...advanced.dates.slice(1));
    onProgress?.({ current: index+1, total: count, phase: '正式試合候補', avgMsPerGame: 0, etaSec: 0 });
    // A delivered human reply is a review boundary; never choose a new offer.
    if (world.contractEconomy.decisions.some(d => d.teamId === world.myId && d.resolvedClock
      && d.resolvedClock.date > snapshot.contractEconomy.clock.date)) { decisionBoundary = true; break; }
  }
  const specialSchedule = !snapshot.allStarDone && world.allStarDone ? annualSpecialScheduleEvidence(world) : null;
  const unplayedProof=annualUnplayedProof(world,snapshot.gameDay,world.gameDay);
  const receipt = { ...(unplayedProof?{unplayedProof}:{}), ...(specialSchedule ? { specialSchedule } : {}), id: JSON.stringify(['annual-games',snapshot.year,snapshot.gameDay,world.gameDay]), kind: 'annual-games',
    version: 1, season: world.year, startGameDay: snapshot.gameDay, nextGameDay: world.gameDay,
    baseRevision, revision: baseRevision+1, dates, cpuTrades, statsProof: annualGameStatsProof(world) };
  world = { ...world, saveRevision: (snapshot.saveRevision ?? 0)+1, contractEconomy: { ...world.contractEconomy,
    revision: baseRevision+1, cycle: { ...world.contractEconomy.cycle,
      transitionReceipts: [...world.contractEconomy.cycle.transitionReceipts,receipt] } } };
  // validateAnnualGameCandidate below includes the full final save inspection.
  const completedCount = world.gameDay - snapshot.gameDay;
  const stopReason = decisionBoundary ? 'decision' : completedCount < request.count
    ? world.gameDay === SEASON_GAMES+1 ? 'regular-season-complete' : 'all-star' : null;
  const result = { nextState: world, archiveRun: archive.finish(), batchResults: results,
    userGameResult: { ...userGameResult, ...(specialSchedule ? { specialSchedule } : {}) },
    batchMeta: { ...lastMeta, beforeRank: firstMeta.beforeRank, beforeRecord: record(snapshot), afterRecord: record(world), injuries, cpuHighlights, ...(specialSchedule ? { specialSchedule } : {}) },
    gameProgress: { requestedCount: request.count, executableCount: count, completedCount, stopReason },
    stoppedAtBoundary: completedCount < request.count };
  validateAnnualGameCandidate(snapshot, request, result);
  return result;
}
function record(w) { const t=w.teams.find(t=>t.id===w.myId);return {w:t.wins,l:t.losses,d:t.draws,...(t.noContests?{noContests:t.noContests}:{})}; }
export function validateAnnualGameCandidate(base, request, result) {
  if (base.gameDay===SEASON_GAMES+1) return validateAnnualPostseasonCandidate(base,request,result);
  const count = inspectRequest(base, request), w = result?.nextState;
  if (!w || w.saveId !== base.saveId || w.year !== base.year || w.myId !== base.myId
    || w.contractEconomy?.epoch !== base.contractEconomy.epoch || w.contractEconomy.revision !== base.contractEconomy.revision+1
    || !Number.isInteger(w.gameDay) || w.gameDay <= base.gameDay || w.gameDay > base.gameDay+count
    || !same(w.schedule,base.schedule)) fail('正式試合候補の識別・進行位置が一致しません。');
  validateEconomySave(w);
  validateAnnualSpecialSchedule(base, w);
  if(w.gameDay===SEASON_GAMES+1) {
    const expected=encodePlayoff(initPlayoff(w.teams,{year:w.year,schedule:w.schedule,chronological:true,...standingsContext(w.seasonHistory,w.allTeamResultsMap,w.year)}));
    if(w.contractEconomy.cycle.stage!=='postseason'||w.offseasonPlan?.resumeScreen!=='playoff'||!same(w.offseasonPlan.playoff,expected)) fail('最終公式戦のポストシーズン引継ぎが一致しません。');
  }
  const n = w.gameDay-base.gameDay;
  const priorReceipts = base.contractEconomy.cycle.transitionReceipts, receipts = w.contractEconomy.cycle.transitionReceipts;
  const receipt = receipts.at(-1), dates = [];
  for(let date=base.contractEconomy.clock.date;date<=w.contractEconomy.clock.date;date=nextDate(date)) dates.push(date);
  if (receipts.length !== priorReceipts.length+1 || !same(receipts.slice(0,-1),priorReceipts)
    || receipt?.id !== JSON.stringify(['annual-games',base.year,base.gameDay,w.gameDay])
    || receipt.kind !== 'annual-games' || receipt.version !== 1 || receipt.season !== w.year
    || receipt.baseRevision !== base.contractEconomy.revision || receipt.revision !== w.contractEconomy.revision
    || receipt.statsProof !== annualGameStatsProof(w)
    || receipt.unplayedProof !== annualUnplayedProof(w,base.gameDay,w.gameDay)
    || !same(receipt.specialSchedule ?? null, !base.allStarDone && w.allStarDone ? annualSpecialScheduleEvidence(w) : null)
    || receipt.startGameDay !== base.gameDay || receipt.nextGameDay !== w.gameDay || !same(receipt.dates,dates))
    fail('正式試合の進行receipt・日次処理が一致しません。');
  if (!same(w.gameResultsMap && Object.fromEntries(Object.keys(base.gameResultsMap ?? {}).map(k=>[k,w.gameResultsMap[k]])), base.gameResultsMap ?? {}))
    fail('保存済みの試合履歴が変更されています。');
  for (const t of base.teams) {
    const next = w.teams.find(x=>x.id===t.id);
    if (!next || regularSeasonProgress(next).playedGames-regularSeasonProgress(t).playedGames !== n) fail('全球団の試合数が一致しません。');
    if (!same(Object.fromEntries(Object.keys(base.allTeamResultsMap?.[t.id] ?? {}).map(k=>[k,w.allTeamResultsMap?.[t.id]?.[k]])), base.allTeamResultsMap?.[t.id] ?? {}))
      fail('保存済みの全球団履歴が変更されています。');
    let expected = { ...t };
    for(let day=base.gameDay;day<w.gameDay;day++) {
      const pairs = base.schedule[day].matchups.filter(m=>m.homeId===t.id || m.awayId===t.id);
      if(pairs.length!==1) fail('全球団の日程を確認できません。');
      const pair=pairs[0], home=pair.homeId===t.id, oppId=home?pair.awayId:pair.homeId;
      const score=w.allTeamResultsMap?.[t.id]?.[day], other=w.allTeamResultsMap?.[oppId]?.[day];
      const {noContest,unplayed}=validateRegularResult(score,other,pair);
      if(unplayed&&home&&day===base.gameDay) {
        const source=advanceAnnualGameDates(structuredClone(base),economyClockFor({season:base.year,phase:'season',schedule:base.schedule,gameDay:day}),day).world;
        const ready=[pair.homeId,pair.awayId].map(id=>{
          const club=source.teams.find(t=>t.id===id);
          return id===base.myId?applyEmergencyRosterMaintenance(club):applyManagementPolicy(club,{teams:source.teams,gameDay:day,includeRosterChanges:true,automationMode:ROSTER_AUTOMATION_MODES.FULL,farmUsage:selectFarmUsage(source.farmCompetition)});
        });
        const actual=prepareAnnualFixture(ready[0],ready[1],!!ready[0].dhEnabled).result;
        if(!actual||!same(outcomeFields(actual),outcomeFields(score))||actual.score.my!==score.myScore||actual.score.opp!==score.oppScore)fail('編成診断と不成立結果が一致しません。');
      }
      if(score.homeId!==pair.homeId||score.awayId!==pair.awayId||score.oppId!==oppId)fail('正式試合の対戦球団が一致しません。');
      if(t.id===base.myId) {
        const g=w.gameResultsMap?.[day];
        if(!g || g.myScore!==score.myScore || g.oppScore!==score.oppScore || g.won!==score.won || g.drew!==score.drew || g.isHome!==home || !same(outcomeFields(g),outcomeFields(score)) || unplayed && ((g.log??[]).length || (g.inningSummary??[]).length))
          fail('自球団の試合履歴と公式結果が一致しません。');
      }
      const finance=expected.clubFinance ? applyClubGameFinance(expected,{year:w.year,gameDay:day,isHomeTeam:home,played:!unplayed}) : expected;
      const sentiment=applyPopularityDelta(expected,score.won,score.drew);
      expected={...finance, wins:expected.wins+Number(score.won), losses:expected.losses+Number(!noContest&&!score.won&&!score.drew),
        draws:expected.draws+Number(score.drew),rf:(expected.rf??0)+(score.myScore??0),ra:(expected.ra??0)+(score.oppScore??0),
        ...(noContest?{noContests:(expected.noContests??0)+1}:{}),
        ...(!unplayed?sentiment:!noContest?{winStreak:sentiment.winStreak,loseStreak:sentiment.loseStreak}:{})};
    }
    if(['wins','losses','draws','rf','ra'].some(k=>next[k]!==expected[k]) || (next.noContests??0)!==(expected.noContests??0)
      || !same(next.clubFinance,expected.clubFinance) || next.revenueThisSeason!==expected.revenueThisSeason)
      fail('正式試合の勝敗・得失点・収支が結果と一致しません。');
  }
  if (base.farmCompetition && w.farmCompetition?.nextRound !== w.gameDay) fail('二軍の進行位置が一致しません。');
  for(let day=base.gameDay;day<w.gameDay;day++) if (!w.gameResultsMap?.[day]) fail('自球団の試合履歴が不足しています。');
  return true;
}
