// Opt-in browser integration acceptance. No state injection, simulated results,
// altered money/ability, or bypass of Hook/Worker/CAS after native creation.
// Run against `npm run dev -- --host 0.0.0.0 --port 5173`.
import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile,readFile,cp} from 'node:fs/promises';
import {resolve} from 'node:path';
import {existsSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'vite';
import {browserRunYears,browserBoundary,assertBrowserCompletion,assertSavedPostseasonStep,contractMenuButton} from './annual-played/checkpoint.js';
import {browserResourceStatus} from './annual-played/browserResources.js';
import {assertRenewalReadback} from './annual-played/renewalReadback.js';
import {readBrowserCompletion} from './annual-played/browserCompletion.js';
import {createOperationGate,createSettlementProbe} from './annual-played/operationGate.js';
import {createValidationContext} from './annual-played/validationContext.js';
import {reserveAttemptEvidence} from './annual-played/attemptEvidence.js';
import {createStopEvidenceRecorder} from './annual-played/stopEvidence.js';
import {acquireControllerAdmission} from './annual-played/controllerAdmission.js';
const out=resolve(process.argv[2]??'/workspace/phase1f/browser');await mkdir(out,{recursive:true});
const base=process.env.PHASE1F_URL??'http://127.0.0.1:5173';
const url=base+'/baseball-manager/e2e/fixtures/phase1d/index.html';
const resume=process.argv.includes('--resume');
const years=browserRunYears(process.argv.find(a=>a.startsWith('--years='))?.split('=')[1]);
let operatingYear=2026,context,page,terminalError,contextClosed=false;
const contextLifecycle=createValidationContext();
const admission=years===5?await acquireControllerAdmission(process.argv.find(a=>a.startsWith('--control-state='))?.slice(16),out):null;
process.chdir(fileURLToPath(new URL('..',import.meta.url)));

const scoped=label=>browserBoundary(operatingYear,label,years);
const observed=label=>report.stages.some(s=>s.label===scoped(label));
const isRestored=label=>report.restores?.some(r=>r.label===scoped(label));
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {fingerprintWorld,assertSameWorld}=await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
await vite.close();
const report=resume?JSON.parse(await readFile(out+'/report.json','utf8')):{seed:20261129,policy:'awaiting explicit GM authorization',stages:[],pageErrors:[]};
if(admission&&resolve(report.activeProfile??out+'/profile')!==admission.state.allowedProfile)throw Error('Admitted initial profile differs from report');
if(resume&&(report.years??1)!==years)throw Error('Resume run length/policy mismatch');
const policy=years>1?'Delegated roster each spring; accept retirement; 100% demand single-year offers, two low-demand legal two-year offers in 2026; no optional FA/posting/trade; cash compensation; delegated draft; fixed rookie terms; batting Lv1 renewal; stadium Lv1. Refusals stop for diagnosis.':'One-time FULL roster plan and current-roster batch, accept retirement, 100% demand one-year renewals except one explicit farm expiry, no optional FA/posting, cash compensation, delegated draft, fixed rookie terms, batting Lv1 renew, stadium Lv1.';
if(resume&&process.argv.includes('--gm-policy-approved')&&report.policy!=='awaiting explicit GM authorization'&&report.policy!==policy)throw Error('Resume GM policy mismatch');
const priorBatchCap=report.batchCap??(years===5?10:25);
const batchCap=Number(process.argv.find(a=>a.startsWith('--batch-cap='))?.slice('--batch-cap='.length)??priorBatchCap);
if(![5,10,15,20,25].includes(batchCap))throw Error('Batch cap must be an existing UI size: 5, 10, 15, 20 or 25');
const batchCapReason=process.argv.find(a=>a.startsWith('--batch-cap-reason='))?.slice('--batch-cap-reason='.length);
if(resume&&batchCap!==priorBatchCap&&!batchCapReason?.trim())throw Error('Changed batch cap requires a recorded exception reason');
report.batchCap=batchCap;
const priorPostseasonSingle=report.postseasonSingle??false;
const postseasonSingle=process.argv.includes('--postseason-single')||priorPostseasonSingle;
const postseasonStepReason=process.argv.find(a=>a.startsWith('--postseason-step-reason='))?.slice('--postseason-step-reason='.length);
if(postseasonSingle&&years!==5)throw Error('Single-step postseason exception is only available for the five-year run');
if(resume&&postseasonSingle&&!priorPostseasonSingle&&!postseasonStepReason?.trim())throw Error('Changed postseason step requires a recorded exception reason');
if(years===5)report.postseasonSingle=postseasonSingle;
report.years=years;if(!process.argv.includes('--inspect-only'))report.complete=false;
if(report.failure){report.failures??=[];report.failures.push(report.failure);delete report.failure;}
const runnerSource=await readFile(new URL(import.meta.url));
const productTree=execFileSync('git',['rev-parse','HEAD:src'],{encoding:'utf8'}).trim();
const priorProductTree=resume&&report.attempts?.length?execFileSync('git',['rev-parse',report.attempts.at(-1).head+':src'],{encoding:'utf8'}).trim():productTree;
const productDiffSha256=createHash('sha256').update(execFileSync('git',['diff','HEAD','--','src'])).digest('hex');
const productChangeReview=process.argv.find(a=>a.startsWith('--reviewed-product-change='))?.slice('--reviewed-product-change='.length);
if(resume&&(priorProductTree!==productTree||report.attempts?.at(-1)?.productDiffSha256!==productDiffSha256)&&!productChangeReview?.trim())throw Error('Product source changed: assess affected checkpoint before resuming');
if(admission){await admission.check();const initialResources=await browserResourceStatus(out);if(initialResources.stop)throw Error('Resources/STOP forbid attempt creation');}
report.attempts??=[];const attempt=await reserveAttemptEvidence(out,{time:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),runnerSha256:createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex'),productTree,productDiffSha256,...(productChangeReview?{productChangeReview}:{}),batchCap,...(years===5?{postseasonSingle,...(postseasonStepReason?{postseasonStepReason}:{})}:{}),...(batchCapReason?{priorBatchCap,batchCapReason}:{}),startStage:report.stages.length},runnerSource);report.attempts.push(attempt);
const attemptId=attempt.id;let captureSequence=0;
async function launch(profile=report.activeProfile??out+'/profile'){
 if(admission)await admission.check({profile});
 report.activeProfile=profile;
 contextLifecycle.beginLaunch();
 context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:1000}});contextClosed=false;contextLifecycle.opened(context);const opened=context;context.on('close',()=>{if(context===opened)contextClosed=true;});page=await context.newPage();for(const other of context.pages())if(other!==page)await other.close();page.setDefaultTimeout(30000);
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 page.on('pageerror',e=>report.pageErrors.push(e.message));
}
const button=name=>page.getByRole('button',{name,exact:true});
const operationGate=createOperationGate({check:async()=>{await resourceGuard();await admission?.check({profile:report.activeProfile});},
 stopRequested:()=>years===5&&(existsSync(admission.state.formalOut+'/HOLD.json')||(admission.state.mode!=='preservation'&&[out,admission.state.formalOut].some(p=>existsSync(p+'/STOP')))),
 record:event=>{if(years===5)appendFileSync(out+'/actions-attempt-'+attemptId+'.jsonl',JSON.stringify(event)+'\n');}});
async function dispatchAction(method,target,args,metadata){
 if(years!==5)return target[method](...args);
 if(admission.state.mode==='preservation')throw Error('Preservation forbids UI/GM operations');
 return operationGate.perform(target.toString(),()=>target[method](...args),metadata);
}
function contextSettlementProbe(){
 const action=operationGate.shutdownAction;
 const probe=createSettlementProbe({action,settledId:operationGate.settledId,
  physicalResources:()=>browserResourceStatus(out),
  sample:()=>page.evaluate(readBrowserCompletion,{operation:action?.operation??'unknown',actionId:action?.id??null})});
 return {observe:windowMs=>contextLifecycle.settlement(()=>probe.observe(windowMs))};
}
async function closeValidationContext(proof){
 if(years!==5)return context.close();
 return contextLifecycle.closeVerified(()=>proof??contextSettlementProbe().observe());
}
async function finishValidationContext(){
 if(!context)return;
 if(years!==5){await writeFile(out+'/report.json',JSON.stringify(report,null,2));await closeValidationContext();return;}
 const action=operationGate.shutdownAction;
 const probe=contextSettlementProbe();
 const settleAndClose=async(windowMs)=>{
  const result=await probe.observe(windowMs);
  if(!result.safe)return result;
  try{await closeValidationContext(result);return result;}
  catch(error){return {safe:false,reason:'context-close-unconfirmed',lastError:String(error)};}
 };
 let settlement=await settleAndClose();
 const controlOut=admission.state.formalOut;
 const receiptWriteErrors=new Map();
 const retain=async(path,value)=>{
  try{await writeFile(path,value,{flag:'wx'});receiptWriteErrors.delete(path);return true;}
  catch(error){const message=String(error);if(receiptWriteErrors.get(path)!==message)console.error('Shutdown receipt write failed:',path,message);receiptWriteErrors.set(path,message);return false;}
 };
 const recordStop=createStopEvidenceRecorder({write:(sequence,value)=>retain(attempt.directory+'/stop-'+sequence+'.json',JSON.stringify(value,null,2))});
 const stopRecord=(final=false)=>recordStop({
  activeProfile:report.activeProfile,action,settlement,contextClosed,
  originalError:terminalError?.stack,exitPending:!settlement.safe,lastRenewalOfferRequest:report.lastRenewalOfferRequest,
  lastStage:report.stages.at(-1)&&Object.fromEntries(['label','saveId','year','day','revision','phase','hashes','counts'].map(k=>[k,report.stages.at(-1)[k]]))},{final});
 // A stop/error record is deliberately small. It does not re-materialize the
 // 100MB+ report or generate an image while resources are in doubt.
 const stopped=operationGate.stopped||report.safeInterruption||existsSync(controlOut+'/STOP');
 const recordingStop=stopped||!settlement.safe;
 if(recordingStop)await stopRecord();
 if(!settlement.safe){
  operationGate.latch();
  const hold=controlOut+'/HOLD.json';
  await retain(attempt.directory+'/hold.json',JSON.stringify({pid:process.pid,profile:report.activeProfile,action,
   reason:settlement.reason,originalError:terminalError?.stack,exitPending:true}));
  const ownsHold=await retain(hold,JSON.stringify({pid:process.pid,attemptId,evidence:attempt.directory+'/hold.json',profile:report.activeProfile,action,
   reason:settlement.reason,originalError:terminalError?.stack,exitPending:true}));
  // Keep the child connection and the parent's exclusive lock alive. The
  // original failure remains a failure; only read-only shutdown may continue.
  while(!settlement.safe){
   await new Promise(r=>setTimeout(r,10000));
   if(contextClosed){terminalError??=Error('Context closed before quiescence was confirmed');settlement={...settlement,safe:false,reason:'context-closed-before-quiescence',priorReason:settlement.reason};break;}
   settlement=await settleAndClose(2000);await stopRecord();
  }
  if(settlement.safe&&ownsHold){
   const {rename}=await import('node:fs/promises');
   try{await rename(hold,controlOut+'/HOLD-resolved-attempt-'+attemptId+'.json');}catch(error){console.error('HOLD receipt retained:',String(error));}
  }
 }
 if(recordingStop)await stopRecord(true);
 if(!stopped&&settlement.safe)await writeFile(out+'/report.json',JSON.stringify(report));
}

async function idle(){await expect.poll(()=>page.evaluate(async()=>{const q=(await import('/baseball-manager/src/engine/saveload.js')).getSaveQueueSnapshot();return !q.isSaving&&!q.hasQueuedSave;}),{timeout:120000}).toBe(true);}
async function memory(){
 const session=await context.browser().newBrowserCDPSession();
 try{const {processInfo}=await session.send('SystemInfo.getProcessInfo').catch(()=>({processInfo:[]}));
 const pids=processInfo.map(p=>p.id);
 return {nodeRssBytes:process.memoryUsage().rss,nodeMaxRssKiB:process.resourceUsage().maxRSS,browserRssKiB:pids.length?execFileSync('ps',['-o','rss=','-p',pids.join(',')],{encoding:'utf8'}).trim().split(/\s+/).reduce((a,n)=>a+Number(n),0):null,browserPids:pids};
 }finally{await session.detach();}
}
// Stop only at a quiescent formal-save boundary. The profile and report remain
// the resume source; no pending candidate is published by this observer.
async function resourceGuard(extraDiskBytes=0){
 if(years!==5)return;
 await admission.check({profile:report.activeProfile});
 report.resourceCheck=await browserResourceStatus(out,extraDiskBytes);
 if(report.resourceCheck.stop){
  report.safeInterruption={...report.resourceCheck,activeProfile:report.activeProfile};
  throw Error('Resource guard: stopped at formal-save boundary; preserve profile and resume same save');
 }
}
// A failed assertion remains failed. This opt-in observation never operates the
// app or retries the assertion; it only records whether the in-flight UI settles.
async function observeBatchTimeout(operation='regularSeason'){
 const started=Date.now(),deadline=started+180000;
 const observation={version:'single-pending-read',operation,failureCaughtAt:report.failure.caughtAt,batch:operation==='renewal-offer'?report.lastRenewalOfferRequest:operation==='posting-denial'?report.lastPostingDenialRequest:operation==='retirements'?report.lastRetirementRequest:operation==='postseason'?report.lastPostseasonRequest:report.lastBatchRequest,startedAt:new Date(started).toISOString(),samples:[],responseDelayEvents:[]};
 report.timeoutObservations??=[];report.timeoutObservations.push(observation);
 const artifact=out+'/timeout-observation-attempt-'+attemptId+'.json';observation.artifact=artifact;
 const bounded=async operation=>{let timer;try{return await Promise.race([operation,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Observation read budget exceeded')),Math.max(1,Math.min(2000,deadline-Date.now())));})]);}finally{clearTimeout(timer);}};
 let pending=null,ended=false;
 try{
  while(Date.now()<deadline){
   const resources=await bounded(browserResourceStatus(out));
   if(resources.stop){observation.endReason='resource-or-STOP';break;}
   if(Date.now()>=deadline)break;
   if(!pending){
    const entry={requestedAt:new Date().toISOString(),requestedMs:Date.now(),settled:false};pending=entry;
    const request=page.evaluate(readBrowserCompletion,{operation,actionId:operationGate.last?.id??null});
    request.then(value=>{if(!ended&&Date.now()<=deadline){entry.value=value;entry.receivedAt=new Date().toISOString();entry.readLatencyMs=Date.now()-entry.requestedMs;entry.settled=true;}},error=>{if(!ended&&Date.now()<=deadline){entry.error=String(error);entry.settled=true;}});
    try{await bounded(request);}catch(error){if(String(error).includes('Observation read budget exceeded'))observation.responseDelayEvents.push({requestedAt:entry.requestedAt,at:new Date().toISOString(),thresholdMs:2000});else throw error;}
   }
   if(Date.now()>=deadline)break;
   if(pending.settled){
    if(pending.error)throw Error(pending.error);
    const state=pending.value;observation.samples.push({requestedAt:pending.requestedAt,receivedAt:pending.receivedAt,readLatencyMs:pending.readLatencyMs,elapsedMs:Date.now()-started,...state});pending=null;
    if(state.resultVisible&&!state.queue.isSaving&&!state.queue.hasQueuedSave){observation.endReason='result-visible-and-queue-idle';break;}
   }
   await writeFile(artifact,JSON.stringify(observation,null,2));
   await new Promise(resolve=>setTimeout(resolve,Math.max(0,Math.min(10000,deadline-Date.now()))));
  }
  observation.endReason??='observation-window-ended';
 }catch(error){observation.endReason='observer-error';observation.observerError=String(error);}
 ended=true;observation.pendingReadAtEnd=Boolean(pending&&!pending.settled);observation.endedAt=new Date().toISOString();observation.wallMs=Date.now()-started;
 await writeFile(artifact,JSON.stringify(observation,null,2));
}
async function snapshot(label,postingDenialBefore=null){
 const expectedRenewalOffer=years===5?(label.startsWith('renewal-offer-')?report.lastRenewalOfferRequest:process.argv.includes('--inspect-only')?report.verificationRenewalOffer:null):null;
 await idle();await resourceGuard();const data=await page.evaluate(async({label,fiveYear,verificationFromDay,verificationPostingDenial,verificationRenewalOffer})=>{
  const started=performance.now();const{loadGame,getLastLoadResult}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame();if(!w)throw Error('no valid save');
  const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v))))].map(n=>n.toString(16).padStart(2,'0')).join('');
  async function postingDenialProofForWorld(world,baseline,hash,applicationViews){
   const e=world.contractEconomy,txs=e.engine.transactions,apps=e.engine.postingApplications??[];
   const fail=()=>{throw Error('Posting denial readback differs from the requested single rejection');};
   if(!Number.isSafeInteger(baseline.revision)||baseline.revision<0||!Number.isSafeInteger(baseline.transactions)||baseline.transactions<0||!Number.isSafeInteger(baseline.applications)||baseline.applications<0||e.revision!==baseline.revision+1||txs.length!==baseline.transactions+1||apps.length!==baseline.applications+1)fail();
   const tx=txs.at(-1),decision=apps.at(-1),command=JSON.parse(tx.signature),identity=JSON.parse(tx.id),request=identity[1];
   const owner=apps.slice(0,baseline.applications).find(r=>r.kind==='request'&&r.id===command.requestId),application=applicationViews(e.engine).find(r=>r.id===command.requestId);
   if(identity.length!==2||identity[0]!=='human-posting-decision'||command.id!==tx.id||command.type!=='decide-posting'||command.decision!=='reject'||decision.id!==tx.id||decision.kind!=='decision'||decision.requestId!==command.requestId||decision.decision!=='reject'||JSON.stringify(tx.postingApplication)!==JSON.stringify(decision)||!owner||owner.teamId!==world.myId||owner.season!==world.year||!application||application.status!=='rejected'||application.teamId!==world.myId||application.season!==world.year||!request||request.saveId!==world.saveId||request.epoch!==e.epoch||request.baseRevision!==baseline.revision||request.season!==world.year||request.teamId!==world.myId||request.requestId!==command.requestId||request.decision!=='reject')fail();
   const predecessor={...e,revision:baseline.revision,engine:{...e.engine,transactions:txs.slice(0,baseline.transactions),postingApplications:apps.slice(0,baseline.applications)}};
   return {predecessorEconomyHash:await hash(predecessor),transactionId:tx.id,command,sourceRequest:request,decisionRecord:decision,originalRequest:{id:owner.id,teamId:owner.teamId,playerId:owner.playerId,season:owner.season},application:{id:application.id,playerId:application.playerId,teamId:application.teamId,season:application.season,status:application.status},transactions:txs.length,applications:apps.length};
  }
  const {renewalOfferProofForWorld,renewalInvariantValue}=await import('/baseball-manager/scripts/annual-played/renewalReadback.js');
  let postingDenialProof;
  if(fiveYear&&verificationPostingDenial){const{postingApplicationViews}=await import('/baseball-manager/src/engine/annualPostingApplications.js');postingDenialProof=await postingDenialProofForWorld(w,verificationPostingDenial,hash,postingApplicationViews);}
  const renewalOfferProof=fiveYear&&verificationRenewalOffer?renewalOfferProofForWorld(w,verificationRenewalOffer):undefined;
  const{readBattedBallReceipt}=await import('/baseball-manager/src/engine/battedBallReceipts.js');const archive=await readBattedBallReceipt(w.battedBallReceipt);
  let league;
  if(fiveYear&&['native-new-game','regular-complete','spring','completed'].includes(label)){
   const{rosterSummary}=await import('/baseball-manager/scripts/annual-played/report.js');
   const{toAnnualState}=await import('/baseball-manager/src/engine/contractEconomy.js');
   const{quoteAnnualSpendingPlan}=await import('/baseball-manager/src/engine/annualSpending.js');
   const budgets=quoteAnnualSpendingPlan(toAnnualState(w).spending);
   league=w.teams.map(t=>({id:t.id,name:t.name,roster:rosterSummary(t),finance:t.clubFinance,budgets:budgets.filter(r=>r.teamId===t.id)}));
  }
  const clubResultRange=fiveYear&&Number.isInteger(verificationFromDay)&&verificationFromDay>=1&&verificationFromDay<=143?w.teams.map(t=>({teamId:t.id,results:Object.entries(w.allTeamResultsMap[t.id]??{}).filter(([d])=>Number(d)>=verificationFromDay&&Number(d)<w.gameDay).map(([d,r])=>({day:Number(d),outcome:r.outcome??null}))})):undefined;
  const psReceipts=fiveYear?w.contractEconomy.cycle.transitionReceipts.filter(r=>r.kind==='annual-postseason'&&r.season===w.year):null;
  const renewalInvariantHash=verificationRenewalOffer?await hash(renewalInvariantValue(w,verificationRenewalOffer,true)):undefined;
  const postseason=psReceipts?{played:psReceipts.reduce((n,r)=>n+r.completed,0),lastReceipt:psReceipts.at(-1)??null,championId:w.offseasonPlan?.playoff?.champion?.id??null,pastHistoryHash:await hash({...w.seasonHistory,championships:w.seasonHistory.championships.filter(c=>c.year!==w.year)})}:undefined;
  return {league,clubResultRange,postseason,postingDenialProof,renewalOfferProof,renewalInvariantHash,...(fiveYear?{saveId:w.saveId,myId:w.myId}:{}),load:getLastLoadResult(),year:w.year,day:w.gameDay,revision:w.contractEconomy.revision,phase:w.contractEconomy.clock.phase,stage:w.contractEconomy.cycle.stage,turn:w.contractEconomy.clock.offseasonTurn,
   loadAndObserveMs:performance.now()-started,logicalBytes:new TextEncoder().encode(JSON.stringify(w)).length,
   hashes:await Promise.all([w.teams,w.contractEconomy,w.seasonHistory,w.scheduleArchive,w.farmCompetition,w.gameResultsMap,w.allTeamResultsMap,w.allTeamBoxScoresMap,w.news,w.faPool,w.faYears,w.battedBallReceipt,w.lastPressDay].map(hash)),
   teams:w.teams.map(t=>({id:t.id,active:t.players.length,farm:t.farm.length,wins:t.wins,losses:t.losses,draws:t.draws??0,noContests:t.noContests??0,budget:t.budget,stadium:t.stadiumLevel??0,coaches:t.coaches})),
   archive:{status:archive.status,recordCount:archive.recordCount},staff:w.contractEconomy.staffContracts,
   results:Object.entries(w.gameResultsMap??{}).map(([day,r])=>({day,log:r.log?.length,outcome:r.outcome})),
   plan:w.offseasonPlan?.stage,allStar:!!w.allStarDone,decisions:w.contractEconomy.decisions.map(d=>({kind:d.kind,status:d.status})),
   counts:{contracts:w.contractEconomy.engine.spending.ledger.records.length,reservations:w.contractEconomy.engine.spending.reservations.length,resolutions:w.contractEconomy.engine.spending.resolvedReservations.length,transactions:w.contractEconomy.engine.transactions.length,...(fiveYear?{postingApplications:w.contractEconomy.engine.postingApplications?.length??0}:{}),transitionReceipts:w.contractEconomy.cycle.transitionReceipts.length,authorizations:w.contractEconomy.engine.spending.authorizations.length,oneOffCosts:w.contractEconomy.engine.spending.oneOffCosts.length,teamHistory:w.teams.reduce((n,t)=>n+(t.history?.length??0),0)},
   retirements:w.contractEconomy.engine.transactions.filter(t=>t.yearEndRetirements).length,growth:w.contractEconomy.engine.transactions.filter(t=>t.yearEndGrowth).length};
 },{label,fiveYear:years===5,verificationFromDay:process.argv.includes('--inspect-only')?report.verificationFromDay:null,verificationPostingDenial:postingDenialBefore?{revision:postingDenialBefore.revision,transactions:postingDenialBefore.counts.transactions,applications:postingDenialBefore.counts.postingApplications}:process.argv.includes('--inspect-only')?report.verificationPostingDenial:null,verificationRenewalOffer:expectedRenewalOffer});
 if(postingDenialBefore&&(data.year!==postingDenialBefore.year||data.day!==postingDenialBefore.day||data.phase!==postingDenialBefore.phase||data.myId!==postingDenialBefore.myId||data.revision!==postingDenialBefore.revision+1||data.postingDenialProof?.predecessorEconomyHash!==postingDenialBefore.hashes[1]||data.hashes.some((h,i)=>i!==1&&h!==postingDenialBefore.hashes[i])))throw Error('Posting denial changed data beyond one validated rejection');
 if(expectedRenewalOffer)assertRenewalReadback(expectedRenewalOffer,data);
 if(years===5){if(data.load?.source!=='primary'||data.load?.status!=='primary'||data.archive.status==='incomplete'||(report.saveId&&data.saveId!==report.saveId))throw Error('Snapshot requires the same healthy primary');operationGate.markSettled();}
 const resources=await memory();
 report.stages.push({label:scoped(label),operatingYear,resources,observedAt:new Date().toISOString(),...data});await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));await writeFile(out+'/progress.json',JSON.stringify({year:data.year,operatingYear,label,day:data.day,revision:data.revision,phase:data.phase,resources,bytes:data.logicalBytes,issues:report.failures?.length??0}));console.log(scoped(label),JSON.stringify({year:data.year,day:data.day,revision:data.revision,phase:data.phase,turn:data.turn,bytes:data.logicalBytes}));await resourceGuard();return data;
}
async function capture(label){const dir=attempt.directory;await mkdir(dir,{recursive:true});await page.screenshot({path:dir+'/'+scoped(label)+'-'+(++captureSequence)+'.png',fullPage:true});}
async function current(){return page.evaluate(async()=>{const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();return {saveId:w.saveId,started:w.contractEconomy.cycle.transitionReceipts.some(r=>r.kind==='annual-season-start'&&r.season===w.year),coach:w.contractEconomy.staffContracts.some(c=>c.teamId===w.myId&&c.kind==='specialist-coach'&&c.role==='batting'&&c.season===w.year&&!c.endedBy),stadium:w.teams.find(t=>t.id===w.myId).stadiumLevel??0,year:w.year,day:w.gameDay,phase:w.contractEconomy.clock.phase,stage:w.contractEconomy.cycle.stage,turn:w.contractEconomy.clock.offseasonTurn,lastPressDay:w.lastPressDay??0,pressEvent:!!w.pressEvent,plan:w.offseasonPlan?.stage,playoffDone:!!w.offseasonPlan?.playoff?.champion,revision:w.contractEconomy.revision,postseasonPlayed:w.contractEconomy.cycle.transitionReceipts.filter(r=>r.kind==='annual-postseason'&&r.season===w.year).reduce((n,r)=>n+r.completed,0)};});}
async function press(){
 const state=await current(),dialog=page.getByRole('dialog',{name:'記者会見',exact:true});
 if(state.pressEvent||(state.phase==='season'&&state.day>1&&state.day<=143&&state.day-state.lastPressDay>=15))await expect(dialog).toBeVisible({timeout:120000});
 if(!await dialog.isVisible())return;
 const choose=async()=>{const preferred=dialog.getByRole('button',{name:/冷静分析|バランス/});await dispatchAction("click",(await preferred.count()?preferred:dialog.getByRole('button').first()),[],{"scope":"press","operation":"unknown","uiOnly":false});};
 await choose();const confirm=dialog.getByRole('button',{name:'回答する',exact:true});await expect(confirm).toBeEnabled({timeout:120000});
 if(!report.pressFault){
  const before=await snapshot('press-fault-before'),root=await page.evaluate(()=>localStorage.getItem('baseball_manager_v1'));
  await page.evaluate(()=>{window.__pressWrite=Storage.prototype.setItem;window.__pressWriteThrows=0;Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1'){window.__pressWriteThrows++;throw new DOMException('test quota','QuotaExceededError');}return window.__pressWrite.call(this,k,v);};});
  await dispatchAction("click",(confirm),[],{"scope":"press","operation":"unknown","uiOnly":false});await expect(dialog.getByRole('alert')).toContainText('保存できませんでした',{timeout:120000});await expect(confirm).toBeEnabled({timeout:120000});
  await page.evaluate(()=>{Storage.prototype.setItem=window.__pressWrite;});const primaryWriteThrows=await page.evaluate(()=>window.__pressWriteThrows);expect(primaryWriteThrows).toBeGreaterThan(0);const after=await snapshot('press-fault-retained');expect(after.hashes).toEqual(before.hashes);expect(await page.evaluate(()=>localStorage.getItem('baseball_manager_v1'))).toBe(root);
  for(const width of [360,390,1440]){await page.setViewportSize({width,height:844});await capture('press-failed-'+width);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
  report.pressFault={primaryWriteThrows,year:before.year,day:before.day,revision:before.revision,rootRetained:true,hashesRetained:true};await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
  if(process.argv.includes('--stop-after-press-fault')){await closeValidationContext();console.log('Paused after verified press write failure; saved world retained.');process.exit(0);}
  await choose();
 }
 await dispatchAction("click",(confirm),[],{"scope":"press","operation":"unknown","uiOnly":false});await expect.poll(()=>page.evaluate(()=>{const d=document.querySelector('[role=dialog][aria-label=記者会見]');return !d?'done':d.querySelector('[role=alert]')?'failed':'waiting';}),{timeout:120000}).not.toBe('waiting');
 if(await dialog.isVisible())throw Error('Press save refused: '+JSON.stringify(await page.evaluate(()=>window.__phase1dSaveState)));
 if(await button('保存').isVisible()){await dispatchAction("click",(button('保存')),[],{"scope":"press","operation":"unknown","uiOnly":false});await idle();}
}

async function interviews(){
 const pending=page.getByRole('button',{name:/^インタビュー回答待ち/});
 if(!await pending.isVisible())return;
 await dispatchAction("click",(pending),[],{"scope":"interviews","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('回答待ち')),[],{"scope":"interviews","operation":"unknown","uiOnly":false});
 while(await page.locator('.reading-list .reading-row').count()){
  await dispatchAction("click",(page.locator('.reading-list .reading-row').first()),[],{"scope":"interviews","operation":"unknown","uiOnly":false});await dispatchAction("click",(page.locator('.reading-choices button').first()),[],{"scope":"interviews","operation":"unknown","uiOnly":false});
  await expect(page.locator('.reading-choices')).toBeHidden({timeout:120000});
 }
 await dispatchAction("click",(page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:'ホーム',exact:true})),[],{"scope":"interviews","operation":"unknown","uiOnly":false});
 await dispatchAction("click",(button('保存')),[],{"scope":"interviews","operation":"unknown","uiOnly":false});await idle();
}
async function waitForHub(){
 // This new manual observer covers validated cold loading of the measured
 // 44.8 MB world; report an actual hydration error immediately. CI is unchanged.
 let outcome;await expect.poll(async()=>{if(await page.locator('.topbar').isVisible())return outcome='ready';if(await page.locator('body > #root > p[role=alert]').isVisible())return outcome='failed';return outcome='loading';},{timeout:120000}).not.toBe('loading');
 if(outcome!=='ready')throw Error('Cold hydration failed: '+await page.locator('body').innerText());
}
async function hub(){if(await button('ホームに戻る').isVisible())await dispatchAction("click",(button('ホームに戻る')),[],{"scope":"hub","operation":"unknown","uiOnly":false});if(await button('ホームへ戻る').isVisible())await dispatchAction("click",(button('ホームへ戻る')),[],{"scope":"hub","operation":"unknown","uiOnly":false});await waitForHub();await press();await interviews();}
async function cold(label){const before=await snapshot(label+'-before');await closeValidationContext();await launch();await page.goto(url);await waitForHub();const after=await snapshot(label+'-cold');expect(after.hashes).toEqual(before.hashes);await hub();return after;}
async function storageProof(){return page.evaluate(async()=>{
 const {BASEBALL_MANAGER_DB_NAME,BASEBALL_MANAGER_DB_VERSION,BASEBALL_MANAGER_DB_STORES}=await import('/baseball-manager/src/engine/baseballManagerDb.js');
 const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v,(_,x)=>x instanceof ArrayBuffer?{buffer:[...new Uint8Array(x)]}:ArrayBuffer.isView(x)?{view:x.constructor.name,bytes:[...new Uint8Array(x.buffer,x.byteOffset,x.byteLength)]}:x))))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const req=indexedDB.open(BASEBALL_MANAGER_DB_NAME);const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
 if(db.version!==BASEBALL_MANAGER_DB_VERSION||JSON.stringify([...db.objectStoreNames].sort())!==JSON.stringify(Object.values(BASEBALL_MANAGER_DB_STORES).sort())){db.close();throw Error('Boundary DB version/store set mismatch');}
 const stores={};for(const name of db.objectStoreNames){const tx=db.transaction(name,'readonly'),st=tx.objectStore(name),k=st.getAllKeys(),v=st.getAll();await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=()=>j(tx.error);});stores[name]={count:k.result.length,hash:await hash([k.result,v.result]),logicalBytes:new TextEncoder().encode(JSON.stringify(v.result)).length};}
 db.close();return {version:db.version,stores,localStorage:await hash(Object.entries(localStorage).sort()),localStorageUtf16Bytes:Object.entries(localStorage).reduce((n,[k,v])=>n+2*(k.length+v.length),0)};
});}
async function domainProof(){
 // Loaded saves are JSON data. A string avoids Playwright's per-value object
 // envelope duplicating the entire world in both renderer and observer heaps.
 const data=JSON.parse(await page.evaluate(async()=>{const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();if(!w)throw Error('no valid boundary save');const careers=await(await import('/baseball-manager/src/engine/saveGenerations.js')).readCareerGeneration(w);return JSON.stringify({w,careers});}));
 return {fingerprint:fingerprintWorld(data.w),careersHash:createHash('sha256').update(JSON.stringify(data.careers)).digest('hex'),saveId:data.w.saveId};
}
async function restoreCheckpoint(label){
 if(isRestored(label))return;
 const priorProfile=report.activeProfile;
 await idle();await resourceGuard();
 const started=Date.now(),domainBefore=await domainProof();
 report.saveId??=domainBefore.saveId;expect(domainBefore.saveId).toBe(report.saveId);
 const before=await snapshot(label+'-source');await closeValidationContext();
 // Inspect the quiescent source profile without mounting the app or lease writers.
 await launch();await page.route('**/phase1f-empty',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Storage transport verification</title>'}));await page.goto(base+'/phase1f-empty');const proof=await storageProof();await closeValidationContext({safe:true,reason:'empty-page-storage-proof',proof});
 if(years===5){const profileBytes=Number(execFileSync('du',['-sb',report.activeProfile],{encoding:'utf8'}).split(/\s/)[0]);await resourceGuard(2*profileBytes);}
 const backup=out+'/checkpoint-'+scoped(label)+'-attempt-'+attemptId;await cp(report.activeProfile,backup,{recursive:true});
 const target=out+'/restored-'+scoped(label)+'-attempt-'+attemptId;await cp(backup,target,{recursive:true});await launch(target);
 // Title does not hydrate/publish the annual world. Compare all five stores and
 // localStorage generations first, then resume via the validated internal UI.
 await page.route('**/phase1f-empty',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Storage transport verification</title>'}));
 await page.goto(base+'/phase1f-empty');const restored=await storageProof();expect(restored).toEqual(proof);
 const hydrationStarted=Date.now();await page.goto(url);await waitForHub();const coldHydrationWallMs=Date.now()-hydrationStarted;const after=await snapshot(label+'-restored');expect(after.hashes).toEqual(before.hashes);const domainAfter=await domainProof();assertSameWorld(domainBefore.fingerprint,domainAfter.fingerprint,scoped(label));expect(domainAfter.careersHash).toBe(domainBefore.careersHash);expect(domainAfter.saveId).toBe(report.saveId);await hub();
 report.restores??=[];report.restores.push({label:scoped(label),operatingYear,backup,target,proof,domain:domainBefore,coldHydrationWallMs,wallMs:Date.now()-started});await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 if(years===5&&process.argv.includes('--archive-closed-profiles')){
  await idle();await resourceGuard();
  const helper=fileURLToPath(new URL('../docs/validation/phase2e-five-year-played/archive_evidence.py',import.meta.url));
  const last=report.stages.at(-1),protection=out+'/archive-protected-'+scoped(label)+'-attempt-'+attemptId+'.json';
  await writeFile(protection,JSON.stringify({protectedReport:out+'/report.json',activeProfile:report.activeProfile,restores:report.restores.map(({backup})=>({backup})),stages:[{year:last.year,day:last.day,revision:last.revision}],lastBoundary:scoped(label)}),{flag:'wx'});
  report.restores.at(-1).priorProfileArchive=JSON.parse(execFileSync('python3',[helper,priorProfile,'--root',resolve(out,'..'),'--report',protection],{encoding:'utf8'}));
  await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 }
 await resourceGuard();
}
async function roster(){await dispatchAction("click",(page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^編成/})),[],{"scope":"roster","operation":"unknown","uiOnly":true});}
async function home(){await dispatchAction("click",(page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:'ホーム',exact:true})),[],{"scope":"home","operation":"unknown","uiOnly":true});await press();await interviews();}
async function configureRoster(){await roster();const settings=page.locator('.roster-full-settings');await dispatchAction("click",(settings.locator('summary')),[],{"scope":"configureRoster","operation":"unknown","uiOnly":false});await dispatchAction("click",(settings.getByRole('button',{name:'🔄 一括自動編成を確認',exact:true})),[],{"scope":"configureRoster","operation":"unknown","uiOnly":false});await dispatchAction("click",(settings.getByRole('button',{name:/プランを一括反映/})),[],{"scope":"configureRoster","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('保存')),[],{"scope":"configureRoster","operation":"unknown","uiOnly":false});await idle();await home();}
async function coach(renew=false){await roster();const panel=page.getByRole('region',{name:'正式コーチ契約',exact:true});if(renew)await dispatchAction("click",(panel.getByRole('button',{name:/更新内容を確認/})),[],{"scope":"coach","operation":"unknown","uiOnly":false});else{await dispatchAction("click",(panel.locator('summary').filter({hasText:'コーチを雇う'})),[],{"scope":"coach","operation":"unknown","uiOnly":false});await dispatchAction("click",(panel.locator('.card2').filter({hasText:'打撃コーチ Lv1'}).getByRole('button',{name:'採用内容を確認',exact:true})),[],{"scope":"coach","operation":"unknown","uiOnly":false});}
 await dispatchAction("click",(panel.getByRole('button',{name:'この内容でコーチ契約を確定',exact:true})),[],{"scope":"coach","operation":"unknown","uiOnly":false});await expect(panel).toContainText('コーチ契約を保存しました',{timeout:120000});await idle();await home();}
async function playBatch(count){const details=page.locator('details.calm-batch');await dispatchAction("click",(details.locator('summary')),[],{"scope":"playBatch","operation":"unknown","uiOnly":false});await dispatchAction("selectOption",(details.getByLabel('まとめて進める試合数')),[String(count)],{"scope":"playBatch","operation":"unknown","uiOnly":false});await dispatchAction("uncheck",(details.getByRole('checkbox',{name:'フル自動編成',exact:true}).first()),[],{"scope":"playBatch","operation":"unknown","uiOnly":false});await dispatchAction("click",(details.getByRole('button',{name:'まとめてシム',exact:true})),[],{"scope":"playBatch","operation":"regularSeason","uiOnly":false});await expect(button('ホームへ戻る')).toBeVisible({timeout:120000});await hub();}
async function playSingle(label){
 await home();await dispatchAction("click",(page.locator('.desktop-dashboard').getByRole('button',{name:'試合へ進む',exact:true})),[],{"scope":"playSingle","operation":"unknown","uiOnly":false});
 await dispatchAction("click",(page.getByRole('button',{name:/オートシムモード/})),[],{"scope":"playSingle","operation":"regularSeason","uiOnly":false});await expect(button('ホームに戻る')).toBeVisible({timeout:120000});
 await capture(label);await hub();const after=await snapshot(label);expect(after.results.at(-1).log).toBeGreaterThan(0);return after;
}
async function regularSeason(){
 let w=await current();
 if(w.year!==operatingYear)return;
 if(w.day>=144){
  const native=report.stages.at(-1);
  // Repeated PS resumes otherwise duplicate the full league/finance census.
  // Reuse only this attempt's newly loaded formal snapshot, never an old census.
  const reuse=years===5&&resume&&observed('regular-complete')&&native?.label===scoped('resume-cold')&&native.year===w.year&&native.day===w.day&&native.day===144&&native.revision===w.revision&&native.phase===w.phase;
  const end=reuse?native:await snapshot('regular-complete');
  expect(end.teams.every(t=>t.wins+t.losses+t.draws+t.noContests===143)).toBe(true);
  if(reuse){expect(end.teams.map(t=>t.id).sort((a,b)=>a-b)).toEqual(Array.from({length:12},(_,i)=>i));report.observationReuses??=[];report.observationReuses.push({label:scoped('regular-complete'),sourceLabel:native.label,sourceObservedAt:native.observedAt,year:native.year,day:native.day,revision:native.revision,phase:native.phase,all12Teams143Asserted:true});}
  return;
 }
 if(w.day===1)await playSingle('first-regular-game');
 while((w=await current()).day<144){
  await home();const details=page.locator('details.calm-batch');if(!await details.evaluate(el=>el.open))await dispatchAction("click",(details.locator('summary')),[],{"scope":"regularSeason","operation":"unknown","uiOnly":false});
  const select=details.getByLabel('まとめて進める試合数');const choices=await select.locator('option').evaluateAll(xs=>xs.map(x=>Number(x.value)).filter(Number.isFinite));
  const count=Math.max(...choices.filter(n=>n<=batchCap));expect(count).toBeGreaterThan(0);
  await dispatchAction("selectOption",(select),[String(count)],{"scope":"regularSeason","operation":"unknown","uiOnly":false});await dispatchAction("uncheck",(details.getByRole('checkbox',{name:'フル自動編成',exact:true}).first()),[],{"scope":"regularSeason","operation":"unknown","uiOnly":false});
  const started=Date.now();if(years===5)report.lastBatchRequest={year:w.year,day:w.day,count,startedAt:new Date(started).toISOString()};console.log('regular request',w.year,w.day,count);await dispatchAction("click",(details.getByRole('button',{name:'まとめてシム',exact:true})),[],{"scope":"regularSeason","operation":"regularSeason","uiOnly":false});
  await expect(button('ホームへ戻る')).toBeVisible({timeout:120000});
  if(await button('オールスター結果を見る').isVisible()){await dispatchAction("click",(button('オールスター結果を見る')),[],{"scope":"regularSeason","operation":"unknown","uiOnly":false});await capture('all-star');await page.reload();await hub();}
  else await hub();
  const after=await snapshot('regular-'+(await current()).day);expect(after.day).toBeGreaterThan(w.day);report.gameBatches??=[];report.gameBatches.push({year:w.year,from:w.day,to:after.day,wallMs:Date.now()-started});await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 }
 const end=await snapshot('regular-complete');expect(end.teams.every(t=>t.wins+t.losses+t.draws+t.noContests===143)).toBe(true);
 await capture('regular-complete');
}
async function postseason(){
 let w=await current();if(w.year!==operatingYear||w.phase==='offseason')return;
 if(!w.playoffDone){
  await dispatchAction("click",(button('ポストシーズンに戻る')),[],{"scope":"postseason","operation":"unknown","uiOnly":false});
  if(years===5&&resume&&w.postseasonPlayed>0)await snapshot('postseason-resumed');
  else {
   if(years===5)report.lastPostseasonRequest={year:w.year,count:1,fromPlayed:w.postseasonPlayed,revision:w.revision,startedAt:new Date().toISOString()};
   await dispatchAction("click",(button('次の1試合を進める').first()),[],{"scope":"postseason","operation":"postseason","uiOnly":false});await expect(page.getByRole('status').filter({hasText:'正式保存済み'})).toBeVisible({timeout:120000});await snapshot('postseason-first');
  }
  await closeValidationContext();await launch();await page.goto(url);await hub();await dispatchAction("click",(button('ポストシーズンに戻る')),[],{"scope":"postseason","operation":"unknown","uiOnly":false});
  if(postseasonSingle){
   let saved=await current();
   while(!saved.playoffDone){
    report.lastPostseasonRequest={year:saved.year,count:1,fromPlayed:saved.postseasonPlayed,revision:saved.revision,startedAt:new Date().toISOString()};
    await dispatchAction("click",(button('次の1試合を進める').first()),[],{"scope":"postseason","operation":"postseason","uiOnly":false});
    await expect(page.getByRole('status').filter({hasText:'正式保存済み'})).toBeVisible({timeout:120000});
    await expect(page.getByRole('status').filter({hasText:'正式保存を確認しています'})).toBeHidden({timeout:120000});
    const after=await snapshot('postseason-step');assertSavedPostseasonStep(saved,after);saved=await current();
   }
  }else{
   if(years===5){const saved=await current();report.lastPostseasonRequest={year:saved.year,count:40,fromPlayed:saved.postseasonPlayed,revision:saved.revision,startedAt:new Date().toISOString()};}
   await dispatchAction("click",(button('残り全試合をまとめてシム')),[],{"scope":"postseason","operation":"postseason","uiOnly":false});await expect(button('引退・シーズン終了後の手続きへ')).toBeEnabled({timeout:120000});
  }
 }
 if(!observed('postseason-complete')){await capture('postseason-complete');await snapshot('postseason-complete');}
 if(!isRestored('year-end'))await restoreCheckpoint('year-end');
 if(await button('シーズン終了後の手続きに戻る').isVisible())await dispatchAction("click",(button('シーズン終了後の手続きに戻る')),[],{"scope":"postseason","operation":"unknown","uiOnly":true});
 else {await dispatchAction("click",(button('ポストシーズンに戻る')),[],{"scope":"postseason","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('引退・シーズン終了後の手続きへ')),[],{"scope":"postseason","operation":"unknown","uiOnly":false});}
 await dispatchAction("click",(button('閉幕と翌年度予算を保存してオフを開始')),[],{"scope":"postseason","operation":"unknown","uiOnly":false});
 await expect(button('期末の引退判断を確認する')).toBeVisible({timeout:120000});await snapshot('offseason-open');
}
async function contracts(){await dispatchAction("click",(page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^経営/})),[],{"scope":"contracts","operation":"unknown","uiOnly":true});await dispatchAction("click",(contractMenuButton(page)),[],{"scope":"contracts","operation":"unknown","uiOnly":true});await expect(page.getByRole('heading',{name:'契約更改',exact:true})).toBeVisible();}
async function selectExpiry(){
 await contracts();
 if(!report.expirySelection){
  report.expirySelection=await page.evaluate(async()=>{
   const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();
   const{contractEmploymentAt}=await import('/baseball-manager/src/engine/contractLedger.js');
   const ledger=w.contractEconomy.engine.spending.ledger,current=contractEmploymentAt(ledger,`${w.year}-11-30`),future=new Set(contractEmploymentAt(ledger,`${w.year+1}-02-01`).map(e=>e.contract.playerId));
   const candidates=w.teams.find(t=>t.id===w.myId).farm.filter(p=>!p.isPitcher&&Number.isFinite(p.potential)&&!future.has(p.id)&&!w.contractEconomy.decisions.some(d=>d.playerId===p.id&&d.status==='pending')&&current.some(e=>e.teamId===w.myId&&e.contract.playerId===p.id&&e.contract.endSeason===w.year));
   candidates.sort((a,b)=>a.potential-b.potential||a.salary-b.salary||String(a.id).localeCompare(String(b.id)));
   const p=candidates[0];if(!p)throw Error('No eligible unoffered farm batter for the explicit non-renewal decision');
   return {id:p.id,name:p.name,contractId:p.contractId,potential:p.potential,salary:p.salary,pos:p.pos};
  });await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 }
 const p=report.expirySelection;console.log('explicit non-renewal selection',JSON.stringify(p));
 await dispatchAction("click",(button(p.name+'の契約を確認')),[],{"scope":"selectExpiry","operation":"unknown","uiOnly":true});return p;
}
async function expiryPreview(label,missing=false){
 await selectExpiry();
 for(const width of [360,390,1440]){
  await page.setViewportSize({width,height:width===360?800:width===1440?900:844});
  if(missing)expect(await button('契約満了を確認する').count()).toBe(0);else await expect(button('契約満了を確認する')).toBeEnabled();
  await capture(label+'-'+width);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 }
}
async function explicitExpiry(){
 if(report.expiry)return;
 const p=await selectExpiry();await expiryPreview('expiry-after');
 const before=await snapshot('expiry-before'),roots=await page.evaluate(()=>['baseball_manager_v1','baseball_manager_v1_bk1','baseball_manager_v1_bk2'].map(k=>localStorage.getItem(k)));
 await dispatchAction("click",(button('契約満了を確認する')),[],{"scope":"explicitExpiry","operation":"unknown","uiOnly":false});const dialog=page.getByRole('region',{name:'契約満了の最終確認',exact:true}),confirm=dialog.getByRole('button',{name:'契約満了を確定・保存する',exact:true});
 await page.evaluate(()=>{window.__expiryWrite=Storage.prototype.setItem;window.__expiryWriteThrows=0;Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1'){window.__expiryWriteThrows++;throw new DOMException('test quota','QuotaExceededError');}return window.__expiryWrite.call(this,k,v);};});
 await dispatchAction("dblclick",(confirm),[],{"scope":"explicitExpiry","operation":"unknown","uiOnly":false});await expect(dialog.getByRole('alert')).toContainText('保存できませんでした',{timeout:120000});await expect(confirm).toBeEnabled({timeout:120000});
 await page.evaluate(()=>{Storage.prototype.setItem=window.__expiryWrite;});
 const primaryWriteThrows=await page.evaluate(()=>window.__expiryWriteThrows);expect(primaryWriteThrows).toBeGreaterThan(0);const retained=await snapshot('expiry-write-failed');expect(retained.hashes).toEqual(before.hashes);expect(await page.evaluate(()=>['baseball_manager_v1','baseball_manager_v1_bk1','baseball_manager_v1_bk2'].map(k=>localStorage.getItem(k)))).toEqual(roots);
 for(const width of [360,390,1440]){await page.setViewportSize({width,height:width===360?800:width===1440?900:844});await capture('expiry-failed-'+width);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);}
 // Fail the adoption readback after publication, before the UI world changes.
 await page.evaluate(()=>{window.__expiryRead=Storage.prototype.getItem;window.__expiryAckFailed=false;Storage.prototype.getItem=function(k){if(k==='baseball_manager_v1'&&!window.__expiryAckFailed&&new Error().stack.includes('adoptPublishedEconomy')){window.__expiryAckFailed=true;throw Error('test adoption readback');}return window.__expiryRead.call(this,k);};});
 await dispatchAction("click",(confirm),[],{"scope":"explicitExpiry","operation":"unknown","uiOnly":false});const recover=dialog.getByRole('button',{name:'保存済みの契約操作を復旧する',exact:true});await expect(recover).toBeEnabled({timeout:120000});
 expect(await page.evaluate(()=>window.__expiryAckFailed)).toBe(true);await page.evaluate(()=>{Storage.prototype.getItem=window.__expiryRead;});
 const published=await page.evaluate(()=>localStorage.getItem('baseball_manager_v1'));await capture('expiry-recovery');await dispatchAction("click",(recover),[],{"scope":"explicitExpiry","operation":"unknown","uiOnly":false});await expect(dialog).toBeHidden({timeout:120000});expect(await page.evaluate(()=>localStorage.getItem('baseball_manager_v1'))).toBe(published);
 const after=await snapshot('expiry-saved');expect(after.revision).toBe(before.revision+1);
 const moved=await page.evaluate(async id=>{const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();return {pool:w.faPool.filter(p=>p.id===id).length,owned:w.teams.flatMap(t=>[...t.players,...t.farm]).filter(p=>p.id===id).length};},p.id);expect(moved).toEqual({pool:1,owned:0});
 await cold('expiry');report.expiry={...p,beforeRevision:before.revision,revision:after.revision,primaryWriteThrows,quotaFault:true,ackFault:true,rootRetainedOnFailure:true,rootRetainedOnRecovery:true};await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 await contracts();
}
async function offseason(){
 let w=await current();if(w.year!==operatingYear||w.phase!=='offseason')return;
 if(!await page.locator('main.offseason-review').isVisible()){
  if(years===5&&await button('シーズン終了後の手続きに戻る').isVisible()){
   await dispatchAction("click",(button('シーズン終了後の手続きに戻る')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});
   await expect(page.locator('main.offseason-review')).toBeVisible({timeout:120000});
  }else await contracts();
 }
 const growthLink=button('年度末成長の保存へ');
 if(await growthLink.isVisible()){
  await dispatchAction("click",(growthLink),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
  if(years===5)await expect(page.locator('main.offseason-review')).toBeVisible({timeout:120000});
 }
 if(await page.locator('main.offseason-review').isVisible()){
  if(await button('期末の引退判断を確認する').isVisible()){
   const accepts=button('引退を受け入れる');for(let i=0;i<await accepts.count();i++)await dispatchAction("click",(accepts.nth(i)),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
   await dispatchAction("click",(button('期末の引退判断を確認する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
   if(years===5)report.lastRetirementRequest={year:w.year,revision:w.revision,startedAt:new Date().toISOString()};
   await dispatchAction("click",(button('引退判断を保存する')),[],{"scope":"offseason","operation":"retirements","uiOnly":false});
   await expect(button('年度末成長・要求年俸を確認する')).toBeEnabled({timeout:120000});await snapshot('retirements');
  }
  if(await button('年度末成長・要求年俸を確認する').isVisible()){
   await dispatchAction("click",(button('年度末成長・要求年俸を確認する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('成長・要求年俸を保存する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
   await expect(button('引退予約を確定して希望を確認する')).toBeEnabled({timeout:120000});await snapshot('growth');
  }
  if(await button('引退予約を確定して希望を確認する').isVisible()){
   await dispatchAction("click",(button('引退予約を確定して希望を確認する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('予約と希望確認を保存する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
   await expect(button('受信箱へ')).toBeEnabled({timeout:120000});await snapshot('posting-prepared');
  }
  await dispatchAction("click",(button('受信箱へ')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});await expect(page.getByRole('heading',{name:'受信箱',exact:true})).toBeVisible();
  await dispatchAction("click",(button('要対応')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});
  const requests=page.locator('.reading-row').filter({hasText:'ポスティング申請'});
  while(await requests.count()){
   await dispatchAction("click",(requests.first()),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('拒否内容を確認する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
   const postingDenialBefore=years===5?report.stages.at(-1):null;
   if(years===5){const saved=postingDenialBefore;if(saved.year!==operatingYear||saved.day!==144||saved.phase!=='offseason'||!Number.isSafeInteger(saved.myId)||saved.myId<0||saved.myId>=12||!Number.isSafeInteger(saved.counts.transactions)||!Number.isSafeInteger(saved.counts.postingApplications))throw Error('Posting denial needs a current formal-save snapshot');report.lastPostingDenialRequest={year:saved.year,day:saved.day,teamId:saved.myId,revision:saved.revision,transactions:saved.counts.transactions,applications:saved.counts.postingApplications,count:1,startedAt:new Date().toISOString()};}
   await dispatchAction("click",(button('拒否を確定する')),[],{"scope":"offseason","operation":"posting-denial","uiOnly":false});
   await expect(button('拒否を確定する')).toBeHidden({timeout:120000});await idle();
   if(years===5)await snapshot('posting-rejected',postingDenialBefore);
  }
  await contracts();
 }
 if(years===1)await explicitExpiry();
 // Read the same saved growth/demand projection the official renewal reducer
 // uses, then enter each salary through the ordinary UI. No values are written.
 const offers=await page.evaluate(async()=>{
  const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();
  const {contractEmploymentAt}=await import('/baseball-manager/src/engine/contractLedger.js');
  const{ikuseiContractYears}=await import('/baseball-manager/src/engine/renewalRules.js');const{isIkuseiPlayer}=await import('/baseball-manager/src/engine/rosterCapacity.js');
  const{calcPlayerDemand}=await import('/baseball-manager/src/engine/contract.js');const{savedYearEndSalary}=await import('/baseball-manager/src/engine/annualYearEndGrowth.js');
  const team=w.teams.find(t=>t.id===w.myId),ledger=w.contractEconomy.engine.spending.ledger;
  const current=contractEmploymentAt(ledger,`${w.year}-11-30`),future=new Set(contractEmploymentAt(ledger,`${w.year+1}-02-01`).map(e=>e.contract.playerId));
  return [...team.players,...team.farm].filter(p=>!future.has(p.id)&&current.some(e=>e.contract.playerId===p.id&&e.contract.endSeason===w.year)&&!w.contractEconomy.decisions.some(d=>d.playerId===p.id&&d.season===w.year)).map(p=>({id:p.id,name:p.name,maxYears:isIkuseiPlayer(p)?ikuseiContractYears(p):3,salary:calcPlayerDemand(p,{year:w.year,team,teams:w.teams,awards:w.seasonHistory?.awards?.find(a=>a.year===w.year),championship:w.seasonHistory?.championships?.find(a=>a.year===w.year)},savedYearEndSalary(w,p.id)).demandSalary}));
 });
 if(years>1&&operatingYear===2026&&!report.multiyearSelections){
  report.multiyearSelections=offers.filter(p=>p.maxYears>=2&&p.salary<=1000).sort((a,b)=>a.salary-b.salary||String(a.id).localeCompare(String(b.id))).slice(0,2).map(p=>({...p,years:2,season:operatingYear,reason:'two low-demand eligible offers; official budget review required'}));
  expect(report.multiyearSelections).toHaveLength(2);await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 }
 for(const p of offers){
  if(years===5)await operationGate.before();
  const termYears=report.multiyearSelections?.find(s=>s.id===p.id&&s.season===operatingYear)?.years??1;
  console.log('human renewal',p.name,p.salary,termYears);
  await dispatchAction("click",(button(p.name+'の契約を確認')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});await dispatchAction("fill",(page.getByLabel('提示年俸（万円）',{exact:true})),[String(p.salary)],{"scope":"offseason","operation":"unknown","uiOnly":true});const terms=page.getByLabel('契約年数',{exact:true});if(termYears===2&&!await terms.locator('option[value="2"]').count())throw Error('Selected multiyear candidate is ineligible');await dispatchAction("selectOption",(terms),[String(termYears)],{"scope":"offseason","operation":"unknown","uiOnly":true});
  await dispatchAction("click",(button('提示条件を確認する')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});
  if(years===5){const saved=report.stages.at(-1);if(saved.year!==operatingYear||saved.day!==144||saved.phase!=='offseason')throw Error('Renewal offer needs a current formal-save snapshot');report.lastRenewalOfferRequest={saveId:report.saveId,year:saved.year,day:saved.day,teamId:saved.myId,revision:saved.revision,playerId:p.id,salary:p.salary,years:termYears,hashes:saved.hashes,counts:saved.counts,attempt:report.attempts.length,startedAt:new Date().toISOString()};
   report.lastRenewalOfferRequest.invariantHash=await page.evaluate(async expected=>{
    const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();
    if(w.saveId!==expected.saveId||w.contractEconomy.revision!==expected.revision)throw Error('Renewal baseline changed');
    const {renewalInvariantValue}=await import('/baseball-manager/scripts/annual-played/renewalReadback.js');
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(renewalInvariantValue(w,expected)))))].map(n=>n.toString(16).padStart(2,'0')).join('');
   },report.lastRenewalOfferRequest);
  }
  await dispatchAction("click",(button('この条件で提示する')),[years===5?{noWaitAfter:true}:undefined],{"scope":"offseason","operation":"renewal-offer","uiOnly":false});
  await expect(page.getByRole('dialog')).toBeHidden({timeout:120000});
  if(years===5){await expect(page.getByRole('region',{name:'提示条件の最終確認',exact:true})).toBeHidden({timeout:120000});await expect(page.getByText('提示を保存しました。回答待ちです。',{exact:true})).toBeVisible({timeout:120000});}
  await expect(button('← 選手一覧に戻る')).toBeEnabled({timeout:120000});
  if(years===5)await snapshot('renewal-offer-'+p.id);
  await dispatchAction("click",(button('← 選手一覧に戻る')),[],{"scope":"offseason","operation":"unknown","uiOnly":true});
  if(years!==5)await snapshot('renewal-offer-'+p.id);
 }
 const cpu=button('CPU球団の契約を整理する');
 if(await cpu.isVisible()){
  await expect(cpu).toBeEnabled();const started=Date.now();await dispatchAction("click",(cpu),[],{"scope":"offseason","operation":"unknown","uiOnly":false});
  // This observational deadline covers the measured 247s baseline operation;
  // it is not a performance acceptance target or a change to any CI deadline.
  let outcome;await expect.poll(async()=>{if(await page.getByText('CPU球団の整理を保存済み：',{exact:false}).isVisible())return outcome='saved';if(await page.locator('.decision-error[role=alert]').first().isVisible())return outcome='failed';return outcome='waiting';},{timeout:600000}).not.toBe('waiting');
  if(outcome!=='saved')throw Error('CPU contract operation failed: '+await page.locator('.decision-error[role=alert]').first().innerText());
  report.cpuContractsWallMs=Date.now()-started;report.cpuContracts??=[];report.cpuContracts.push({year:operatingYear,wallMs:report.cpuContractsWallMs});await snapshot('cpu-contracts');
 }
 while((w=await current()).turn<37){
  const advance=button('オフシーズンを1ターン進める');await expect(advance).toBeEnabled({timeout:120000});const started=Date.now();console.log('market turn requested',w.turn+1);
  // The existing synchronous market calculation also blocks the click ack.
  // Observe its result rather than interpreting the automation's 30s click
  // default as an application failure. No CI/test deadline is changed.
  await dispatchAction("click",(advance),[{timeout:600000}],{"scope":"offseason","operation":"unknown","uiOnly":false});
  let outcome;await expect.poll(async()=>{if(await page.getByText('オフ第'+(w.turn+1)+'ターン',{exact:true}).isVisible())return outcome='advanced';if(await page.locator('.decision-error[role=alert]').first().isVisible())return outcome='failed';return outcome='waiting';},{timeout:600000}).not.toBe('waiting');
  if(outcome!=='advanced')throw Error('Market turn failed: '+await page.locator('.decision-error[role=alert]').first().innerText());
  if(w.turn+1<37)await expect(advance).toBeEnabled({timeout:120000});else await expect(advance).toBeDisabled();report.marketTurns??=[];report.marketTurns.push({year:operatingYear,turn:w.turn+1,wallMs:Date.now()-started});await snapshot('market-turn-'+(w.turn+1));
 }
 const panel=page.getByRole('region',{name:'FA補償',exact:true});
 while(await panel.getByRole('button',{name:'金銭補償を確認する',exact:true}).count()){
  await dispatchAction("click",(panel.getByRole('button',{name:'金銭補償を確認する',exact:true}).first()),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('この内容で確定・保存する')),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await expect(button('この内容で確定・保存する')).toBeHidden({timeout:120000});
 }
 const cpuComp=panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true});
 if(await cpuComp.isVisible()){await dispatchAction("click",(cpuComp),[],{"scope":"offseason","operation":"unknown","uiOnly":false});await expect(panel.getByText('未精算の補償はありません',{exact:false})).toBeVisible({timeout:120000});}
 await snapshot('market-complete');await capture('market-complete');
}
async function draftAndSpring(){
 let w=await current();if(w.year!==operatingYear||w.phase!=='offseason')return;
 await contracts();const prepare=button('同年度の新人候補を準備する');
 if(await prepare.isVisible()){await dispatchAction("click",(prepare),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});await expect(button('新人候補・ドラフトを確認する')).toBeEnabled({timeout:120000});await snapshot('draft-prepared');}
 await dispatchAction("click",(button('新人候補・ドラフトを確認する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
 const rookiePanel=page.getByRole('region',{name:'翌年度の新人契約',exact:true});
 await expect.poll(async()=>await rookiePanel.isVisible()||await button('正式ドラフトを開始する').isVisible()||await button('残りの指名を自動操作する').isVisible()||await button('新人契約・結果を確認する').isVisible(),{timeout:120000}).toBe(true);
 // A completed saved conference opens review directly; it must not be started
 // or auto-picked again. Fresh play waits for the actual conference controls.
 if(!await rookiePanel.isVisible()){
  if(await button('正式ドラフトを開始する').isVisible()){await dispatchAction("click",(button('正式ドラフトを開始する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});await expect(button('残りの指名を自動操作する')).toBeEnabled({timeout:120000});}
  if(await button('残りの指名を自動操作する').isVisible()){
   await dispatchAction("click",(button('残りの指名を自動操作する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});await expect(button('新人契約・結果を確認する')).toBeEnabled({timeout:120000});await snapshot('draft-complete');
  }
  await dispatchAction("click",(button('新人契約・結果を確認する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
 }
 await expect(rookiePanel).toBeVisible({timeout:120000});
 const reserve=page.getByRole('button',{name:/の留保条件を確認$/});
 while(await reserve.count()){
  const name=await reserve.first().innerText();console.log('rookie',name);await dispatchAction("click",(reserve.first()),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
  await expect(button('この条件を留保する')).toBeEnabled({timeout:120000});await dispatchAction("click",(button('この条件を留保する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
  await expect(button('この条件を留保する')).toBeHidden({timeout:120000});await snapshot('rookie-'+name);
 }
 const cpu=button('CPU新人の契約を処理する');if(await cpu.isVisible()){await dispatchAction("click",(cpu),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});await expect(cpu).toBeHidden({timeout:120000});await snapshot('cpu-rookies');}
 if((await current()).stage!=='ready-for-spring'){await expect(button('新人判断の完了を保存する')).toBeEnabled({timeout:120000});await dispatchAction("click",(button('新人判断の完了を保存する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});}await expect(page.getByText('新人判断完了・翌春へ進めます（未完了の契約等があれば下に表示します）',{exact:true})).toBeVisible({timeout:120000});await snapshot('ready-for-spring');
 await capture('ready-for-spring');
 await dispatchAction("click",(button('翌春への進行を確認する')),[],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
 const springConfirm=button((operatingYear+1)+'年度への進行を確定する');
 if(!report.springWriteFault){
  const before=await snapshot('spring-write-before');const roots=()=>page.evaluate(()=>['baseball_manager_v1','baseball_manager_v1_bk1','baseball_manager_v1_bk2'].map(k=>localStorage.getItem(k)));const originalRoots=await roots();
  await page.evaluate(()=>{window.__springWrite=Storage.prototype.setItem;window.__springWriteThrows=0;Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1'){window.__springWriteThrows++;throw new DOMException('test quota','QuotaExceededError');}return window.__springWrite.call(this,k,v);};});
  try{await dispatchAction("click",(springConfirm),[{timeout:600000}],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});await expect(page.locator('.decision-error[role=alert]')).toBeVisible({timeout:120000});await expect(springConfirm).toBeEnabled({timeout:120000});}
  finally{await page.evaluate(()=>{Storage.prototype.setItem=window.__springWrite;});}
  const primaryWriteThrows=await page.evaluate(()=>window.__springWriteThrows);expect(primaryWriteThrows).toBeGreaterThan(0);const retained=await snapshot('spring-write-retained');expect(retained.hashes).toEqual(before.hashes);expect(await roots()).toEqual(originalRoots);expect(retained.year).toBe(operatingYear);
  await capture('spring-write-failed');report.springWriteFault={primaryWriteThrows,revision:before.revision,rootGenerationsRetained:true,hashesRetained:true};await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));
 }
 const springStarted=Date.now();await dispatchAction("click",(springConfirm),[{timeout:600000}],{"scope":"draftAndSpring","operation":"unknown","uiOnly":false});
 await expect(button('⚾ 開幕！')).toBeEnabled({timeout:120000});report.springTransitions??=[];report.springTransitions.push({year:operatingYear,wallMs:Date.now()-springStarted});await snapshot('spring');await capture('spring');
 await restoreCheckpoint('spring');
}
async function openNextSeason(){
 const state=await page.evaluate(async()=>{const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();return {year:w.year,started:w.contractEconomy.cycle.transitionReceipts.some(r=>r.kind==='annual-season-start'&&r.season===w.year),coach:w.contractEconomy.staffContracts.some(c=>c.teamId===w.myId&&c.kind==='specialist-coach'&&c.role==='batting'&&c.season===w.year&&!c.endedBy)};});
 if(state.year!==operatingYear+1||state.started)return;
 // Resume a saved spring through the same formal screens, never straight to
 // a game. Already committed staff renewal must not be issued a second time.
 if(!isRestored('spring'))await restoreCheckpoint('spring');
 if(!state.coach)await coach(true);
 if(!observed('spring-management')){await configureRoster();await snapshot('spring-management');}
 await dispatchAction("click",(button('開幕前の確認へ')),[],{"scope":"openNextSeason","operation":"unknown","uiOnly":false});await expect(button('⚾ 開幕！')).toBeEnabled({timeout:120000});await dispatchAction("click",(button('⚾ 開幕！')),[],{"scope":"openNextSeason","operation":"unknown","uiOnly":false});await hub();await snapshot('next-season-start');
}
async function nextSeason(){
 let w=await current();if(w.year!==operatingYear+1)return;
 if(w.day===1)await playSingle('next-year-first-game');
 if(!isRestored('next-year-first-game'))await restoreCheckpoint('next-year-first-game');
 if((await current()).day===2){await playSingle('next-year-second-game');await snapshot('completed');await capture('completed');}
}
try{
 await launch();
 if(!resume){await page.goto(url+'?new');await dispatchAction("click",(button('読売ジャイアンツ')),[],{"scope":"module","operation":"unknown","uiOnly":false});await expect(page.locator('.topbar')).toBeVisible({timeout:120000});await snapshot('native-new-game');await capture('native-new-game');}
 else {await page.goto(url);await waitForHub();const saved=await current();operatingYear=Math.min(saved.year,2025+years);if(report.saveId)expect(saved.saveId).toBe(report.saveId);await snapshot('resume-cold');}
 if(process.argv.includes('--expiry-preview-only')){await expiryPreview('expiry-before',process.argv.includes('--expect-expiry-missing'));console.log('Captured expiry preview without GM operations.');}
 else if(process.argv.includes('--inspect-only')){if(process.argv.includes('--export-world')){const saved=await current(),json=await page.evaluate(async()=>JSON.stringify(await(await import('/baseball-manager/src/engine/saveload.js')).loadGame()));await writeFile(out+'/inspected-world-'+saved.year+'-day-'+saved.day+'-r'+JSON.parse(json).contractEconomy.revision+'-attempt-'+attemptId+'.json',json);}await snapshot('cold-after-environment-restart');console.log('Inspected the persisted world without GM operations.');}
 else {
 if(!report.restores?.length)await restoreCheckpoint('initial');
 if(!process.argv.includes('--gm-policy-approved')){await writeFile(out+'/report.json',JSON.stringify(report,null,years===5?undefined:2));console.log('Stopped before GM decisions; rerun with --resume --gm-policy-approved after authorization.');}
 else {
  report.policy=policy;
  await hub();
  // Additional stages intentionally added as the real UI is exercised.
  const native=await current();
  if(native.year===2026&&native.phase==='preseason'&&!native.started){
   await configureRoster();if(!native.coach)await coach();
   if(native.stadium<1){await dispatchAction("click",(page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^経営/})),[],{"scope":"module","operation":"unknown","uiOnly":false});await dispatchAction("click",(page.getByRole('navigation',{name:'経営メニュー'}).getByRole('button',{name:'財務',exact:true})),[],{"scope":"module","operation":"unknown","uiOnly":false});
   await dispatchAction("click",(button('投資内容を確認')),[],{"scope":"module","operation":"unknown","uiOnly":false});await dispatchAction("click",(button('この内容で投資を確定')),[],{"scope":"module","operation":"unknown","uiOnly":false});await expect(page.getByText('現在 Lv1 →',{exact:false})).toBeVisible({timeout:120000});await idle();await home();}
   await snapshot('preseason-management');await cold('preseason');await dispatchAction("click",(button('開幕前の確認へ')),[],{"scope":"module","operation":"unknown","uiOnly":false});await expect(button('⚾ 開幕！')).toBeEnabled({timeout:120000});await dispatchAction("click",(button('⚾ 開幕！')),[],{"scope":"module","operation":"unknown","uiOnly":false});await hub();await snapshot('season-start');
  }
  for(operatingYear=2026;operatingYear<2026+years;operatingYear++){
   const state=await current();if(state.year>operatingYear+1)continue;
   await regularSeason();await postseason();await offseason();await draftAndSpring();await openNextSeason();await nextSeason();
  }
  const finished=await current();assertBrowserCompletion(report,finished,years);report.complete=true;
 }
}
} catch(error){
 const caughtAt=new Date().toISOString();
 const stopping=operationGate.stopped||report.safeInterruption||existsSync(admission?.state.formalOut+'/STOP');
 report.failure={message:error.stack,caughtAt,url:page?.url()};
 if(!stopping){report.failure.text=await page?.locator('body').innerText().catch(()=>null);await capture('failure').catch(()=>{});}
 const regularWait=error.matcherResult?.name==='toBeVisible'&&String(error).includes('ホームへ戻る')&&error.stack?.includes('regularSeason');
 const postseasonWait=report.lastPostseasonRequest&&error.stack?.includes('at postseason (')&&((error.matcherResult?.name==='toBeVisible'&&String(error).includes('正式保存済み'))||(error.matcherResult?.name==='toBeEnabled'&&String(error).includes('引退・シーズン終了後の手続きへ'))||(error.matcherResult?.name==='toBeHidden'&&String(error).includes('正式保存を確認しています')));
 const retirementWait=report.lastRetirementRequest&&error.stack?.includes('at offseason (')&&error.matcherResult?.name==='toBeEnabled'&&String(error).includes('年度末成長・要求年俸を確認する');
 const postingDenialWait=report.lastPostingDenialRequest&&error.name==='TimeoutError'&&error.stack?.includes('at offseason (')&&String(error).includes("name: '拒否を確定する'")&&String(error).includes('locator.click: Timeout 30000ms exceeded')&&String(error).includes('performing click action');
 const renewalRequest=report.lastRenewalOfferRequest,renewalBaseline=report.stages?.at(-1);
 const renewalOfferWait=renewalRequest&&renewalBaseline&&renewalRequest.attempt===report.attempts.length&&renewalRequest.startedAt>=report.attempts.at(-1).time&&renewalRequest.startedAt<=caughtAt&&renewalRequest.saveId===report.saveId&&renewalRequest.year===operatingYear&&renewalRequest.year===renewalBaseline.year&&renewalRequest.day===renewalBaseline.day&&renewalRequest.day===144&&renewalBaseline.phase==='offseason'&&renewalRequest.revision===renewalBaseline.revision&&renewalRequest.teamId===renewalBaseline.myId&&error.name==='TimeoutError'&&error.stack?.includes('at offseason (')&&String(error).includes("name: 'この条件で提示する'")&&String(error).includes('locator.click: Timeout 30000ms exceeded')&&String(error).includes('performing click action');
 if(years===5&&process.argv.includes('--observe-batch-timeout')&&((error.matcherResult?.timeout===120000&&(regularWait||postseasonWait||retirementWait))||postingDenialWait||renewalOfferWait)){
  try{await writeFile(out+'/failure-before-timeout-observation-attempt-'+attemptId+'.json',JSON.stringify(report.failure,null,2));await observeBatchTimeout(renewalOfferWait?'renewal-offer':postingDenialWait?'posting-denial':retirementWait?'retirements':postseasonWait?'postseason':'regularSeason');}catch(observerError){report.failure.observerError=String(observerError);}
 }
 terminalError=error;
 try{await writeFile(attempt.directory+'/error.json',JSON.stringify(report.failure,null,2),{flag:'wx'});}catch(receiptError){console.error('Failure receipt could not be saved:',String(receiptError));}
}
finally{await finishValidationContext();}
if(terminalError)throw terminalError;
