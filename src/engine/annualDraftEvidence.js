import { draftContractSalary } from './draftSalary';
const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k,x[k]])) : x);
const fail = () => {throw Error('正式ドラフトの候補・観測・指名・抽選と保存証跡が一致しません。');};
// Small logical checksum, not an authentication primitive. The save history
// extension protects the receipt itself; no second candidate/result ledger.
function checksum(value) {
  const text=stable(value),words=[2166136261,3335557771,1234567891,2246822519];
  for(let i=0;i<text.length;i++)for(let j=0;j<words.length;j++)words[j]=Math.imul(words[j]^text.charCodeAt(i),16777619+j*2)>>>0;
  return words.map(n=>n.toString(16).padStart(8,'0')).join('');
}
export function annualDraftClassProof(world) {
  const pool=world.offseasonPlan?.draftResult?.pool??world.offseasonPlan?.draftPool;
  if(!Array.isArray(pool))fail();
  return {version:1,season:world.year,checksum:checksum(pool.map(player=>{
    const out={...player,salary:draftContractSalary(player)};delete out._drafted;delete out._r1winner;return out;
  }))};
}
export function annualDraftProof(world) {
  const p=world.offseasonPlan,pool=p?.draftResult?.pool??p?.draftPool??[],assignments={};
  for(const player of pool)if(player._drafted)assignments[player.id]=player._r1winner;
  Object.assign(assignments,p?.draftResult?.drafted??p?.draftViews?.draft?.drafted??{});
  // A formal decline releases an assignment, but never erases the original
  // nomination evidence. Normalize both before and after that child command.
  for(const t of world.contractEconomy.engine.transactions) {
    let c;try{c=JSON.parse(t.signature);}catch{continue;}
    if(c.type==='decline-rookie'&&Object.hasOwn(assignments,c.playerId)&&assignments[c.playerId]==='refused')assignments[c.playerId]=c.teamId;
  }
  const views=p?.draftViews??{},draft={...views.draft};delete draft.drafted;
  return {version:1,season:world.year,checksum:checksum({pool:pool.map(player=>{
    const out={...player,salary:draftContractSalary(player)};delete out._drafted;delete out._r1winner;return out;
  }),assignments,evaluation:p?.draftEvaluation,rules:p?.draftRules,allocation:p?.draftAllocation,
    lottery:{...views.lottery,confirmedPicks:views.lottery?.confirmedPicks??{}},draft,complete:!!p?.draftResult})};
}
export function validateAnnualDraftEvidence(world) {
  const e=world.contractEconomy;if(e?.mode!=='annual')return;
  const proofs=[];
  for(const t of e.engine.transactions) {
    if(t.draftPreparation&&(!t.cpuContracts||t.draftPreparation.version!==1
      ||!Number.isInteger(t.draftPreparation.season)||t.draftPreparation.season<1||t.draftPreparation.season>world.year
      || !/^[0-9a-f]{32}$/.test(t.draftPreparation.checksum)))fail();
    if(t.draftPreparation&&t.draftPreparation.season===world.year
      &&stable(t.draftPreparation)!==stable(annualDraftClassProof(world)))fail();
    if(!t.annualDraft)continue;
    let r;try{r=JSON.parse(t.signature);}catch{fail();}
    if(t.annualDraft.version!==1||!Number.isInteger(r.season)||r.season<1||r.season>world.year
      || !/^[0-9a-f]{32}$/.test(t.annualDraft.checksum)||t.annualDraft.season!==r.season||r.saveId!==world.saveId||r.epoch!==e.epoch
      ||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0||r.baseRevision>=e.revision
      ||t.id!==JSON.stringify(['annual-draft',r.season,r.baseRevision])||stable(r)!==t.signature)fail();
    if(t.cpuRookies)for(const row of t.cpuRookies) {
      const child=e.engine.transactions.find(t=>t.id===row.transactionId);let c;
      try{c=JSON.parse(child.signature);}catch{fail();}
      if(typeof row.reason!=='string'||!row.reason||row.teamId===world.myId
        || !['reserved','declined'].includes(row.outcome)
        ||(row.outcome==='reserved'?(c.type!=='reserve-rookie'||c.proposal.teamId!==row.teamId||c.proposal.contract.playerId!==row.playerId)
          :(c.type!=='decline-rookie'||c.teamId!==row.teamId||c.playerId!==row.playerId)))fail();
    }
    if(r.season===world.year)proofs.push(t.annualDraft);
  }
  if(proofs.length&&stable(proofs.at(-1))!==stable(annualDraftProof(world)))fail();
}
