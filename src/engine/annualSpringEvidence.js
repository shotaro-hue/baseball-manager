import { validateClubFinance } from './clubFinance';
import { annualDraftProof } from './annualDraftEvidence';
const stable = v => JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const fail = () => {throw Error('翌春の年度移行・加入・旧ドラフトの証跡が一致しません。');};
// Logical corruption checksum; immutable receipt history binds this proof.
export function springFinanceProof(rows) {
  const json=stable(rows),words=[2166136261,3335557771,1234567891,2246822519];
  for(let i=0;i<json.length;i++)for(let j=0;j<words.length;j++)words[j]=Math.imul(words[j]^json.charCodeAt(i),16777619+j*2)>>>0;
  return words.map(n=>n.toString(16).padStart(8,'0')).join('');
}
export function recordedSpringFinances(world) {
  return world.teams.filter(t=>t.clubFinance!==undefined).map(t=>{
    validateClubFinance(t.clubFinance);
    if(t.clubFinance.year!==world.year)fail();
    return {teamId:t.id,finance:t.clubFinance};
  });
}
// The constructor already records the native birth year. Do not infer an
// initial season from an empty lifecycle in a migrated or later-year save.
export function isNativeInitialSeason(world, season) {
  const e=world.contractEconomy, id=JSON.stringify(['new-game',world.saveId]), m=e.migration;
  return e.epoch===id && m?.migrationId===id && m.status==='applied'
    && m.fromSaveId===world.saveId && m.observedSeason===season && m.earliestOffseason===season
    && e.faExerciseBirth?.season===season;
}
export function inspectSpringReceipts(world) {
  const e=world.contractEconomy,seen=new Set(), starts=new Set();let revision=-1,startRevision=-1;
  for(const r of e.cycle.transitionReceipts) {
    if(r.kind==='annual-season-start') {
      if(starts.has(r.season)||r.revision<=startRevision)fail();
      starts.add(r.season);startRevision=r.revision;
      if(!Number.isInteger(r.season)||r.season>world.year||r.id!==JSON.stringify([world.saveId,e.epoch,r.season,'annual-season-start'])
        ||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0||r.revision!==r.baseRevision+1||r.revision>e.revision
        ||!['cs','champion','pennant','rebuild'].includes(r.goal)
        ||!(e.cycle.transitionReceipts.some(t=>t.kind==='annual-spring'&&t.nextSeason===r.season&&t.revision<=r.baseRevision)
          || e.cycle.transitionReceipts[0]===r && isNativeInitialSeason(world,r.season)))fail();
    }
    if(r.kind!=='annual-spring')continue;
    if(r.version!==1 || !Number.isInteger(r.season) || r.season<1 || r.nextSeason!==r.season+1 || r.nextSeason>world.year
      || r.id!==JSON.stringify([world.saveId,e.epoch,r.season,'annual-spring']) || seen.has(r.season)
      || !Number.isSafeInteger(r.baseRevision) || r.baseRevision<0 || r.revision!==r.baseRevision+1 || r.revision>e.revision || r.revision<=revision
      || !Array.isArray(r.joinIds) || new Set(r.joinIds).size!==r.joinIds.length
      || !Number.isSafeInteger(r.careerEntries) || r.careerEntries<0 || e.engine.spending.ledger.closedThroughSeason<r.season)fail();
    const archive=world.seasonHistory?.annualOffseasons?.find(a=>a.year===r.season);
    if(!archive || archive.plan?.year!==r.season || stable(r.draftProof)!==stable(annualDraftProof({...world,year:r.season,offseasonPlan:archive.plan})))fail();
    {
      if(r.financeArchiveVersion!==1 || !Array.isArray(archive.clubFinances) || r.financeProof!==springFinanceProof(archive.clubFinances))fail();
      const ids=new Set();
      for(const row of archive.clubFinances) {
        if(!world.teams.some(t=>t.id===row?.teamId)||ids.has(row.teamId)||row.finance?.year!==r.season)fail();
        validateClubFinance(row.finance);ids.add(row.teamId);
      }
    }
    const actualJoins=e.engine.transactions.filter(t=>{try{const id=JSON.parse(t.id);return Array.isArray(id)&&id[0]===r.id;}catch{return false;}}).map(t=>t.id);
    if(stable([...actualJoins].sort())!==stable([...r.joinIds].sort()))fail();
    for(const id of r.joinIds) {
      const t=e.engine.transactions.find(t=>t.id===id);let c;try{c=JSON.parse(t?.signature);}catch{fail();}
      if(!['join-rookie','join-fa','join-fa-personnel'].includes(c.type) || c.id!==id || id!==JSON.stringify([r.id,c.type,c.proposalId]))fail();
    }
    seen.add(r.season);revision=r.revision;
  }
}
