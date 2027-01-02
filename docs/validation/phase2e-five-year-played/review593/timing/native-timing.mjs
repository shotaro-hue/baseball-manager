// Narrow native-profile diagnostic. Product files and original profiles stay untouched.
// node native-timing.mjs REPO SOURCE_PROFILE OUT read|game
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {cp,mkdir,readFile,writeFile,readdir,lstat,readlink,statfs} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const [repoArg,sourceArg,outArg,operation='read']=process.argv.slice(2),repo=resolve(repoArg),source=resolve(sourceArg),out=resolve(outArg);
assert(['read','game','offer'].includes(operation));assert(!source.startsWith(out));await mkdir(out,{recursive:true});
const require=createRequire(resolve(repo,'package.json')),{chromium,expect}=require('@playwright/test');
const {createServer}=await import(resolve(repo,'node_modules/vite/dist/node/index.js'));
const sha=value=>createHash('sha256').update(value).digest('hex');
const elapsed=t=>performance.now()-t;
const result={head:execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),source,operation,startedAt:new Date().toISOString(),instrumented:true,productSourceFilesModified:false,measurements:{},perfConsole:[],workerCounts:[],pageErrors:[],resources:[],complete:false};
let context,vite,timer;
async function manifest(root){
 const t=performance.now(),rows=[];
 async function walk(dir){for(const entry of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=resolve(dir,entry.name),s=await lstat(file),path=relative(root,file);if(entry.isDirectory())await walk(file);else if(entry.isSymbolicLink())rows.push({path,type:'symlink',target:await readlink(file)});else if(entry.isFile()){const h=createHash('sha256');for await(const chunk of createReadStream(file))h.update(chunk);rows.push({path,type:'file',bytes:s.size,sha256:h.digest('hex')});}else throw Error('Unexpected source file type: '+path);}}
 await walk(root);return {rows,sha256:sha(JSON.stringify(rows)),files:rows.length,bytes:rows.reduce((n,r)=>n+(r.bytes??0),0),wallMs:elapsed(t)};
}
async function resource(extra=0){
 const disk=await statfs(out),current=Number(await readFile('/sys/fs/cgroup/memory.current','utf8')),limit=Number(await readFile('/sys/fs/cgroup/memory.max','utf8')),stats=await readFile('/sys/fs/cgroup/memory.stat','utf8'),inactive=Number(stats.match(/^inactive_file (\d+)/m)?.[1]??0);
 const r={at:new Date().toISOString(),freeBytes:Number(disk.bavail)*Number(disk.bsize),memoryHeadroomBytes:limit-current+inactive,extraBytes:extra};result.resources.push(r);if(r.freeBytes<1024**3+extra||r.memoryHeadroomBytes<768*1024**2)throw Error('Diagnostic resource boundary: preserve and stop');return r;
}
const functions={
 contractLedger:['viewsFor','projectRecord','rowsFor','employmentAt','snapshotContractLedger','isContractLedgerExtension'],
 annualSpending:['prepare','normalizedProposal'],annualTransactions:['inspect','withRosterFloors'],
 contractEconomy:['inspectEnvelope','toAnnualState','fromAnnualState'],economyPersistence:['validateEconomySave'],
 saveload:['saveGameImpl','loadGame','readSaveRoot','hydrateSaveCandidate','validateAndMigrateSave','commitEconomyCandidate'],
 saveGenerations:['readRows','readGeneration','prepareGeneration','collectUnusedChunks'],
 annualGameProgress:['produceAnnualGames','validateAnnualGameCandidate']};
const sourceHashes={};for(const file of Object.keys(functions))sourceHashes[file]=sha(await readFile(resolve(repo,'src/engine/'+file+'.js')));result.sourceHashes=sourceHashes;
function instrument(code,id){
 const clean=id.split('?')[0],file=Object.keys(functions).find(f=>clean.endsWith('/engine/'+f+'.js'));if(!file)return;
 for(const name of functions[file]){
  const re=new RegExp('(export )?(async )?function '+name+'\\('),m=code.match(re);assert(m,'Source drift: '+file+'.'+name);
  code=code.replace(re,(m[2]??'')+'function __diag_'+name+'(');
  const async=!!m[2]||name==='commitEconomyCandidate';
  code+='\n'+(m[1]??'')+(async?'async ':'')+'function '+name+'(...args){const t=performance.now();try{return '+(async?'await ':'')+'__diag_'+name+'(...args);}finally{__diagFinish('+JSON.stringify(file+'.'+name)+',t);'+(name==='produceAnnualGames'?'console.log("__PHASE2_WORKER__"+JSON.stringify(globalThis.__phase2Timing));':'')+'}}\n';
 }
 const loops=file==='contractLedger'?[['for (const record of ledger.records) {','ledgerRecordVisits']]:file==='annualTransactions'?[['for (const receipt of state.transactions) {','transactionVisits']]:file==='annualSpending'?[['for (const resolved of plan.resolvedReservations) {','resolutionVisits']]:[];
 for(const [marker,name] of loops){assert(code.includes(marker),'Loop source drift: '+name);code=code.replace(marker,marker+' __diagVisit('+JSON.stringify(name)+');');}
 code+='\nfunction __diagState(){return globalThis.__phase2Timing??=( {stage:"worker-or-setup",stats:{},visits:{},spans:[]} );}\nfunction __diagVisit(name){const g=__diagState();g.visits[name]=(g.visits[name]??0)+1;}\nfunction __diagFinish(name,t){const end=performance.now(),g=__diagState(),r=g.stats[name]??=( {calls:0,inclusiveMs:0} );r.calls++;r.inclusiveMs+=end-t;if(/saveload\\.(loadGame|saveGameImpl|commitEconomyCandidate)$|annualGameProgress\\.produceAnnualGames$/.test(name))g.spans.push({name,start:t,end,ms:end-t});}\n';
 return code;
}
async function reset(stage){await context.pages().at(-1).evaluate(stage=>{globalThis.__phase2Timing={stage,stats:{},visits:{},spans:[]};},stage);}
async function nativeRead(page,label){
 await reset(label);const value=await page.evaluate(async()=>{
  const sl=await import('/baseball-manager/src/engine/saveload.js'),t=performance.now(),w=await sl.loadGame(),loadWallMs=performance.now()-t;
  if(!w||sl.getLastLoadResult().source!=='primary')throw Error('Expected native primary');
  const stats=structuredClone(globalThis.__phase2Timing),hash=async value=>{const bytes=new TextEncoder().encode(value);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');};
  const started=performance.now(),json=JSON.stringify(w),worldSha256=await hash(json),worldHashMs=performance.now()-started;
  const archiveStarted=performance.now(),archive=await(await import('/baseball-manager/src/engine/battedBallReceipts.js')).readBattedBallReceipt(w.battedBallReceipt),archiveProofMs=performance.now()-archiveStarted;
  if(archive.status==='incomplete')throw Error('Native archive incomplete');
  const careerStarted=performance.now(),careers=await(await import('/baseball-manager/src/engine/saveGenerations.js')).readCareerGeneration(w),careerSha256=await hash(JSON.stringify(careers)),careerProofAndHashMs=performance.now()-careerStarted;
  const {BASEBALL_MANAGER_DB_NAME,BASEBALL_MANAGER_DB_VERSION,BASEBALL_MANAGER_DB_STORES}=await import('/baseball-manager/src/engine/baseballManagerDb.js');
  const q=indexedDB.open(BASEBALL_MANAGER_DB_NAME),db=await new Promise((yes,no)=>{q.onsuccess=()=>yes(q.result);q.onerror=()=>no(q.error);}),stores=[...db.objectStoreNames];
  if(db.version!==BASEBALL_MANAGER_DB_VERSION||JSON.stringify(stores.sort())!==JSON.stringify(Object.values(BASEBALL_MANAGER_DB_STORES).sort()))throw Error('Native 5-store schema mismatch');db.close();
  const spending=w.contractEconomy.engine.spending;
  return {loadWallMs,load:sl.getLastLoadResult(),worldHashMs,archiveProofMs,careerProofAndHashMs,worldSha256,worldBytes:new TextEncoder().encode(json).length,careerSha256,careerPlayers:careers.players.length,careerEntries:careers.players.reduce((n,[,rows])=>n+rows.length,0),archive:{status:archive.status,records:archive.recordCount},nativeDb:{version:db.version,stores},saveId:w.saveId,year:w.year,day:w.gameDay,revision:w.contractEconomy.revision,phase:w.contractEconomy.clock.phase,contracts:spending.ledger.records.length,transactions:w.contractEconomy.engine.transactions.length,resolutions:spending.resolvedReservations.length,holds:spending.reservations.length,teamHashes:await Promise.all(w.teams.map(async t=>({id:t.id,sha256:await hash(JSON.stringify(t))}))),myId:w.myId,pendingProposals:spending.reservations.map(h=>({id:h.proposal.id,kind:h.kind,playerId:h.proposal.contract.playerId,teamId:h.proposal.teamId})),teams:w.teams.map(t=>({id:t.id,played:t.wins+t.losses+(t.draws??0)+(t.noContests??0)})),lastGameLog:w.gameResultsMap[w.gameDay-1]?.log?.length??null,stats,historicalSavePerfLogs:sl.getSavePerfLogs()};
 });await resource();return value;
}
try{
 const sourceBefore=await manifest(source);await writeFile(resolve(out,'source-manifest-before.json'),JSON.stringify(sourceBefore,null,2));result.sourceManifestBefore={...sourceBefore,rows:undefined};
 const reportBytes=(await lstat('/workspace/phase2e/browser/report.json')).size;result.preflight=await resource(2*sourceBefore.bytes+2*reportBytes);result.preflight.reportBytes=reportBytes;
 const copy=resolve(out,'profile-copy');const copyStarted=performance.now();await cp(source,copy,{recursive:true,errorOnExist:true,force:false});result.measurements.profileCopyMs=elapsed(copyStarted);
 const copyManifest=await manifest(copy);assert.deepEqual(copyManifest.rows,sourceBefore.rows);result.copyManifest={...copyManifest,rows:undefined};
 vite=await createServer({root:repo,configFile:resolve(repo,'vite.config.js'),logLevel:'error',server:{host:'127.0.0.1',port:5174,strictPort:true,hmr:false},plugins:[{name:'phase2e-readonly-diagnostic-overlay',enforce:'pre',transform:instrument}]});await vite.listen();
 context=await chromium.launchPersistentContext(copy,{headless:true,viewport:{width:1440,height:1000}});const page=await context.newPage();for(const other of context.pages())if(other!==page)await other.close();page.setDefaultTimeout(30000);
 context.on('console',message=>{const text=message.text();if(text.startsWith('[Perf]'))result.perfConsole.push({at:new Date().toISOString(),text});if(text.startsWith('__PHASE2_WORKER__'))result.workerCounts.push(JSON.parse(text.slice('__PHASE2_WORKER__'.length)));});
 page.on('pageerror',error=>result.pageErrors.push(error.message));
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 // The retained native origin is 5173. Proxy responses from diagnostic 5174,
 // preserving the profile's complete LS/IDB origin without rewriting storage.
 await context.route('http://127.0.0.1:5173/**',async route=>{if(new URL(route.request().url()).pathname==='/phase2-timing-empty')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Native timing observer</title>'});const response=await route.fetch({url:route.request().url().replace('127.0.0.1:5173','127.0.0.1:5174')});await route.fulfill({response});});
 await page.goto('http://127.0.0.1:5173/phase2-timing-empty');
 timer=setInterval(()=>{resource().catch(e=>{result.resourceStop=e.message;});},5000);
 result.measurements.coldNativeRead=await nativeRead(page,'cold-native-read');
 if(operation==='game'){
  assert(result.measurements.coldNativeRead.phase==='season');assert(result.measurements.coldNativeRead.day<143);
  await reset('ui-hydration');const hydrationStarted=performance.now();await page.goto('http://127.0.0.1:5173/baseball-manager/e2e/fixtures/phase1d/index.html');await expect(page.locator('.topbar')).toBeVisible({timeout:120000});result.measurements.hydrationUiWallMs=elapsed(hydrationStarted);result.hydrationStats=await page.evaluate(()=>structuredClone(globalThis.__phase2Timing));
  await page.locator('.desktop-dashboard').getByRole('button',{name:'試合へ進む',exact:true}).click();
  const auto=page.getByRole('button',{name:/オートシムモード/});await expect(auto).toBeVisible();await reset('one-ui-game');const existingPerfLogs=await page.evaluate(async()=>(await import('/baseball-manager/src/engine/saveload.js')).getSavePerfLogs());
  const started=performance.now();let failure;
  try{await auto.click();await expect(page.getByRole('button',{name:'ホームに戻る',exact:true})).toBeVisible({timeout:120000});}catch(error){failure=error.stack;await page.screenshot({path:resolve(out,'operation-failure.png'),fullPage:true}).catch(()=>{});}
  result.measurements.uiGame={wallMs:elapsed(started),failure:failure??null,existingClickTimeoutMs:30000,existingResultWaitTimeoutMs:120000,observedAt:await page.evaluate(()=>performance.now()),stats:await page.evaluate(()=>structuredClone(globalThis.__phase2Timing)),newSavePerfLogs:await page.evaluate(async old=>(await import('/baseball-manager/src/engine/saveload.js')).getSavePerfLogs().filter(row=>!old.includes(JSON.stringify(row))),existingPerfLogs.map(JSON.stringify))};
  const commits=result.measurements.uiGame.stats.spans.filter(s=>s.name==='saveload.commitEconomyCandidate');const last=commits.at(-1);result.measurements.uiGame.postCommitResultObservationUpperBoundMs=last&&!failure?Math.max(0,result.measurements.uiGame.observedAt-last.end):null;
  await context.close();context=null;
  // Cold read only from the derived diagnostic copy; never repeat the game.
  context=await chromium.launchPersistentContext(copy,{headless:true,viewport:{width:1440,height:1000}});const cold=await context.newPage();for(const other of context.pages())if(other!==cold)await other.close();
  await context.route('http://127.0.0.1:5173/**',async route=>{if(new URL(route.request().url()).pathname==='/phase2-timing-empty')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Cold derived save</title>'});const response=await route.fetch({url:route.request().url().replace('127.0.0.1:5173','127.0.0.1:5174')});await route.fulfill({response});});
  await cold.goto('http://127.0.0.1:5173/phase2-timing-empty');result.measurements.postGameColdNativeRead=await nativeRead(cold,'post-game-cold-read');
 }

 if(operation==='offer'){
  const before=result.measurements.coldNativeRead;assert(before.phase==='offseason');
  await reset('ui-hydration');const hydrationStarted=performance.now();await page.goto('http://127.0.0.1:5173/baseball-manager/e2e/fixtures/phase1d/index.html');await expect(page.locator('.topbar')).toBeVisible({timeout:120000});result.measurements.hydrationUiWallMs=elapsed(hydrationStarted);
  result.offerSelection=await page.evaluate(async()=>{
   const w=await(await import('/baseball-manager/src/engine/saveload.js')).loadGame();
   const{contractEmploymentAt}=await import('/baseball-manager/src/engine/contractLedger.js');
   const{calcPlayerDemand}=await import('/baseball-manager/src/engine/contract.js');
   const{savedYearEndSalary}=await import('/baseball-manager/src/engine/annualYearEndGrowth.js');
   const team=w.teams.find(t=>t.id===w.myId),ledger=w.contractEconomy.engine.spending.ledger;
   const current=contractEmploymentAt(ledger,`${w.year}-11-30`),future=new Set(contractEmploymentAt(ledger,`${w.year+1}-02-01`).map(e=>e.contract.playerId));
   const p=[...team.players,...team.farm].find(p=>!future.has(p.id)&&current.some(e=>e.contract.playerId===p.id&&e.contract.endSeason===w.year)&&!w.contractEconomy.decisions.some(d=>d.playerId===p.id&&d.season===w.year));
   if(!p)throw Error('No unoffered expiring current player without next-year employment');
   const salary=calcPlayerDemand(p,{year:w.year,team,teams:w.teams,awards:w.seasonHistory?.awards?.find(a=>a.year===w.year),championship:w.seasonHistory?.championships?.find(a=>a.year===w.year)},savedYearEndSalary(w,p.id)).demandSalary;
   return {id:p.id,name:p.name,salary,years:1,season:w.year,reason:'First unoffered current player with expiring employment and no next-year job; saved demand100%, 1yr; official budget review required'};
  });
  const selected=result.offerSelection,steps=[];await reset('one-ui-renewal');const started=performance.now();let previous={stats:{},visits:{}},failure;
  async function step(label,fn){
   const t=performance.now();let error;try{await fn();}catch(e){error=e.stack;}
   const actionWallMs=elapsed(t),observe=performance.now(),stats=await page.evaluate(()=>structuredClone(globalThis.__phase2Timing));
   const delta={stats:Object.fromEntries(Object.entries(stats.stats).map(([k,v])=>[k,{calls:v.calls-(previous.stats[k]?.calls??0),inclusiveMs:v.inclusiveMs-(previous.stats[k]?.inclusiveMs??0)}])),visits:Object.fromEntries(Object.entries(stats.visits).map(([k,v])=>[k,v-(previous.visits[k]??0)]))};
   steps.push({label,actionWallMs,postActionObservationMs:elapsed(observe),failure:error??null,delta});previous=stats;console.log('offer-step',label,JSON.stringify({actionWallMs,failure:!!error}));if(error)throw Error(error);
  }
  try{
   await step('open-management',()=>page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^経営/}).click());
   await step('open-contracts',()=>page.getByRole('navigation',{name:'経営メニュー'}).getByRole('button',{name:/^契約(?:\s*要対応\s*\d+)?$/}).click());
   await step('open-selected-player',()=>page.getByRole('button',{name:selected.name+'の契約を確認',exact:true}).click());
   await step('fill-demand100',()=>page.getByLabel('提示年俸（万円）',{exact:true}).fill(String(selected.salary)));
   await step('select-one-year',()=>page.getByLabel('契約年数',{exact:true}).selectOption('1'));
   await step('preview-offer',()=>page.getByRole('button',{name:'提示条件を確認する',exact:true}).click());
   await step('submit-one-offer',()=>page.getByRole('button',{name:'この条件で提示する',exact:true}).click());
   await step('await-offer-dialog-hidden',()=>expect(page.getByRole('dialog')).toBeHidden({timeout:120000}));
  }catch(error){failure=error.stack;await page.screenshot({path:resolve(out,'operation-failure.png'),fullPage:true}).catch(()=>{});}
  result.measurements.uiOffer={wallMs:elapsed(started),failure:failure??null,existingInputClickTimeoutMs:30000,steps,stats:await page.evaluate(()=>structuredClone(globalThis.__phase2Timing))};
  await context.close();context=null;context=await chromium.launchPersistentContext(copy,{headless:true,viewport:{width:1440,height:1000}});const cold=await context.newPage();for(const other of context.pages())if(other!==cold)await other.close();
  await context.route('http://127.0.0.1:5173/**',async route=>{if(new URL(route.request().url()).pathname==='/phase2-timing-empty')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Cold derived renewal</title>'});const response=await route.fetch({url:route.request().url().replace('127.0.0.1:5173','127.0.0.1:5174')});await route.fulfill({response});});
  await cold.goto('http://127.0.0.1:5173/phase2-timing-empty');const after=result.measurements.postOfferColdNativeRead=await nativeRead(cold,'post-offer-cold-read');
  const oldIds=new Set(before.pendingProposals.map(p=>p.id)),added=after.pendingProposals.filter(p=>!oldIds.has(p.id));
  result.offerNativeCheck={sameSave:after.saveId===before.saveId,primary:after.load.source==='primary',revisionDelta:after.revision-before.revision,holdsDelta:after.holds-before.holds,addedPendingProposals:added,selectedPlayer:added.filter(p=>p.playerId===selected.id&&p.teamId===before.myId),other11TeamHashesUnchanged:before.teamHashes.filter(t=>t.id!==before.myId).every(t=>after.teamHashes.find(x=>x.id===t.id)?.sha256===t.sha256)};
  if(after.revision===before.revision+1){assert(result.offerNativeCheck.primary&&result.offerNativeCheck.sameSave);assert.equal(added.length,1);assert.equal(result.offerNativeCheck.selectedPlayer.length,1);assert(result.offerNativeCheck.other11TeamHashesUnchanged);}
 }
 result.complete=true;
}catch(error){result.failure=error.stack;}
finally{
 clearInterval(timer);await context?.close();await vite?.close();
 const after=await manifest(source);await writeFile(resolve(out,'source-manifest-after.json'),JSON.stringify(after,null,2));result.sourceManifestAfter={...after,rows:undefined};result.originalFullFileManifestUnchanged=after.sha256===result.sourceManifestBefore?.sha256;
 result.scriptSha256=sha(await readFile(new URL(import.meta.url)));result.finishedAt=new Date().toISOString();result.limitations=['Instrumented native observations, not a speed benchmark. Wrapper/counter overhead is not independently quantified.','Inclusive function timings overlap; never add parent and child times.','indexedDbMs includes preparation/validation/encoding; not pure physical disk write latency.','UI observation lag includes Playwright polling, not React paint CPU time.','All operation results exist only in derived diagnostic copies; none count as continuous-play progress.','Historical save logs come from the copied native input and describe earlier operations under their original conditions.'];
 const t=performance.now();await writeFile(resolve(out,'result.json'),JSON.stringify(result,null,2)+'\n');result.measurements.toolResultFirstWriteMs=elapsed(t);await writeFile(resolve(out,'result.json'),JSON.stringify(result,null,2)+'\n');
}
console.log(JSON.stringify({out,complete:result.complete,failure:result.failure??null,originalFullFileManifestUnchanged:result.originalFullFileManifestUnchanged,reads:[result.measurements.coldNativeRead,result.measurements.postGameColdNativeRead].filter(Boolean).map(r=>({year:r.year,day:r.day,revision:r.revision,loadWallMs:r.loadWallMs,archive:r.archive}))}));
if(!result.complete||!result.originalFullFileManifestUnchanged)process.exitCode=1;
