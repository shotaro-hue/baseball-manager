// Compare already-saved real checkpoints without normalizing player/finance data.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makeCareerEntry,getCareerEntryKey,buildCareerLogSummary,addCareerLogSummaries,normalizeCareerLogSummary} from '../src/engine/careerStats.js';
import {hasRecordedFirstTeamSeason} from '../src/engine/seasonParticipants.js';
const dir=process.argv[2],oldCheckpoint=JSON.parse(readFileSync(`${dir}/ready.checkpoint.json`));
const newCheckpoint=JSON.parse(readFileSync(`${dir}/spring.checkpoint.json`));
const before=oldCheckpoint.world,after=newCheckpoint.world;
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const hash=v=>createHash('sha256').update(stable(v)).digest('hex');
const bytes=v=>Buffer.byteLength(JSON.stringify(v));
const check=(ok,label)=>{if(!ok)throw Error(label);};
const b=before.contractEconomy,a=after.contractEconomy,all=w=>w.teams.flatMap(t=>[...t.players,...t.farm]);
const oldPlayers=all(before),players=all(after),nextById=new Map(players.map(p=>[p.id,p]));
const holds=b.engine.spending.reservations.filter(h=>h.kind==='rookie');
check(after.year===before.year+1&&after.gameDay===1,'year');
check(hash(b.budgetPolicies)===hash(a.budgetPolicies),'approved budget changed');
check(before.teams.every(t=>t.budget===after.teams.find(c=>c.id===t.id).budget),'available budget changed');
check(b.engine.spending.ledger.records.every((r,i)=>hash(r)===hash(a.engine.spending.ledger.records[i])),'old contract history changed');
check(holds.every(h=>{const r=a.engine.spending.ledger.records.find(r=>r.actionId===h.proposal.id);return r&&hash(r.contract)===hash(h.proposal.contract)&&r.effectiveDate===h.proposal.effectiveDate;}),'rookie terms');
check(holds.every(h=>nextById.get(h.proposal.contract.playerId)?.age===before.offseasonPlan.draftResult.pool.find(p=>p.id===h.proposal.contract.playerId)?.age),'rookie age');
check(oldPlayers.every(p=>!Number.isFinite(p.age)||nextById.get(p.id)?.age===p.age+1),'veteran age');
check(players.every(p=>(p.stats?.PA??0)===0&&(p.stats?.BF??0)===0),'new season stats');
const archive=after.seasonHistory.annualOffseasons.find(r=>r.year===before.year);
check(hash(archive.plan)===hash(before.offseasonPlan),'cohort archive');
check(hash(archive.clubFinances)===hash(before.teams.filter(t=>t.clubFinance!==undefined).map(t=>({teamId:t.id,finance:t.clubFinance}))),'operating finance archive');
check(a.engine.spending.reservations.length===0,'remaining holds');
const receipt=a.cycle.transitionReceipts.find(r=>r.kind==='annual-spring'&&r.season===before.year);
const joinTypes=Object.fromEntries(['join-rookie','join-fa','join-fa-personnel'].map(kind=>[kind,receipt.joinIds.filter(id=>JSON.parse(id)[1]===kind).length]));
// Check actual player seasons, not only aggregate counts or world hashes.
const sources=new Map(),owners=new Map(),active=new Set(before.teams.flatMap(t=>t.players.map(p=>p.id)));
for(const t of before.teams)for(const p of [...t.players,...t.farm]){sources.set(p.id,p);owners.set(p.id,t.id);}
for(const p of [...before.faPool,...(b.engine.acquisitions??[]).filter(m=>!m.joinedDate).map(m=>m.player),
  ...(b.engine.faPersonnelMoves??[]).filter(m=>!m.joinedDate).map(m=>m.player)]) {
  sources.set(p.id,p);if(p.faEnteredYear===before.year)owners.set(p.id,p.faOriginTeamId);
}
for(const d of [...(b.engine.offseasonDepartures??[]),...(b.engine.faDeclarations??[])])if(d.season===before.year)owners.set(d.player.id,d.teamId);
for(const m of (b.engine.faPersonnelMoves??[]).filter(m=>!m.joinedDate))owners.set(m.player.id,m.fromTeamId);
const afterPlayers=new Map([...players,...after.faPool].map(p=>[p.id,p]));
const careerRows=new Map(newCheckpoint.careers.map(r=>[r.playerId,r.careerEntries]));
let priorEntriesPreserved=0;
for(const row of oldCheckpoint.careers) {
  const next=new Map((careerRows.get(row.playerId)??[]).map(r=>[getCareerEntryKey(r),r]));
  for(const entry of row.careerEntries) {
    check(stable(next.get(getCareerEntryKey(entry)))===stable(entry),`existing career changed:${row.playerId}:${getCareerEntryKey(entry)}`);
    priorEntriesPreserved++;
  }
}
const playerCareers=[];
for(const [id,p]of sources) {
  const next=afterPlayers.get(id);check(!!next,`missing player:${id}`);
  const origin=before.teams.find(t=>t.id===owners.get(id));
  const shouldArchive=origin&&(active.has(id)||(p.faEnteredYear===before.year&&p.faOriginRoster!=='farm')
    ||hasRecordedFirstTeamSeason(p)||hasRecordedFirstTeamSeason({stats:p.playoffStats}));
  const rows=(careerRows.get(String(id))??[]).filter(r=>r.year===before.year);
  if(shouldArchive) {
    const expected=makeCareerEntry(p.stats,p.playoffStats,before.year,origin.id,origin.name);
    const saved=[...(p.recentCareerLog??[]),...(p.careerLog??[])].find(r=>getCareerEntryKey(r)===getCareerEntryKey(expected));
    const actual=rows.filter(r=>getCareerEntryKey(r)===getCareerEntryKey(expected));
    check(actual.length===1&&stable(actual[0])===stable(saved??expected),`old season mismatch:${id}`);
    check(next.recentCareerLog?.some(r=>stable(r)===stable(actual[0])),`compact mismatch:${id}`);
    const oldSummary=normalizeCareerLogSummary(p.careerLogSummary??buildCareerLogSummary(p.careerLog));
    const expectedSummary=saved||p.faArchivedYear===before.year?oldSummary:addCareerLogSummaries(oldSummary,buildCareerLogSummary([expected]));
    check(stable(next.careerLogSummary)===stable(expectedSummary),`career total mismatch:${id}`);
  } else if(p.faEnteredYear<before.year) check(rows.length===0,`invented unsigned season:${id}`);
  const worked=!!origin||p.faEnteredYear===before.year,dev=!!(p.isIkusei||p.育成);
  const expectedService=worked?(p.serviceYears??0)+(dev?0:1):p.serviceYears;
  const expectedIkusei=worked?(dev?(p.ikuseiYears??0)+1:0):p.ikuseiYears;
  check(next.serviceYears===expectedService&&next.ikuseiYears===expectedIkusei,`service counters:${id}`);
  playerCareers.push({playerId:id,originTeamId:origin?.id??null,destinationTeamId:after.teams.find(t=>[...t.players,...t.farm].some(p=>p.id===id))?.id??null,
    archived:!!shouldArchive,stats:p.stats,playoffStats:p.playoffStats,savedSeason:rows,careerLogSummary:next.careerLogSummary,serviceYears:next.serviceYears,ikuseiYears:next.ikuseiYears});
}
for(const h of holds)check(!(careerRows.get(String(h.proposal.contract.playerId))??[]).some(r=>r.year===before.year),`invented rookie season:${h.proposal.contract.playerId}`);
writeFileSync(`${dir}/player-careers.json`,JSON.stringify(playerCareers,null,2));
const clubs=after.teams.map(t=>({teamId:t.id,roster:t.players.length+t.farm.length,controlled:[...t.players,...t.farm].filter(p=>!p.isIkusei&&!p.育成).length,development:[...t.players,...t.farm].filter(p=>p.isIkusei||p.育成).length,budgetBefore:before.teams.find(c=>c.id===t.id).budget,budgetAfter:t.budget,rosterIssues:t.springRosterIssues}));
check(clubs.every(t=>t.controlled<=70),'controlled cap');
const result={beforeYear:before.year,afterYear:after.year,beforeRoster:oldPlayers.length,afterRoster:players.length,joinTypes,oldContractRecords:b.engine.spending.ledger.records.length,newContractRecords:a.engine.spending.ledger.records.length,allOldContractsUnchanged:true,rookieTermsAndAgePreserved:true,veteransAgedOnce:true,approvedAndAvailableBudgetsUnchanged:true,cohortPreserved:true,operatingFinancesPreserved:archive.clubFinances.length,newYearStatsReset:true,farmYear:after.farmCompetition.year,farmNextRound:after.farmCompetition.nextRound,farmArchives:after.seasonHistory.farmArchives.length,matchArchives:after.scheduleArchive.length,scheduleDays:after.schedule.length,standingsYears:after.seasonHistory.standingsHistory.map(r=>r.year),clubs,hashes:{beforeEconomy:hash(b),afterEconomy:hash(a),cohort:hash(archive.plan),oldFinances:hash(archive.clubFinances)}};
result.playerCareerChecks={players:playerCareers.length,archived:playerCareers.filter(p=>p.archived).length,rookiesWithoutOldSeason:holds.length,priorEntriesPreserved,allMatched:true};
result.historyBytes={before:{careers:bytes(oldCheckpoint.careers),seasonHistory:bytes(before.seasonHistory),scheduleArchive:bytes(before.scheduleArchive),farmCompetition:bytes(before.farmCompetition)},after:{careers:bytes(newCheckpoint.careers),seasonHistory:bytes(after.seasonHistory),scheduleArchive:bytes(after.scheduleArchive),farmCompetition:bytes(after.farmCompetition),farmArchives:bytes(after.seasonHistory.farmArchives),annualOffseasons:bytes(after.seasonHistory.annualOffseasons)}};
writeFileSync(`${dir}/comparison.json`,JSON.stringify(result,null,2));console.log(JSON.stringify({joinTypes,contractsUnchanged:true,budgetsUnchanged:true,finances:archive.clubFinances.length}));
