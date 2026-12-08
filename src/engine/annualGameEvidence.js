// Logical corruption checksum, as with the existing spring finance proof.
// Bind the engine's completed player statistics to the formal candidate. This
// is not an authorization signature and never replaces postGame regression.
export function annualGameStatsProof(world) {
  const rows=world.teams.flatMap(t=>[...t.players,...t.farm].map(p=>[p.id,p.stats??{}]))
    .sort((a,b)=>JSON.stringify(a[0])<JSON.stringify(b[0])?-1:JSON.stringify(a[0])>JSON.stringify(b[0])?1:0);
  const json=JSON.stringify(rows,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
  const words=[2166136261,3335557771,1234567891,2246822519];
  for(let i=0;i<json.length;i++)for(let j=0;j<words.length;j++)words[j]=Math.imul(words[j]^json.charCodeAt(i),16777619+j*2)>>>0;
  return words.map(n=>n.toString(16).padStart(8,'0')).join('');
}

import { parseContractDate } from './contractCalendar';

// Read-only persisted evidence. No scheduling, simulation, repair or RNG here.
// Old annual saves have no such receipts and retain their existing validation.
export function inspectAnnualGameReceipts(world) {
  const e=world.contractEconomy, seen=new Set(), lastBySeason=new Map();
  for(const r of e.cycle.transitionReceipts.filter(r=>r.kind==='annual-games')) {
    const fail=()=>{throw Error('正式試合の進行receipt・保存済み結果が一致しません。');};
    const prev=lastBySeason.get(r.season);
    if(r.version!==1 || !Number.isInteger(r.season) || r.season<1 || r.season>world.year
      || !Number.isInteger(r.startGameDay) || r.startGameDay<1 || !Number.isInteger(r.nextGameDay)
      || r.nextGameDay<=r.startGameDay || r.nextGameDay>143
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
      if(r.nextGameDay>world.gameDay || r.revision===e.revision && r.statsProof!==annualGameStatsProof(world))fail();
      for(let day=r.startGameDay;day<r.nextGameDay;day++) for(const pair of world.schedule?.[day]?.matchups??[]) {
        const a=world.allTeamResultsMap?.[pair.homeId]?.[day],b=world.allTeamResultsMap?.[pair.awayId]?.[day];
        if(!a || !b || a.myScore!==b.oppScore || a.oppScore!==b.myScore
          || a.won!==(a.myScore>a.oppScore) || b.won!==(b.myScore>b.oppScore)
          || a.drew!==(a.myScore===a.oppScore) || b.drew!==a.drew)fail();
        for(const id of [pair.homeId,pair.awayId]) {
          const t=world.teams.find(t=>t.id===id);
          if(t?.clubFinance && !t.clubFinance.postedRounds.includes(day))fail();
        }
        if([pair.homeId,pair.awayId].includes(world.myId)) {
          const g=world.gameResultsMap?.[day],score=pair.homeId===world.myId?a:b;
          if(!g || g.myScore!==score.myScore || g.oppScore!==score.oppScore || g.won!==score.won || g.drew!==score.drew)fail();
        }
      }
    }
    seen.add(r.id);lastBySeason.set(r.season,r);
  }
}
