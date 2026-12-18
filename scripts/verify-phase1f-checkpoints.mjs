// Read-only semantic/generation audit of copies of the browser-run checkpoints.
// This transports a closed validation profile; it is not a portable backup API.
import {chromium,expect} from '@playwright/test';
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const out=resolve(process.argv[2]??'/workspace/phase1f/browser');
const base=process.env.PHASE1F_URL??'http://127.0.0.1:5173';
const report=JSON.parse(await readFile(out+'/report.json','utf8'));
const audit={startedAt:new Date().toISOString(),head:(await import('node:child_process')).execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),boundaries:[],complete:false};let baseline;
await writeFile(out+'/checkpoint-audit.json',JSON.stringify(audit,null,2));
const runDir=out+'/audit-'+new Date().toISOString().replaceAll(':','-');await mkdir(runDir,{recursive:true});
try{
for(const label of (process.argv.includes('--year-end-only')?['year-end']:['year-end','spring','next-year-first-game','continued'])){
 const checkpoint=report.restores.find(r=>r.label===label);
 const source=label==='continued'?report.activeProfile:checkpoint?.backup;
 if(!source)throw Error('Missing completed checkpoint: '+label);
 const target=runDir+'/'+label;await cp(source,target,{recursive:true});
 const context=await chromium.launchPersistentContext(target,{headless:true});
 try{
  const page=await context.newPage();
  await page.route('**/phase1f-empty',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Checkpoint audit</title>'}));
  await page.goto(base+'/phase1f-empty');
  const data=await page.evaluate(async({label,baseline})=>{
   const fail=message=>{throw Error(label+': '+message);};
   const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v,(_,x)=>x instanceof ArrayBuffer?{buffer:[...new Uint8Array(x)]}:ArrayBuffer.isView(x)?{view:x.constructor.name,bytes:[...new Uint8Array(x.buffer,x.byteOffset,x.byteLength)]}:x))))].map(n=>n.toString(16).padStart(2,'0')).join('');
   const storage={databases:{},localStorage:await hash(Object.entries(localStorage).sort()),originEstimate:await navigator.storage.estimate()};
   for(const info of (await indexedDB.databases()).sort((a,b)=>a.name.localeCompare(b.name))){
    const request=indexedDB.open(info.name),db=await new Promise((r,j)=>{request.onsuccess=()=>r(request.result);request.onerror=()=>j(request.error);}),stores={};
    for(const name of db.objectStoreNames){const tx=db.transaction(name,'readonly'),st=tx.objectStore(name),k=st.getAllKeys(),v=st.getAll();await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=()=>j(tx.error);});stores[name]={count:k.result.length,hash:await hash([k.result,v.result]),logicalBytes:new TextEncoder().encode(JSON.stringify(v.result)).length};}
    storage.databases[info.name]={version:db.version,stores};db.close();
   }
   const sl=await import('/baseball-manager/src/engine/saveload.js');
   const {compactCareerStats,getCareerEntryKey}=await import('/baseball-manager/src/engine/careerStats.js');
   const {readCareerGeneration}=await import('/baseball-manager/src/engine/saveGenerations.js');
   const {rankLeague,standingsContext}=await import('/baseball-manager/src/engine/standings.js');
   const {contractEmploymentAt}=await import('/baseball-manager/src/engine/contractLedger.js');
   const {readBattedBallReceipt}=await import('/baseball-manager/src/engine/battedBallReceipts.js');
   const {farmStandings}=await import('/baseball-manager/src/engine/farmRecordStats.js');
   const primary=await sl.loadGame();if(!primary||sl.getLastLoadResult().source!=='primary')fail('primary did not load');
   let nextBaseline=null,semantic=null;
   if(label==='year-end'){
    if(primary.year!==2026||!primary.offseasonPlan?.playoff?.champion)fail('year-end PS missing');
    const c=primary.farmCompetition;
    const farmArchive={version:1,saveId:c.saveId,modelVersion:c.modelVersion,year:c.year,startRound:c.startRound,nextRound:144,source:c.source,fullYearEligible:c.startRound===1,teams:c.teams,players:c.players,standings:farmStandings(c)};
    nextBaseline={farmArchiveHash:await hash(farmArchive),scheduleHash:await hash(primary.schedule),resultsHash:await hash(primary.gameResultsMap),myResultsHash:await hash(Object.fromEntries(Object.entries(primary.allTeamResultsMap[primary.myId]??{}).map(([day,r])=>[day,{...r,...primary.allTeamBoxScoresMap[primary.myId]?.[day]}]))),pastCareers:(await readCareerGeneration(primary)).players,year:primary.year,playoff:primary.offseasonPlan.playoff,championships:primary.seasonHistory.championships,
     standings:Object.fromEntries([['セ','central'],['パ','pacific']].map(([league,key])=>[key,rankLeague(primary.teams,league,standingsContext(primary.seasonHistory,primary.allTeamResultsMap,primary.year)).teams.map(t=>[t.id,t.wins,t.losses,t.draws])])),
     players:primary.teams.flatMap(t=>[...t.players,...t.farm].filter(p=>[p.stats,p.playoffStats].some(s=>['G','GS','PA','IP'].some(k=>(s?.[k]??0)>0))).map(p=>({id:p.id,teamId:t.id,stats:compactCareerStats(p.stats),playoffStats:compactCareerStats(p.playoffStats)})))};
   }else{
    if(primary.year!==2027)fail('not next year');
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
    if(label!=='spring'){
     const days=label==='continued'?2:1;if(primary.gameDay!==days+1)fail('next game day');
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
   const e=primary.contractEconomy,counts=xs=>xs.reduce((a,k)=>(a[k]=(a[k]??0)+1,a),{});
   const activity={ledgerRecords:e.engine.spending.ledger.records.length,transactions:e.engine.transactions.length,
    decisions:counts(e.decisions.map(d=>d.kind+':'+d.status)),faDeclarations:(e.engine.faDeclarations??[]).length,
    acquisitions:(e.engine.acquisitions??[]).map(a=>({playerId:a.player.id,joinedDate:a.joinedDate??null,marketKind:a.player.marketEntry?.kind??null})),
    compensationResolutions:Array.isArray(e.engine.spending.faCompensations)?counts(e.engine.spending.faCompensations.map(c=>c.resolution)):null,
    staff:e.staffContracts.map(c=>({id:c.id,teamId:c.teamId,season:c.season,salary:c.annualSalaryManYen,ended:!!c.endedBy})),stadiums:primary.teams.map(t=>[t.id,t.stadiumLevel??0])};
   return {storage,label,year:primary.year,day:primary.gameDay,revision:e.revision,semantic,generations,activity,baseline:nextBaseline};
  },{label,baseline});
  if(data.baseline){baseline=data.baseline;await writeFile(runDir+'/year-end-basis.json',JSON.stringify(baseline));}delete data.baseline;
  if(checkpoint){expect(Object.keys(data.storage.databases)).toEqual(['baseball_manager_storage']);expect(data.storage.databases.baseball_manager_storage).toEqual({version:checkpoint.proof.version,stores:checkpoint.proof.stores});expect(data.storage.localStorage).toBe(checkpoint.proof.localStorage);}
  expect(data.generations).toHaveLength(3);audit.boundaries.push(data);await writeFile(out+'/checkpoint-audit.json',JSON.stringify(audit,null,2));console.log(label,JSON.stringify(data));
 }finally{await context.close();}
}

audit.complete=audit.boundaries.length===4;await writeFile(out+'/checkpoint-audit.json',JSON.stringify(audit,null,2));

}catch(error){audit.complete=false;audit.failure={message:error.stack};await writeFile(out+'/checkpoint-audit.json',JSON.stringify(audit,null,2));throw error;}
