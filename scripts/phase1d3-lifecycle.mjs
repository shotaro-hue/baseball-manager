// Optional suffix of validate-phase1d3: real played PS -> formal next spring.
// Explicit validation-only GM policy; never rewrites players, money or receipts.
import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

// The existing save writer materializes empty career fields for fresh owned
// players. Only that absent -> empty representation is canonicalized; never
// erase a previous player's history or any supplied career/statistic value.
export function canonicalNewValidationPlayers(players,previousIds,emptySummary) {
 const fields=['careerLog','recentCareerLog','careerLogSummary','trimmedCareerLogSummary'];
 return players.map(p=>!previousIds.has(p.id)&&fields.every(k=>p[k]===undefined)
  ? {...p,careerLog:[],recentCareerLog:[],careerLogSummary:{...emptySummary},trimmedCareerLogSummary:{...emptySummary}}:p);
}

export async function validateLifecycle({server,world,commit,out,checkpoint,resume,onStage}) {
 const load=path=>server.ssrLoadModule(`/src/engine/${path}.js`);
 const {nextOffseason}=await server.ssrLoadModule('/scripts/annual-played/path.js');
 const {annualDraftRequest,reduceAnnualDraftRequest,annualRookieProgress}=await load('annualDraft');
 const {rookieRequest,reduceRookieRequest}=await load('rookieContracts');
 const {reduceEconomyCommand,toAnnualState}=await load('contractEconomy');
 const {postingApplicationViews}=await load('annualPostingApplications');
 const {postingDecisionRequest,reducePostingDecisionRequest}=await load('humanPosting');
 const {springTransitionRequest,reduceSpringTransitionRequest,reduceStartAnnualSeasonRequest}=await load('annualSpring');
 const {validateEconomySave}=await load('economyPersistence');
 const healthy=process.env.PHASE1D3_HEALTHY_OPENING==='1';
 const {renewalRequest,reduceRenewalRequest}=await load('renewalDecisions');
 const {calcPlayerDemand}=await load('contract');
 const {savedYearEndSalary}=await load('annualYearEndGrowth');
 const {contractEmploymentAt}=await load('contractLedger');
 const {isIkuseiPlayer}=await load('rosterCapacity');
 const oldYear=resume?.oldYear??world.year,playoff=resume?.playoff??structuredClone(world.offseasonPlan.playoff),championships=resume?.championships??structuredClone(world.seasonHistory.championships);
 const report=resume?.report??{policy:{retirement:'accept all human retirement candidates',posting:'reject pending human applications',renewal:'explicit expiry of unrenewed human contracts',draft:'explicit automatic human nominations',rookies:'reserve if formally admissible, otherwise explicitly decline'},boundaries:[]};
 if(healthy)report.policy.renewal='retain existing multi-year players and 50 controlled players (active first, then affordable depth); offer displayed demand for one year before market turns; explicitly expire only players without next-year employment';
 let w=world;
 const done=label=>report.boundaries.some(b=>b.label===label);
 const saveCheckpoint=()=>checkpoint?.({oldYear,playoff,championships,report});
 async function publish(label,result) {
  if(!result.ok)throw Error(`${label}:${result.error}`);
  const started=performance.now();w=await commit(result.world,result.careerEntries?{careerEntries:result.careerEntries}:{},
   // Contract-only operations retain the same archive reference. Keep their
   // full world/career/CAS/readback checks; traverse all old event bytes at the
   // spring/start/game boundaries rather than for every individual offer.
   {inspectArchive:!healthy||['spring','season-start'].includes(label),coldLoad:!healthy||['spring','season-start'].includes(label)});
  validateEconomySave(w);
  const savedPlan=w.year===oldYear?w.offseasonPlan:w.seasonHistory.annualOffseasons.find(a=>a.year===oldYear)?.plan;
  if(!isDeepStrictEqual(savedPlan?.playoff,playoff)||!isDeepStrictEqual(w.seasonHistory.championships,championships))throw Error(`${label}:past PS changed`);
  report.boundaries.push({label,year:w.year,revision:w.contractEconomy.revision,verification:!healthy||['spring','season-start'].includes(label)?'cold-load':'cas-readback',saveColdMs:performance.now()-started,players:w.teams.reduce((n,t)=>n+t.players.length+t.farm.length,0),bytes:Buffer.byteLength(JSON.stringify(w))});
  console.log(`lifecycle:${label}: ${w.year} revision ${w.contractEconomy.revision}`);
  await writeFile(`${out}/lifecycle-progress.json`,JSON.stringify(report,null,2));
  // Checkpoint is restart transport, not the formal persistence assertion above.
  // Exporting all unchanged archive stores for every offer repeats costly transport work.
  // Healthy runs retain every CAS/readback comparison, and export at most five
  // operations apart; named stop/stage boundaries always remain resumable.
  if(!healthy||!/^(renewal-offer:|market-turn-|human-expiry:)/.test(label)
    ||report.boundaries.length%5===0||process.env.PHASE1D3_STOP_AFTER===label)await saveCheckpoint();
  return w;
 }
 if(!healthy||!resume)await saveCheckpoint();
 for(const stage of ['retired','demands','posted','cpu-contracts-and-market',...Array.from({length:37},(_,i)=>`market-turn-${i+1}`)]) {
  if(done(stage)) {
   if(onStage)w=await onStage({server,world:w,stage,publish,out,done,season:oldYear});
   continue;
  }
  if(healthy&&stage==='posted') {
   const team=w.teams.find(t=>t.id===w.myId),owned=[...team.players,...team.farm];
   const future=new Set(contractEmploymentAt(w.contractEconomy.engine.spending.ledger,`${w.year+1}-02-01`).filter(e=>e.teamId===w.myId).map(e=>e.contract.playerId));
   const retained=new Set(owned.filter(p=>future.has(p.id)).map(p=>p.id));
   const active=new Set(team.players.map(p=>p.id));
   const available=owned.filter(p=>!isIkuseiPlayer(p));
   const price=p=>savedYearEndSalary(w,p.id)?.demandSalary??p.salary;
   const sorted=[...available].sort((a,b)=>Number(active.has(b.id))-Number(active.has(a.id))||price(a)-price(b)||String(a.id).localeCompare(String(b.id)));
   // Keep depth at every recorded position, including a farm catcher. This is
   // a validation GM policy over real owned players, not roster supplementation.
   for(const pos of new Set(available.map(p=>p.isPitcher?'投手':p.pos))) {
    const group=sorted.filter(p=>(p.isPitcher?'投手':p.pos)===pos);
    for(const p of group.slice(0,pos==='投手'?22:3))retained.add(p.id);
   }
   for(const p of sorted)if([...retained].filter(id=>available.some(p=>p.id===id)).length<50)retained.add(p.id);
   report.renewalSelections??=owned.filter(p=>retained.has(p.id)).map(p=>({id:p.id,name:p.name,pos:p.pos,isPitcher:p.isPitcher,carried:future.has(p.id)}));
   for(const p of owned.filter(p=>retained.has(p.id)&&!future.has(p.id))) {
    if(done(`renewal-offer:${p.id}`))continue;
    const demand=calcPlayerDemand(p,{year:w.year,team,teams:w.teams},savedYearEndSalary(w,p.id));
    await publish(`renewal-offer:${p.id}`,reduceRenewalRequest(w,renewalRequest(w,{type:'offer',playerId:p.id,salary:Math.ceil(demand.demandSalary),years:1})));
   }
  }
  const {reduce,command}=nextOffseason(w,stage);await publish(stage,reduce(w,command));
  if(onStage)w=await onStage({server,world:w,stage,publish,out,done,season:oldYear});
  if(process.env.PHASE1D3_STOP_AFTER===stage)return {world:w,report};
 }
 if(!done('spring')) {
 // These are player decisions issued through their normal reducers, not state edits.
 for(const p of postingApplicationViews(toAnnualState(w)).filter(p=>p.teamId===w.myId&&p.status==='pending'))
  await publish(`posting-reject:${p.id}`,reducePostingDecisionRequest(w,postingDecisionRequest(w,p.id,'reject')));
 const contracted=new Set(healthy?contractEmploymentAt(w.contractEconomy.engine.spending.ledger,`${w.year+1}-02-01`).map(e=>e.contract.playerId):[]);
 if(healthy) {
  const selections=report.renewalSelections??[];
  if(w.contractEconomy.decisions.some(d=>d.status==='pending'))throw Error('healthy opening: unresolved contract answers');
  for(const p of selections)if(!contracted.has(p.id))throw Error(`healthy opening: renewal not accepted: ${p.id}`);
 }
 for(const p of [...w.teams.find(t=>t.id===w.myId).players,...w.teams.find(t=>t.id===w.myId).farm].filter(p=>p.contractYearsLeft===1&&!contracted.has(p.id)))
  await publish(`human-expiry:${p.id}`,reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:{id:JSON.stringify(['phase1d3-validation-expiry',w.year,p.id]),type:'enter-market',teamId:w.myId,playerId:p.id,contractId:p.contractId,reason:'expiry'}}));
 for(const type of ['prepare','start','auto','cpu-contracts'])
  if(!done(`draft-${type}`))await publish(`draft-${type}`,reduceAnnualDraftRequest(w,annualDraftRequest(w,{type})));
 for(const e of annualRookieProgress(w).humanPending) {
  let r=reduceRookieRequest(w,rookieRequest(w,{type:'reserve',playerId:e.player.id}));
  if(!r.ok)r=reduceRookieRequest(w,rookieRequest(w,{type:'decline',playerId:e.player.id}));
  await publish(`rookie:${e.player.id}`,r);
 }
 if(!done('handoff'))await publish('handoff',reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'handoff'})));
 if(!done('spring'))await publish('spring',reduceSpringTransitionRequest(w,springTransitionRequest(w)));
 }
 if(onStage)w=await onStage({server,world:w,stage:'spring',publish,out,done,season:oldYear});
 if(!done('season-start'))await publish('season-start',reduceStartAnnualSeasonRequest(w,{...springTransitionRequest(w),goal:'cs'}));
 await writeFile(`${out}/lifecycle-final.json`,JSON.stringify(w));
 return {world:w,report};
}
