import {validateRegularResult,outcomeFields} from './unavailableFixture';
import { calcAllStarTriggerDay } from './scheduleGen';
import { SEASON_PARAMS, getDefaultParams } from '../data/scheduleParams';
// Logical corruption checksum, as with the existing spring finance proof.
// Bind the engine's completed player statistics to the formal candidate. This
// is not an authorization signature and never replaces postGame regression.
export function annualGameStatsProof(world) {
  const rows=world.teams.flatMap(t=>[...t.players,...t.farm].map(p=>[p.id,p.stats??{}]))
    .sort((a,b)=>JSON.stringify(a[0])<JSON.stringify(b[0])?-1:JSON.stringify(a[0])>JSON.stringify(b[0])?1:0);
  return annualGameEvidenceProof(rows);
}
export function annualGameEvidenceProof(value) {
  const json=JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  let a=2166136261,b=3335557771,c=1234567891,d=2246822519;
  for(let i=0;i<json.length;i++) {
    const code=json.charCodeAt(i);
    a=Math.imul(a^code,16777619);
    b=Math.imul(b^code,16777621);
    c=Math.imul(c^code,16777623);
    d=Math.imul(d^code,16777625);
  }
  return [a,b,c,d].map(n=>(n>>>0).toString(16).padStart(8,'0')).join('');
}

export function annualUnplayedProof(world,start,end) {
  const rows=[];
  for(let day=start;day<end;day++)for(const pair of world.schedule[day]?.matchups??[]) {
    const r=world.allTeamResultsMap?.[pair.homeId]?.[day];
    if(r?.outcome)rows.push([day,pair.homeId,pair.awayId,r.myScore,r.oppScore,outcomeFields(r)]);
  }
  return rows.length?annualGameEvidenceProof(rows):undefined;
}

import { parseContractDate } from './contractCalendar';

// Read-only persisted evidence. No scheduling, simulation, repair or RNG here.
// Old annual saves have no such receipts and retain their existing validation.
export function inspectAnnualGameReceipts(world) {
  const e=world.contractEconomy, seen=new Set(), lastBySeason=new Map();
  for(const t of world.teams) {
    const rows=Object.values(world.allTeamResultsMap?.[t.id]??{});
    if(t.noContests!==undefined&&(!Number.isSafeInteger(t.noContests)||t.noContests<0))throw Error('双方不成立の日程消化数が不正です。');
    if((t.noContests??0)!==rows.filter(r=>r.outcome==='no-contest').length)throw Error('双方不成立の日程消化数が一致しません。');
    if(t.clubFinance&&(t.clubFinance.unplayedRounds?.some(day=>!world.allTeamResultsMap?.[t.id]?.[day]?.outcome)
      ||rows.some(r=>r.outcome)&&rows.filter(r=>r.outcome).length!==(t.clubFinance.unplayedRounds?.length??0)))throw Error('未開催の収支計上日程が一致しません。');
  }
  for(const r of e.cycle.transitionReceipts.filter(r=>r.kind==='annual-games')) {
    const fail=()=>{throw Error('正式試合の進行receipt・保存済み結果が一致しません。');};
    const prev=lastBySeason.get(r.season);
    if(r.version!==1 || !Number.isInteger(r.season) || r.season<1 || r.season>world.year
      || !Number.isInteger(r.startGameDay) || r.startGameDay<1 || !Number.isInteger(r.nextGameDay)
      || r.nextGameDay<=r.startGameDay || r.nextGameDay>144
      || r.id!==JSON.stringify(['annual-games',r.season,r.startGameDay,r.nextGameDay]) || seen.has(r.id)
      || !Number.isSafeInteger(r.baseRevision) || r.baseRevision<0 || r.revision!==r.baseRevision+1 || r.revision>e.revision
      || prev && (r.startGameDay!==prev.nextGameDay || r.baseRevision<prev.revision)
      || !/^[a-f0-9]{32}$/.test(r.statsProof)
      || !Array.isArray(r.dates) || r.dates.length<2 || !Array.isArray(r.cpuTrades)) fail();
    let last;
    for(const date of r.dates) {
      if(parseContractDate(date).year!==r.season) fail();
      if(last) {const d=new Date(`${last}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+1);if(date!==d.toISOString().slice(0,10))fail();}
      last=date;
    }
    for(const trade of r.cpuTrades) if(!Number.isInteger(trade.day) || trade.day<r.startGameDay || trade.day>=r.nextGameDay
      || !e.engine.transactions.some(t=>t.id===trade.id)) fail();
    if(r.season===world.year) {
      if(r.unplayedProof!==annualUnplayedProof(world,r.startGameDay,r.nextGameDay))fail();
      const trigger = calcAllStarTriggerDay(world.schedule, (SEASON_PARAMS[world.year] ?? getDefaultParams(world.year)).allStarSkipDates);
      if (r.startGameDay <= trigger && r.nextGameDay > trigger && !r.specialSchedule) fail();
      if (r.specialSchedule && (r.specialSchedule.kind !== 'all-star'
        || JSON.stringify(r.specialSchedule) !== JSON.stringify(annualSpecialScheduleEvidence(world))
        || r.specialSchedule.dates.some(d => !r.dates.includes(d)))) fail();
      if(r.nextGameDay>world.gameDay || r.revision===e.revision && r.statsProof!==annualGameStatsProof(world))fail();
      for(let day=r.startGameDay;day<r.nextGameDay;day++) for(const pair of world.schedule?.[day]?.matchups??[]) {
        const a=world.allTeamResultsMap?.[pair.homeId]?.[day],b=world.allTeamResultsMap?.[pair.awayId]?.[day];
        validateRegularResult(a,b,pair);
        for(const id of [pair.homeId,pair.awayId]) {
          const t=world.teams.find(t=>t.id===id);
          if(t?.clubFinance && !t.clubFinance.postedRounds.includes(day))fail();
        }
        if([pair.homeId,pair.awayId].includes(world.myId)) {
          const g=world.gameResultsMap?.[day],score=pair.homeId===world.myId?a:b;
          if(!g || g.myScore!==score.myScore || g.oppScore!==score.oppScore || g.won!==score.won || g.drew!==score.drew||JSON.stringify(outcomeFields(g))!==JSON.stringify(outcomeFields(score))||score.outcome&&((g.log??[]).length||(g.inningSummary??[]).length))fail();
        }
      }
    }
    seen.add(r.id);lastBySeason.set(r.season,r);
  }
}

// schedule[144/145] are dated exhibitions, never official round positions.
export function annualSpecialScheduleEvidence(world) {
  const entries = world.schedule.filter(d => d?.isAllStar);
  const result = world.allStarResult;
  if (entries.length !== 2 || entries.some((d,i) => d.allStarGame !== i+1)
    || !world.allStarDone || !result?.rosters?.ce?.length || !result?.rosters?.pa?.length
    || [result.gameResult?.game1, result.gameResult?.game2].some(g => !g
      || ![g.score?.ce,g.score?.pa].every(n => Number.isSafeInteger(n) && n >= 0)))
    throw Error('正式オールスターの日程・選出・結果を確認できません。');
  const selected=[...result.rosters.ce,...result.rosters.pa];
  if(result.rosters.ce.length!==29 || result.rosters.pa.length!==29 || [result.gameResult.game1.mvp,result.gameResult.game2.mvp].some(p=>p&&!selected.some(s=>s.id===p.id)) || new Set(selected.map(p=>p.id)).size!==selected.length || result.rosters.ce.some(p=>p.allStarLeague!=='セ') || result.rosters.pa.some(p=>p.allStarLeague!=='パ'))
    throw Error('正式オールスターの選出が重複しています。');
  const dates = entries.map(d => `${world.year}-${String(d.date.month).padStart(2,'0')}-${String(d.date.day).padStart(2,'0')}`);
  dates.forEach(d => parseContractDate(d));
  if (dates[0] >= dates[1] || dates[1] >= world.contractEconomy.clock.date)
    throw Error('正式オールスターの日付と次の公式戦が一致しません。');
  return { kind: 'all-star', dates, resultProof: annualGameEvidenceProof(result) };
}
export function validateAnnualSpecialSchedule(base, next) {
  const trigger = calcAllStarTriggerDay(base.schedule, (SEASON_PARAMS[base.year] ?? getDefaultParams(base.year)).allStarSkipDates);
  const crossed = base.gameDay <= trigger && next.gameDay > trigger;
  if (Boolean(next.allStarDone) !== (Boolean(base.allStarDone) || crossed))
    throw Error('正式オールスターの進行位置と結果が一致しません。');
  const selected = new Set(!base.allStarDone && next.allStarDone
    ? [...next.allStarResult.rosters.ce,...next.allStarResult.rosters.pa].map(p=>p.id) : []);
  const previous = new Map(base.teams.flatMap(t=>[...t.players,...t.farm]).map(p=>[p.id,p]));
  if([...selected].some(id=>!previous.has(id)))throw Error('オールスターの選出に所属しない選手が含まれています。');
  if ((base.allStarDone || !next.allStarDone) && (Boolean(base.allStarDone)!==Boolean(next.allStarDone) || JSON.stringify(base.allStarResult ?? null) !== JSON.stringify(next.allStarResult ?? null)))
    throw Error('保存済みオールスター結果が変更されています。');
  for (const t of next.teams) for (const p of [...t.players,...t.farm]) {
    if ((p.allStarSelections ?? 0) !== (previous.get(p.id)?.allStarSelections ?? 0) + Number(selected.has(p.id)))
      throw Error('オールスターの選出回数が一致しません。');
  }
}
