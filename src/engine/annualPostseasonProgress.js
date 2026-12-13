import { standingsContext } from './standings';
import { annualGameRequest, advanceAnnualGameDates } from './annualGameProgress';
import { annualGameEvidenceProof } from './annualGameEvidence';
import { validateEconomySave } from './economyPersistence';
import { advancePlayoff, encodePlayoff, nextPlayoffFixture, PLAYOFF_ORDER, initPlayoff, recordSeriesGame, validatePlayoffResults } from './playoff';
import { simulateNextPlayoffGame, inspectPlayoffInjuryRecovery } from './playoffGame';
import { postseasonProgressDate } from './economyCalendar';
import { tickInjuries } from './player';
import { economyRandomContext } from './economyRandom';
import { withRandomContext, clamp } from '../utils';
import { calcOwnerTrustDelta } from './frontend';
import { createBattedBallRunEmitter } from './battedBallRun';

const fail = text => { throw Error(text); };
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
const playoffPosition = p => PLAYOFF_ORDER.map(k=>[k,p[k]?.games.length??0,p[k]?.delayDays??{}]);
const position = w => playoffPosition(w.offseasonPlan.playoff);
const proof = w => annualGameEvidenceProof({playoff:w.offseasonPlan.playoff,teams:w.teams.map(t=>[t.id,
  [...t.players,...t.farm].map(p=>[p.id,p.playoffStats??{},p.injuryDaysLeft??0]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))]),championships:w.seasonHistory.championships});
export function annualPostseasonCount(world,count) {
  if (!Number.isSafeInteger(count)||count<1 || world.contractEconomy.cycle.stage!=='postseason'
    || world.offseasonPlan?.playoff?.calendar?.progression!=='date' || world.offseasonPlan.playoff.champion)
    fail('正式ポストシーズンの未実行日程を確認してください。');
  postseasonProgressDate(world);
  return Math.min(count,40);
}
function inspectRequest(world,request) {
  const count=annualPostseasonCount(world,request?.count);
  if (!same(request,annualGameRequest(world,request.count))) fail('ポストシーズンの開始world・revisionが変更されています。');
  return count;
}
function rest(w) {
  return {...w,teams:w.teams.map(t=>({...t,players:tickInjuries(t.players),farm:tickInjuries(t.farm)}))};
}
export function produceAnnualPostseason({snapshot,request,onProgress,onArchiveChunk,archiveRunId,isCancelled}) {
  validateEconomySave(snapshot);
  const count=inspectRequest(snapshot,request),baseRevision=snapshot.contractEconomy.revision;
  let world=structuredClone(snapshot),message='',completed=0;
  const dates=[world.contractEconomy.clock.date],steps=[];
  const archive=createBattedBallRunEmitter(onArchiveChunk,{runId:archiveRunId});
  for(let i=0;i<count;i++) {
    if(isCancelled?.()) fail('正式ポストシーズンの計算を破棄しました。');
    const before=world,p=advancePlayoff(world.offseasonPlan.playoff),series=p[p.phase],fixture=nextPlayoffFixture(series);
    const context=economyRandomContext(world.contractEconomy.randomRoot,{saveId:world.saveId,epoch:world.contractEconomy.epoch,
      season:world.year,subjectId:JSON.stringify([p.phase,fixture.number]),operationId:'postseason-games-v1'},'games');
    let next,kind='game';
    try {
      next=withRandomContext(context,()=>simulateNextPlayoffGame(p,world.teams,world.year,undefined,{myId:world.myId,repairUser:true}));
      completed++;
    } catch(error) {
      if(error.name!=='RosterValidationError') throw error;
      const recovery=inspectPlayoffInjuryRecovery(series,world.teams,fixture,{myId:world.myId,repairUser:true});
      if(!recovery.unavailable) throw error;
      if(!recovery.recoverable)
        fail('休養だけではポストシーズンを開催できません。登録・守備位置・先発の編成を確認してください。正式セーブを保持しています。');
      kind='rest';
      const delayDays={...series.delayDays,[fixture.number]:(series.delayDays?.[fixture.number]??0)+1};
      next={teams:world.teams,playoff:advancePlayoff({...p,[p.phase]:{...series,delayDays}}),message:'負傷による試合不成立のため休養し、同じ試合を再検査します。'};
    }
    steps.push({kind,phase:p.phase,number:fixture.number,date:fixture.date});
    const plan={...world.offseasonPlan,playoff:encodePlayoff(next.playoff),resumeScreen:next.playoff.champion?'retire_phase':'playoff'};
    // Keep the source plan valid while daily domain work visits intermediate dates.
    const target={...world,teams:next.teams,offseasonPlan:plan};
    const clock={...world.contractEconomy.clock,date:postseasonProgressDate(target)};
    const advanced=advanceAnnualGameDates({...world,teams:next.teams},clock,144,w=>({...w,offseasonPlan:plan}),rest);
    world=advanced.world;dates.push(...advanced.dates.slice(1));message=next.message;
    if(next.playoff.champion) {
      const jp=next.playoff.jpSeries,c=next.playoff.champion;
      const championship={year:world.year,championId:c.id,championName:c.name,
        opponent:jp.teams.find(t=>t.id!==c.id).name,seriesResult:`${jp.wins[0]}-${jp.wins[1]}`};
      if(world.seasonHistory.championships.some(c=>c.year===world.year)) fail('日本一の年度記録は既に保存されています。');
      world={...world,seasonHistory:{...world.seasonHistory,championships:[...world.seasonHistory.championships,championship]},
        teams:world.teams.map(t=>t.id===world.myId?{...t,ownerTrust:clamp((t.ownerTrust??50)+calcOwnerTrustDelta(world.myId,t,next.playoff),0,100)}:t)};
      if(c.id===world.myId) world.mailbox=[...world.mailbox,{id:JSON.stringify(['annual-championship',world.year]),type:'championship',read:false,
        title:`${world.year}年 日本一`,from:'NPB本部',dateLabel:`${world.year}年`,timestamp:Date.parse(`${clock.date}T00:00:00Z`),
        body:`${c.name}が日本シリーズを制しました。結果: ${championship.seriesResult}`}];
    }
    onProgress?.({current:i+1,total:count,phase:message,avgMsPerGame:0,etaSec:0});
    if(world.offseasonPlan.playoff.champion) break;
    if(world.contractEconomy.decisions.some(d=>d.teamId===world.myId&&d.resolvedClock?.date>before.contractEconomy.clock.date)) {message+=' 契約回答が届いたため判断待ちで停止しました。';break;}
  }
  world={...world,saveRevision:(snapshot.saveRevision??0)+1,contractEconomy:{...world.contractEconomy,revision:baseRevision+1}};
  const receipt={id:JSON.stringify(['annual-postseason',world.year,position(snapshot),position(world)]),kind:'annual-postseason',version:1,
    season:world.year,baseRevision,revision:baseRevision+1,start:position(snapshot),next:position(world),dates,completed,steps,proof:proof(world)};
  world.contractEconomy.cycle={...world.contractEconomy.cycle,transitionReceipts:[...snapshot.contractEconomy.cycle.transitionReceipts,receipt]};
  const result={nextState:world,archiveRun:archive.finish(),message:`${message} 進行は正式保存後に確定します。`,postseasonProgress:{completed},batchResults:[],batchMeta:{}};
  validateAnnualPostseasonCandidate(snapshot,request,result);
  return result;
}
export function inspectAnnualPostseasonReceipts(world) {
  const receipts=world.contractEconomy.cycle.transitionReceipts.filter(r=>r.kind==='annual-postseason');
  const nativeFinal=world.contractEconomy.cycle.transitionReceipts.some(r=>r.kind==='annual-games'&&r.season===world.year&&r.nextGameDay===144);
  if(nativeFinal&&world.offseasonPlan?.playoff?.calendar?.progression!=='date')fail('正式ポストシーズンの計画識別が欠落しています。');
  let previous, replay;
  if(world.offseasonPlan?.year===world.year && world.offseasonPlan.playoff?.calendar?.progression==='date') replay=initPlayoff(world.teams,{year:world.year,schedule:world.schedule,chronological:true,...standingsContext(world.seasonHistory,world.allTeamResultsMap,world.year)});
  for(const r of receipts) {
    if(!Number.isInteger(r.season)||r.season<1||r.season>world.year||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0||r.version!==1 || r.revision!==r.baseRevision+1 || r.revision>world.contractEconomy.revision
      || r.id!==JSON.stringify(['annual-postseason',r.season,r.start,r.next]) || same(r.start,r.next)
      || !Array.isArray(r.dates)||!r.dates.length || !/^[a-f0-9]{32}$/.test(r.proof)
      || previous?.season===r.season && (!same(previous.next,r.start)||r.baseRevision<previous.revision)) fail('正式ポストシーズンの進行receiptが一致しません。');
    if(r.season===world.year) {
      if(!same(r.start,playoffPosition(replay))||!Array.isArray(r.steps)||!r.steps.length||r.completed!==r.steps.filter(s=>s.kind==='game').length)fail('正式ポストシーズンの保存位置が一致しません。');
      replay=replaySteps(replay,world.offseasonPlan.playoff,r.steps);
      if(!same(r.next,playoffPosition(replay)))fail('正式ポストシーズンの保存位置が一致しません。');
    }
    if(r.season===world.year && r.revision===world.contractEconomy.revision && r.proof!==proof(world)) fail('正式ポストシーズンの結果・成績が一致しません。');
    previous=r;
  }
  if(replay&&!same(replay,world.offseasonPlan.playoff))fail('正式ポストシーズンの保存済み履歴が一致しません。');
}
export function validateAnnualPostseasonCandidate(base,request,result) {
  const count=inspectRequest(base,request),w=result?.nextState;
  if(!w || w.saveId!==base.saveId||w.year!==base.year||w.myId!==base.myId||w.gameDay!==144
    ||w.contractEconomy.epoch!==base.contractEconomy.epoch||w.contractEconomy.revision!==base.contractEconomy.revision+1
    ||!same(w.schedule,base.schedule)||!same(w.farmCompetition,base.farmCompetition)) fail('正式ポストシーズン候補の識別・進行位置が一致しません。');
  validateEconomySave(w);
  validatePlayoffResults(w.offseasonPlan.playoff,{year:w.year,schedule:w.schedule,teams:w.teams});
  const receipts=w.contractEconomy.cycle.transitionReceipts,receipt=receipts.at(-1),prior=base.contractEconomy.cycle.transitionReceipts;
  if(receipts.length!==prior.length+1||!same(receipts.slice(0,-1),prior)||receipt.kind!=='annual-postseason'
    ||!same(receipt.start,position(base))||!same(receipt.next,position(w))||receipt.completed<0||receipt.completed>count
    ||receipt.proof!==proof(w)||!Array.isArray(receipt.steps)||receipt.steps.length<1||receipt.steps.length>count
    ||receipt.completed!==receipt.steps.filter(s=>s.kind==='game').length
    ||!same(replaySteps(base.offseasonPlan.playoff,w.offseasonPlan.playoff,receipt.steps),w.offseasonPlan.playoff)
    ||receipt.dates[0]!==base.contractEconomy.clock.date||receipt.dates.at(-1)!==w.contractEconomy.clock.date||!same(receipt.dates,civilDates(base.contractEconomy.clock.date,w.contractEconomy.clock.date)))
    fail('正式ポストシーズンの進行証跡が一致しません。');
  for(const field of ['gameResultsMap','allTeamResultsMap','allTeamBoxScoresMap','allStarDone','allStarResult'])
    if(!same(w[field],base[field])) fail('保存済み公式戦・特別日程の結果が変更されています。');
  for(const t of base.teams) {
    const n=w.teams.find(n=>n.id===t.id);
    if(!n || ['wins','losses','draws','noContests','rf','ra','clubFinance','revenueThisSeason','budget'].some(k=>!same(t[k],n[k])))
      fail('ポストシーズンで公式戦順位・収支が変更されています。');
    const expectedTrust=w.offseasonPlan.playoff.champion ? clamp((t.ownerTrust??50)+calcOwnerTrustDelta(w.myId,t,w.offseasonPlan.playoff),0,100) : (t.ownerTrust??50);
    if((n.ownerTrust??50)!==(t.id===w.myId?expectedTrust:(t.ownerTrust??50)))fail('ポストシーズンのオーナー評価が一致しません。');
    const games=receipt.steps.filter(s=>s.kind==='game'&&w.offseasonPlan.playoff[s.phase].teams.some(team=>team.id===t.id)).length;
    if((n.rotIdx??0)!==(t.rotIdx??0)+games) fail('ポストシーズンの先発進行位置が一致しません。');
    const players=new Map([...n.players,...n.farm].map(p=>[p.id,p]));
    if(players.size!==t.players.length+t.farm.length || [...t.players,...t.farm].some(p=>!players.has(p.id)||!samePlayer(p,players.get(p.id))))
      fail('ポストシーズンで所属・公式戦成績が変更されています。');
  }
  const championships=w.seasonHistory.championships;
  const old=base.seasonHistory.championships;
  if(!same({...w.seasonHistory,championships:old},base.seasonHistory)||!same(championships.slice(0,old.length),old)
    ||championships.length!==old.length+Number(Boolean(w.offseasonPlan.playoff.champion)))fail('ポストシーズンの年度履歴が一致しません。');
  for(const k of PLAYOFF_ORDER) {
    const a=base.offseasonPlan.playoff[k],b=w.offseasonPlan.playoff[k];
    if(a && (!b || !same(a.games,b.games.slice(0,a.games.length)))) fail('保存済みポストシーズン履歴が変更されています。');
  }
  return true;
}

// Replay published scores and rest decisions without simulating or drawing RNG.
// This binds operation count and ordering to the pre-existing series engine.
function replaySteps(opening, final, steps) {
 let p=opening;
 for(const step of steps) {
  p=advancePlayoff(p);
  if(p.champion || step.phase!==p.phase) fail('ポストシーズンの実行順が一致しません。');
  const s=p[p.phase],f=nextPlayoffFixture(s);
  if(step.number!==f.number || step.date!==f.date) fail('ポストシーズンの試合位置が一致しません。');
  let next;
  if(step.kind==='game') {
   const game=final[p.phase]?.games[s.games.length];
   if(!game)fail('ポストシーズンの試合結果が不足しています。');
   next=recordSeriesGame(s,{score:{my:game.scores[0],opp:game.scores[1]},inningSummary:game.inningSummary},f);
  } else if(step.kind==='rest') next={...s,delayDays:{...s.delayDays,[f.number]:(s.delayDays?.[f.number]??0)+1}};
  else fail('ポストシーズンの進行種別が不正です。');
  p=advancePlayoff({...p,[p.phase]:next});
 }
 return encodePlayoff(p);
}

function immutablePlayer(p) {
 const {playoffStats,injuryDaysLeft,injury,injuryPart,registrationCooldownDays,...kept}=p;return kept;
}
function civilDates(start,end) {
 const dates=[];
 for(let date=start;date<=end;) {dates.push(date);const d=new Date(`${date}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+1);date=d.toISOString().slice(0,10);}
 return dates;
}

function samePlayer(a,b) {
 const x=immutablePlayer(a),y=immutablePlayer(b);
 return [...new Set([...Object.keys(x),...Object.keys(y)])].every(k=>same(x[k],y[k]));
}
