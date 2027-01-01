// Semantic/generation audit of closed browser checkpoint copies.
// After read-only proofs, measure an additional formal save/load on each copy.
// This transports a closed validation profile; it is not a portable backup API.
import {chromium,expect} from '@playwright/test';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const out=resolve(process.argv[2]??'/workspace/phase1f/browser');
const {existsSync}=await import('node:fs');
if(existsSync(out+'/HOLD.json'))throw Error('Unsettled validation HOLD prohibits audit');
const base=process.env.PHASE1F_URL??'http://127.0.0.1:5173';
import {createServer} from 'vite';
const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const {fingerprintWorld,assertSameWorld}=await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
const {isContractLedgerExtension}=await vite.ssrLoadModule('/src/engine/contractLedger.js');
const {preservesRenewalDecisions}=await vite.ssrLoadModule('/src/engine/renewalDecisions.js');
const {preservesAcquisitionDecisions}=await vite.ssrLoadModule('/src/engine/acquisitionDecisions.js');await vite.close();
import {browserBoundary} from './annual-played/checkpoint.js';
import {browserResourceStatus} from './annual-played/browserResources.js';
import {execFileSync} from 'node:child_process';
const report=JSON.parse(await readFile(out+'/report.json','utf8'));
const controlDirectories=new Set([out,resolve(report.activeProfile,'..')]);
function rejectAuditHold(){if(report.years===5&&[...controlDirectories].some(p=>existsSync(p+'/HOLD.json')))throw Error('Held source profile prohibits audit');}
rejectAuditHold();
const audit={startedAt:new Date().toISOString(),head:(await import('node:child_process')).execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),boundaries:[],complete:false};let baseline,previousDomain;const historyProofs=new Map(),careerProofs=new Map();
const runDir=out+'/audit-'+audit.startedAt.replaceAll(':','-');await mkdir(runDir,{recursive:true});
async function publishAudit(){const json=JSON.stringify(audit,null,2);await writeFile(runDir+'/checkpoint-audit.json',json);await writeFile(out+'/checkpoint-audit.json',json);}
await publishAudit();
try{
const years=report.years??1;
const boundaries=Array.from({length:years},(_,i)=>2026+i).flatMap(year=>(process.argv.includes('--year-end-only')?['year-end']:['year-end','spring','next-year-first-game',...(year===2025+years?['continued']:[])]).map(kind=>({year,kind,label:browserBoundary(year,kind,years)})));
for(const {label,kind,year} of boundaries){
 const checkpoint=report.restores.find(r=>r.label===label);
 const source=kind==='continued'?report.activeProfile:checkpoint?.backup;
 if(!source)throw Error('Missing completed checkpoint: '+label);
 if(years===5){
  const bytes=Number(execFileSync('du',['-sb',source],{encoding:'utf8'}).split(/\s/)[0]);
  audit.resourceCheck=await browserResourceStatus(out,bytes);
  if(audit.resourceCheck.stop)throw Error('Resource guard: audit stopped before copy; source evidence preserved');
 }
 controlDirectories.add(resolve(source,'..'));rejectAuditHold();
 const target=runDir+'/'+label;await cp(source,target,{recursive:true});
 const context=await chromium.launchPersistentContext(target,{headless:true});
 try{
  const page=await context.newPage();
  await page.exposeFunction('__phase2eAuditAdmission',async()=>{if(years===5){rejectAuditHold();const status=await browserResourceStatus(out,32*1024**2);rejectAuditHold();if(status.stop)throw Error('STOP/resource guard prohibits audit save');}});
  await page.route('**/phase1f-empty',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Checkpoint audit</title>'}));
  await page.goto(base+'/phase1f-empty');
  // Keep both complete worlds for the existing strict comparison, transported
  // as JSON to avoid Playwright's much larger per-value serialization envelope.
  const data=JSON.parse(await page.evaluate(async({label,kind,year,baseline,selections})=>{
   const fail=message=>{throw Error(label+': '+message);};
   const {BASEBALL_MANAGER_DB_NAME,BASEBALL_MANAGER_DB_VERSION,BASEBALL_MANAGER_DB_STORES}=await import('/baseball-manager/src/engine/baseballManagerDb.js');
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v,(_,x)=>x instanceof ArrayBuffer?{buffer:[...new Uint8Array(x)]}:ArrayBuffer.isView(x)?{view:x.constructor.name,bytes:[...new Uint8Array(x.buffer,x.byteOffset,x.byteLength)]}:x))))].map(n=>n.toString(16).padStart(2,'0')).join('');
   const storage={databases:{},localStorage:await hash(Object.entries(localStorage).sort()),originEstimate:await navigator.storage.estimate()};
   for(const info of (await indexedDB.databases()).sort((a,b)=>a.name.localeCompare(b.name))){
    const request=indexedDB.open(info.name),db=await new Promise((r,j)=>{request.onsuccess=()=>r(request.result);request.onerror=()=>j(request.error);}),stores={};
    if(info.name!==BASEBALL_MANAGER_DB_NAME||db.version!==BASEBALL_MANAGER_DB_VERSION||!same([...db.objectStoreNames].sort(),Object.values(BASEBALL_MANAGER_DB_STORES).sort())){db.close();fail('DB version/store set mismatch');}
    for(const name of db.objectStoreNames){const tx=db.transaction(name,'readonly'),st=tx.objectStore(name),k=st.getAllKeys(),v=st.getAll();await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=()=>j(tx.error);});stores[name]={count:k.result.length,hash:await hash([k.result,v.result]),logicalBytes:new TextEncoder().encode(JSON.stringify(v.result)).length};}
    storage.databases[info.name]={version:db.version,stores};db.close();
   }
   if(!same(Object.keys(storage.databases),[BASEBALL_MANAGER_DB_NAME]))fail('missing expected database');
   const sl=await import('/baseball-manager/src/engine/saveload.js');
   const {compactCareerStats,getCareerEntryKey}=await import('/baseball-manager/src/engine/careerStats.js');
   const {readCareerGeneration}=await import('/baseball-manager/src/engine/saveGenerations.js');
   const {rankLeague,standingsContext}=await import('/baseball-manager/src/engine/standings.js');
   const {contractEmploymentAt}=await import('/baseball-manager/src/engine/contractLedger.js');
   const {readBattedBallReceipt,collectBattedBallReceiptKeys}=await import('/baseball-manager/src/engine/battedBallReceipts.js');
   const {farmStandings}=await import('/baseball-manager/src/engine/farmRecordStats.js');
   const loadStarted=performance.now();const primary=await sl.loadGame();const sourceLoadMs=performance.now()-loadStarted;if(!primary||sl.getLastLoadResult().source!=='primary')fail('primary did not load');
   let nextBaseline=null,semantic=null;
   if(kind==='year-end'){
    if(primary.year!==year||!primary.offseasonPlan?.playoff?.champion)fail('year-end PS missing');
    const c=primary.farmCompetition;
    const farmArchive={version:1,saveId:c.saveId,modelVersion:c.modelVersion,year:c.year,startRound:c.startRound,nextRound:144,source:c.source,fullYearEligible:c.startRound===1,teams:c.teams,players:c.players,standings:farmStandings(c)};
    nextBaseline={farmArchiveHash:await hash(farmArchive),scheduleHash:await hash(primary.schedule),resultsHash:await hash(primary.gameResultsMap),myResultsHash:await hash(Object.fromEntries(Object.entries(primary.allTeamResultsMap[primary.myId]??{}).map(([day,r])=>[day,{...r,...primary.allTeamBoxScoresMap[primary.myId]?.[day]}]))),pastCareers:(await readCareerGeneration(primary)).players,year:primary.year,playoff:primary.offseasonPlan.playoff,championships:primary.seasonHistory.championships,
     standings:Object.fromEntries([['セ','central'],['パ','pacific']].map(([league,key])=>[key,rankLeague(primary.teams,league,standingsContext(primary.seasonHistory,primary.allTeamResultsMap,primary.year)).teams.map(t=>[t.id,t.wins,t.losses,t.draws])])),
     players:primary.teams.flatMap(t=>[...t.players,...t.farm].filter(p=>[p.stats,p.playoffStats].some(s=>['G','GS','PA','IP'].some(k=>(s?.[k]??0)>0))).map(p=>({id:p.id,teamId:t.id,stats:compactCareerStats(p.stats),playoffStats:compactCareerStats(p.playoffStats)})))};
   }else{
    if(primary.year!==year+1)fail('not next year');
    const archive=primary.seasonHistory.annualOffseasons.find(a=>a.year===baseline.year);
    if(!same(archive?.plan.playoff,baseline.playoff)||!same(primary.seasonHistory.championships,baseline.championships))fail('PS/championship changed');
    const standings=primary.seasonHistory.standingsHistory.find(s=>s.year===baseline.year);
    for(const key of ['central','pacific'])if(!same(standings?.[key]?.map(t=>[t.id,t.wins,t.losses,t.draws]),baseline.standings[key]))fail('standings changed: '+key);
    const farm=primary.seasonHistory.farmArchives.filter(a=>a.year===baseline.year),matches=primary.scheduleArchive.filter(a=>a.year===baseline.year);
    if(farm.length!==1||await hash(farm[0])!==baseline.farmArchiveHash)fail('farm records changed or duplicated');
    if(matches.length!==1||await hash(matches[0].schedule)!==baseline.scheduleHash||await hash(matches[0].gameResultsMap)!==baseline.resultsHash||await hash(matches[0].myTeamResultsMap)!==baseline.myResultsHash)fail('match history changed or duplicated');
    const careers=new Map((await readCareerGeneration(primary)).players),live=new Set([...primary.teams.flatMap(t=>[...t.players,...t.farm]),...primary.faPool].map(p=>String(p.id)));
    let pastCareerEntries=0;
    for(const [id,entries] of baseline.pastCareers)for(const old of entries){const saved=(careers.get(id)??[]).filter(e=>getCareerEntryKey(e)===getCareerEntryKey(old));if(saved.length!==1||!same(saved[0],old))fail('past career changed '+id+':'+getCareerEntryKey(old));pastCareerEntries++;}
    let careerCount=0,departureCount=0;
    for(const p of baseline.players){
     const entries=(careers.get(String(p.id))??[]).filter(e=>e.year===baseline.year&&e.teamId===p.teamId);if(entries.length>1)fail('duplicate annual career '+p.id);const entry=entries[0];
     if(entry){if(!same(entry.stats,p.stats)||!same(entry.playoffStats,p.playoffStats))fail('career changed '+p.id);careerCount++;}
     else{
      const exited=!live.has(String(p.id))&&primary.teams.find(t=>t.id===p.teamId)?.history.find(x=>x.id===p.id&&x.exitYear===baseline.year);
      if(!exited||!same(compactCareerStats(exited.stats),p.stats)||!same(compactCareerStats(exited.playoffStats),p.playoffStats))fail('career missing '+p.id);departureCount++;
     }
    }
    const employment=contractEmploymentAt(primary.contractEconomy.engine.spending.ledger,primary.contractEconomy.clock.date);let employed=0;
    for(const t of primary.teams)for(const p of [...t.players,...t.farm]){
     const jobs=employment.filter(e=>e.contract.playerId===p.id);
     if(jobs.length!==1||jobs[0].teamId!==t.id||jobs[0].annualSalaryManYen!==p.salary)fail('employment/salary '+p.id);employed++;
    }
    if(kind!=='spring'){
     const days=kind==='continued'?2:1;if(primary.gameDay!==days+1)fail('next game day');
     if(!primary.gameResultsMap[days]?.log?.length||primary.teams.some(t=>t.wins+t.losses+t.draws!==days||primary.allTeamResultsMap[t.id]?.[days]?.outcome))fail('expected played game, not forfeit');
    }
    semantic={pastCareerEntries,careerCount,departureCount,employed,standings:true,postseason:true,farmArchive:true,matchArchive:true};
   }
   const roots=['baseball_manager_v1','baseball_manager_v1_bk1','baseball_manager_v1_bk2'],generations=[];
   for(let i=0;i<roots.length;i++){
    // Missing-root fault simulation only; the copied stored values are untouched.
    const original=Storage.prototype.getItem;
    if(!original.call(localStorage,roots[i]))fail('missing generation '+roots[i]);
    Storage.prototype.getItem=function(k){return this===localStorage&&roots.slice(0,i).includes(k)?null:original.call(this,k);};
    try{
     // A fresh module instance prevents prior primary recovery guards from
     // replacing the cold-start semantics of this missing-root simulation.
     const loader=await import('/baseball-manager/src/engine/saveload.js?checkpoint='+label+'-'+i);
     const w=await loader.loadGame(),result=loader.getLastLoadResult();
     if(!w||result.source!==['primary','backup-1','backup-2'][i])fail('generation failed: '+JSON.stringify(result));
     const archive=await readBattedBallReceipt(w.battedBallReceipt);if(archive.status==='incomplete')fail('incomplete archive '+result.source);
     const careerData=await readCareerGeneration(w);let careerEntries=0;for(const [id,entries] of careerData.players){const keys=entries.map(getCareerEntryKey);if(new Set(keys).size!==keys.length)fail('duplicate career '+result.source+':'+id);careerEntries+=entries.length;}
     generations.push({source:result.source,generation:w.saveManifest.generation,year:w.year,day:w.gameDay,revision:w.contractEconomy.revision,archiveStatus:archive.status,archiveRecords:archive.recordCount,careerPlayers:careerData.players.length,careerEntries});
    }finally{Storage.prototype.getItem=original;}
   }
   const historical=[];for(const field of ['annualOffseasons','standingsHistory','farmArchives','championships','awards'])for(const row of primary.seasonHistory[field]??[])historical.push([field+':'+row.year,await hash(row)]);for(const row of primary.scheduleArchive??[])historical.push(['matches:'+row.year,await hash(row)]);
   for(const club of primary.teams)for(const row of club.history??[]){const digest=await hash(row);historical.push(['clubHistory:'+club.id+':'+digest,digest]);}
   const battedBallKeys=await collectBattedBallReceiptKeys(primary.battedBallReceipt);
   for(const [key,digest] of battedBallKeys)historical.push(['batted-ball:'+key,digest]);
   const careerRows=[];for(const [id,entries] of (await readCareerGeneration(primary)).players)for(const entry of entries)careerRows.push([JSON.stringify([id,getCareerEntryKey(entry)]),await hash(entry)]);
   let selectedMultiyearContracts=0;for(const p of selections){if(primary.year<=p.season)continue;const rows=primary.contractEconomy.engine.spending.ledger.records.filter(r=>r.contract.playerId===p.id&&r.contract.signedSeason===p.season&&r.contract.purpose==='renewal');if(rows.length!==1)fail('selected multiyear contract missing/duplicated: '+p.id);const c=rows[0].contract;if(c.startSeason!==p.season+1||c.endSeason!==p.season+p.years||c.termYears!==p.years||c.annualSalaryManYen!==p.salary||c.guaranteed!==true)fail('selected multiyear terms changed: '+p.id);selectedMultiyearContracts++;}
   const e=primary.contractEconomy,counts=xs=>xs.reduce((a,k)=>(a[k]=(a[k]??0)+1,a),{});
   const archiveRows=historical.length;
   // Reuse the longitudinal archive proof for immutable financial evidence.
   // Ledger actions may append, promises may resolve, and staff may end; their
   // previously published terms/answers/costs must never disappear or change.
   for(const [i,{changes,...terms}] of e.engine.spending.ledger.records.entries()){
    historical.push(['ledger:'+i,await hash(terms)]);
    for(const [j,action] of changes.entries())historical.push(['ledger-action:'+i+':'+j,await hash(action)]);
   }
   for(const [i,row] of e.engine.transactions.entries())historical.push(['transaction:'+i,await hash(row)]);
   for(const row of [...e.engine.spending.reservations,...e.engine.spending.resolvedReservations])historical.push(['proposal:'+row.proposal.id,await hash({kind:row.kind,proposal:row.proposal})]);
   for(const row of e.engine.spending.resolvedReservations)historical.push(['resolution:'+row.proposal.id,await hash(row)]);
   for(const row of e.decisions.filter(d=>d.status!=='pending'))historical.push(['decision:'+row.proposalId,await hash(row)]);
   // Future forecasts are legitimately replaced at the next official opening.
   // The current/past seasons are retained by that same native boundary.
   for(const row of e.budgetPolicies.filter(row=>row.season<=primary.year))historical.push(['budget-policy:'+JSON.stringify([row.teamId,row.season]),await hash(row)]);
   for(const row of e.engine.spending.oneOffCosts)historical.push(['cost:'+JSON.stringify(row.id),await hash(row)]);
   for(const [i,row] of e.incomeReceipts.entries())historical.push(['income:'+i,await hash(row)]);
   for(const [i,row] of e.cycle.transitionReceipts.entries())historical.push(['transition:'+i,await hash(row)]);
   for(const row of e.staffContracts){const id=JSON.stringify([String(row.id),row.season]);const {endedBy,...terms}=row;
    historical.push(['staff:'+id,await hash(row.kind==='specialist-coach'?terms:row)]);
    if(row.kind==='specialist-coach'&&endedBy)historical.push(['staff-end:'+id,await hash(endedBy)]);
   }
   for(const row of e.engine.spending.faCompensations??[]){historical.push(['compensation:'+row.proposalId,await hash(row.proposalId)]);
    if(row.resolution!=='pending')historical.push(['compensation-resolved:'+row.proposalId,await hash(row)]);
   }
   const financialRows=historical.length-archiveRows;
   const activity={selectedMultiyearContracts,
    clubs:primary.teams.map(t=>({teamId:t.id,wins:t.wins,losses:t.losses,draws:t.draws??0,noContests:t.noContests??0,
     outcomes:counts(Object.values(primary.allTeamResultsMap[t.id]??{}).map(r=>r.outcome==null?'played':typeof r.outcome==='string'?r.outcome:JSON.stringify(r.outcome)))})),
    rookiesAtSpring:kind==='spring'?e.engine.spending.resolvedReservations.filter(h=>h.kind==='rookie'&&h.proposal.contract.signedSeason===year)
     .map(h=>({playerId:h.proposal.contract.playerId,teamId:h.proposal.teamId,season:h.proposal.contract.signedSeason,
      registrationType:h.proposal.contract.registrationType,salary:h.proposal.contract.annualSalaryManYen,resolution:h.resolution})):undefined,
    departures:counts(primary.teams.flatMap(t=>t.history??[]).map(p=>p.exitYear+':'+p.exitReason)),ledgerRecords:e.engine.spending.ledger.records.length,transactions:e.engine.transactions.length,
    decisions:counts(e.decisions.map(d=>d.kind+':'+d.status)),faDeclarations:(e.engine.faDeclarations??[]).length,
    acquisitions:(e.engine.acquisitions??[]).map(a=>({playerId:a.player.id,joinedDate:a.joinedDate??null,marketKind:a.player.marketEntry?.kind??null})),
    compensationResolutions:Array.isArray(e.engine.spending.faCompensations)?counts(e.engine.spending.faCompensations.map(c=>c.resolution)):null,
    authorizations:e.engine.spending.authorizations,oneOffCosts:e.engine.spending.oneOffCosts,
    multiyearContracts:e.engine.spending.ledger.records.filter(r=>r.contract.termYears>1).map(r=>({playerId:r.contract.playerId,start:r.contract.startSeason,end:r.contract.endSeason,salary:r.contract.annualSalaryManYen,guaranteed:r.contract.guaranteed,teamId:r.initialTeamId})),
    reservations:e.engine.spending.reservations.length,resolutions:e.engine.spending.resolvedReservations.length,transitionReceipts:e.cycle.transitionReceipts.length,
    staff:e.staffContracts.map(c=>({id:c.id,teamId:c.teamId,season:c.season,salary:c.annualSalaryManYen,ended:!!c.endedBy})),stadiums:primary.teams.map(t=>[t.id,t.stadiumLevel??0])};
   await window.__phase2eAuditAdmission();const saveStarted=performance.now(),saveResult=await sl.saveGame(primary);const formalSaveMs=performance.now()-saveStarted;if(!saveResult.ok)fail('audit copy formal save failed: '+JSON.stringify(saveResult));
   const reloadStarted=performance.now();const roundtrip=await sl.loadGame();const formalLoadMs=performance.now()-reloadStarted;if(await hash(await readCareerGeneration(roundtrip))!==await hash(await readCareerGeneration(primary)))fail('audit copy full career readback');
   if(!roundtrip||roundtrip.saveId!==primary.saveId||roundtrip.contractEconomy.revision!==primary.contractEconomy.revision)fail('audit copy save readback');
   return JSON.stringify({sourceWorld:primary,roundtripWorld:roundtrip,sourceLoadMs,formalLoadMs,formalSaveMs,historical,archiveRows,financialRows,careerRows,saveId:primary.saveId,storage,label,year:primary.year,day:primary.gameDay,revision:e.revision,semantic,generations,activity,baseline:nextBaseline});
  },{label,kind,year,baseline,selections:report.multiyearSelections??[]}));
  assertSameWorld(fingerprintWorld(data.sourceWorld),fingerprintWorld(data.roundtripWorld),label+'-audit-save');
  const e=data.sourceWorld.contractEconomy;
  if(previousDomain){expect(isContractLedgerExtension(previousDomain.ledger,e.engine.spending.ledger),label+' ledger extension').toBe(true);expect(preservesRenewalDecisions(previousDomain,e),label+' renewal promises').toBe(true);expect(preservesAcquisitionDecisions(previousDomain,e),label+' acquisition promises').toBe(true);}
  previousDomain={ledger:e.engine.spending.ledger,decisions:e.decisions};delete data.sourceWorld;delete data.roundtripWorld;
  if(data.baseline){baseline=data.baseline;await writeFile(runDir+'/'+year+'-year-end-basis.json',JSON.stringify(baseline));}delete data.baseline;
  if(audit.saveId&&audit.saveId!==data.saveId)throw Error('world replacement');audit.saveId=data.saveId;
  for(const [key,value] of data.historical){if(historyProofs.has(key)&&historyProofs.get(key)!==value)throw Error('historical row changed: '+label+':'+key);historyProofs.set(key,value);}
  const currentHistory=new Map(data.historical);if(currentHistory.size!==data.historical.length)throw Error('duplicate historical year: '+label);for(const key of historyProofs.keys())if(!currentHistory.has(key))throw Error('historical row missing: '+key);
  for(const [key,value] of data.careerRows){if(careerProofs.has(key)&&careerProofs.get(key)!==value)throw Error('career row changed: '+label+':'+key);careerProofs.set(key,value);}
  const currentCareers=new Map(data.careerRows);if(currentCareers.size!==data.careerRows.length)throw Error('duplicate career rows: '+label);for(const key of careerProofs.keys())if(!currentCareers.has(key))throw Error('career row missing: '+key);
  data.historicalRows=data.historical.length;data.careerRowsCount=data.careerRows.length;delete data.historical;delete data.careerRows;
  if(checkpoint){expect(Object.keys(data.storage.databases)).toEqual(['baseball_manager_storage']);expect(data.storage.databases.baseball_manager_storage).toEqual({version:checkpoint.proof.version,stores:checkpoint.proof.stores});expect(data.storage.localStorage).toBe(checkpoint.proof.localStorage);}
  expect(data.generations).toHaveLength(3);audit.boundaries.push(data);await publishAudit();console.log(label,JSON.stringify({year:data.year,day:data.day,revision:data.revision,semantic:data.semantic,generations:data.generations.length,careerRows:data.careerRowsCount}));
 }finally{await context.close();}
 // The source checkpoint remains mounted on disk. Retain the closed audit
 // working copy losslessly after all existing checks, with a real extraction
 // comparison before its uncompressed representation is compacted.
 if(years===5&&process.argv.includes('--archive-copies')){
  const helper=fileURLToPath(new URL('../docs/validation/phase2e-five-year-played/archive_evidence.py',import.meta.url));
  const last=report.stages.at(-1),protection=out+'/archive-protected.json';
  await writeFile(protection,JSON.stringify({protectedReport:out+'/report.json',activeProfile:report.activeProfile,restores:report.restores.map(({backup})=>({backup})),stages:[{year:last.year,day:last.day,revision:last.revision}],lastBoundary:label}));
  audit.boundaries.at(-1).profileArchive=JSON.parse(execFileSync('python3',[helper,target,'--root',resolve(out,'..'),'--report',protection],{encoding:'utf8'}));
  await publishAudit();
 }
}

audit.complete=audit.boundaries.length===boundaries.length&&!process.argv.includes('--year-end-only');await publishAudit();

}catch(error){audit.complete=false;audit.failure={message:error.stack};await publishAudit();throw error;}
