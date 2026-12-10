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

export async function validateLifecycle({server,world,commit,out,checkpoint,resume}) {
 const load=path=>server.ssrLoadModule(`/src/engine/${path}.js`);
 const {nextOffseason}=await server.ssrLoadModule('/scripts/annual-played/path.js');
 const {annualDraftRequest,reduceAnnualDraftRequest,annualRookieProgress}=await load('annualDraft');
 const {rookieRequest,reduceRookieRequest}=await load('rookieContracts');
 const {reduceEconomyCommand,toAnnualState}=await load('contractEconomy');
 const {postingApplicationViews}=await load('annualPostingApplications');
 const {postingDecisionRequest,reducePostingDecisionRequest}=await load('humanPosting');
 const {springTransitionRequest,reduceSpringTransitionRequest,reduceStartAnnualSeasonRequest}=await load('annualSpring');
 const {validateEconomySave}=await load('economyPersistence');
 const oldYear=resume?.oldYear??world.year,playoff=resume?.playoff??structuredClone(world.offseasonPlan.playoff),championships=resume?.championships??structuredClone(world.seasonHistory.championships);
 const report=resume?.report??{policy:{retirement:'accept all human retirement candidates',posting:'reject pending human applications',renewal:'explicit expiry of unrenewed human contracts',draft:'explicit automatic human nominations',rookies:'reserve if formally admissible, otherwise explicitly decline'},boundaries:[]};
 let w=world;
 const done=label=>report.boundaries.some(b=>b.label===label);
 const saveCheckpoint=()=>checkpoint?.({oldYear,playoff,championships,report});
 async function publish(label,result) {
  if(!result.ok)throw Error(`${label}:${result.error}`);
  const started=performance.now();w=await commit(result.world,result.careerEntries?{careerEntries:result.careerEntries}:{});
  validateEconomySave(w);
  const savedPlan=w.year===oldYear?w.offseasonPlan:w.seasonHistory.annualOffseasons.find(a=>a.year===oldYear)?.plan;
  if(!isDeepStrictEqual(savedPlan?.playoff,playoff)||!isDeepStrictEqual(w.seasonHistory.championships,championships))throw Error(`${label}:past PS changed`);
  report.boundaries.push({label,year:w.year,revision:w.contractEconomy.revision,saveColdMs:performance.now()-started,players:w.teams.reduce((n,t)=>n+t.players.length+t.farm.length,0),bytes:Buffer.byteLength(JSON.stringify(w))});
  console.log(`lifecycle:${label}: ${w.year} revision ${w.contractEconomy.revision}`);
  await writeFile(`${out}/lifecycle-progress.json`,JSON.stringify(report,null,2));
  await saveCheckpoint();
 }
 await saveCheckpoint();
 for(const stage of ['retired','demands','posted','cpu-contracts-and-market',...Array.from({length:37},(_,i)=>`market-turn-${i+1}`)]) {
  if(done(stage))continue;
  const {reduce,command}=nextOffseason(w,stage);await publish(stage,reduce(w,command));
  if(process.env.PHASE1D3_STOP_AFTER===stage)return {world:w,report};
 }
 if(!done('spring')) {
 // These are player decisions issued through their normal reducers, not state edits.
 for(const p of postingApplicationViews(toAnnualState(w)).filter(p=>p.teamId===w.myId&&p.status==='pending'))
  await publish(`posting-reject:${p.id}`,reducePostingDecisionRequest(w,postingDecisionRequest(w,p.id,'reject')));
 for(const p of [...w.teams.find(t=>t.id===w.myId).players,...w.teams.find(t=>t.id===w.myId).farm].filter(p=>p.contractYearsLeft===1))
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
 if(!done('season-start'))await publish('season-start',reduceStartAnnualSeasonRequest(w,{...springTransitionRequest(w),goal:'cs'}));
 await writeFile(`${out}/lifecycle-final.json`,JSON.stringify(w));
 return {world:w,report};
}
