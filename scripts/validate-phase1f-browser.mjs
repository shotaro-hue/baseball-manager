// Opt-in browser integration acceptance. No state injection, simulated results,
// altered money/ability, or bypass of Hook/Worker/CAS after native creation.
// Run against `npm run dev -- --host 0.0.0.0 --port 5173`.
import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile,readFile,cp} from 'node:fs/promises';
import {resolve} from 'node:path';
const out=resolve(process.argv[2]??'/workspace/phase1f/browser');await mkdir(out,{recursive:true});
const base=process.env.PHASE1F_URL??'http://127.0.0.1:5173';
const url=base+'/baseball-manager/e2e/fixtures/phase1d/index.html';
const resume=process.argv.includes('--resume');
let context,page;
const report=resume?JSON.parse(await readFile(out+'/report.json','utf8')):{seed:20261129,policy:'awaiting explicit GM authorization',stages:[],pageErrors:[]};
async function launch(profile=report.activeProfile??out+'/profile'){
 report.activeProfile=profile;
 context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:1000}});page=await context.newPage();page.setDefaultTimeout(30000);
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 page.on('pageerror',e=>report.pageErrors.push(e.message));
}
const button=name=>page.getByRole('button',{name,exact:true});
async function idle(){await expect.poll(()=>page.evaluate(async()=>{const q=(await import('/baseball-manager/src/engine/saveload.js')).getSaveQueueSnapshot();return !q.isSaving&&!q.hasQueuedSave;}),{timeout:120000}).toBe(true);}
async function snapshot(label){
 await idle();const data=await page.evaluate(async()=>{
  const started=performance.now();const{loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame();if(!w)throw Error('no valid save');
  const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v))))].map(n=>n.toString(16).padStart(2,'0')).join('');
  const{readBattedBallReceipt}=await import('/baseball-manager/src/engine/battedBallReceipts.js');const archive=await readBattedBallReceipt(w.battedBallReceipt);
  return {year:w.year,day:w.gameDay,revision:w.contractEconomy.revision,phase:w.contractEconomy.clock.phase,stage:w.contractEconomy.cycle.stage,turn:w.contractEconomy.clock.offseasonTurn,
   loadAndObserveMs:performance.now()-started,logicalBytes:new TextEncoder().encode(JSON.stringify(w)).length,
   hashes:await Promise.all([w.teams,w.contractEconomy,w.seasonHistory,w.scheduleArchive,w.farmCompetition,w.gameResultsMap,w.allTeamResultsMap].map(hash)),
   teams:w.teams.map(t=>({id:t.id,active:t.players.length,farm:t.farm.length,wins:t.wins,losses:t.losses,draws:t.draws??0,noContests:t.noContests??0,budget:t.budget,stadium:t.stadiumLevel??0,coaches:t.coaches})),
   archive:{status:archive.status,recordCount:archive.recordCount},staff:w.contractEconomy.staffContracts,
   results:Object.entries(w.gameResultsMap??{}).map(([day,r])=>({day,log:r.log?.length,outcome:r.outcome})),
   plan:w.offseasonPlan?.stage,allStar:!!w.allStarDone,decisions:w.contractEconomy.decisions.map(d=>({kind:d.kind,status:d.status})),
   retirements:w.contractEconomy.engine.transactions.filter(t=>t.yearEndRetirements).length,growth:w.contractEconomy.engine.transactions.filter(t=>t.yearEndGrowth).length};
 });
 report.stages.push({label,...data});await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log(label,JSON.stringify({year:data.year,day:data.day,revision:data.revision,phase:data.phase,turn:data.turn,bytes:data.logicalBytes}));return data;
}
async function capture(label){await page.screenshot({path:out+'/'+label+'.png',fullPage:true});}
async function press(){const dialog=page.getByRole('dialog',{name:'記者会見',exact:true});if(await dialog.isVisible()){await dialog.getByRole('button',{name:/冷静分析|バランス/}).click();await dialog.getByRole('button',{name:'回答する',exact:true}).click();await expect(dialog).toBeHidden();}}
async function hub(){if(await button('ホームに戻る').isVisible())await button('ホームに戻る').click();if(await button('ホームへ戻る').isVisible())await button('ホームへ戻る').click();await expect(page.locator('.topbar')).toBeVisible();await press();}
async function cold(label){const before=await snapshot(label+'-before');await context.close();await launch();await page.goto(url);await hub();const after=await snapshot(label+'-cold');expect(after.hashes).toEqual(before.hashes);return after;}
async function storageProof(){return page.evaluate(async()=>{
 const hash=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v,(_,x)=>x instanceof ArrayBuffer?{buffer:[...new Uint8Array(x)]}:ArrayBuffer.isView(x)?{view:x.constructor.name,bytes:[...new Uint8Array(x.buffer,x.byteOffset,x.byteLength)]}:x))))].map(n=>n.toString(16).padStart(2,'0')).join('');
 const req=indexedDB.open('baseball_manager_storage');const db=await new Promise((r,j)=>{req.onsuccess=()=>r(req.result);req.onerror=()=>j(req.error);});
 const stores={};for(const name of db.objectStoreNames){const tx=db.transaction(name,'readonly'),st=tx.objectStore(name),k=st.getAllKeys(),v=st.getAll();await new Promise((r,j)=>{tx.oncomplete=r;tx.onerror=()=>j(tx.error);});stores[name]={count:k.result.length,hash:await hash([k.result,v.result]),logicalBytes:new TextEncoder().encode(JSON.stringify(v.result)).length};}
 db.close();return {version:db.version,stores,localStorage:await hash(Object.entries(localStorage).sort())};
});}
async function restoreCheckpoint(label){
 const before=await snapshot(label+'-source'),proof=await storageProof();await context.close();
 const backup=out+'/checkpoint-'+label;await cp(report.activeProfile,backup,{recursive:true});
 const target=out+'/restored-'+label;await cp(backup,target,{recursive:true});await launch(target);
 // Title does not hydrate/publish the annual world. Compare all five stores and
 // localStorage generations first, then resume via the validated internal UI.
 await page.goto(base+'/baseball-manager/');const restored=await storageProof();expect(restored).toEqual(proof);
 await page.goto(url);await hub();const after=await snapshot(label+'-restored');expect(after.hashes).toEqual(before.hashes);
 report.restores??=[];report.restores.push({label,backup,target,proof});await writeFile(out+'/report.json',JSON.stringify(report,null,2));
}
async function roster(){await page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^編成/}).click();}
async function home(){await page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:'ホーム',exact:true}).click();await press();}
async function configureRoster(){await roster();const settings=page.locator('.roster-full-settings');await settings.locator('summary').click();await settings.getByRole('button',{name:'🔄 一括自動編成を確認',exact:true}).click();await settings.getByRole('button',{name:/プランを一括反映/}).click();await button('保存').click();await idle();await home();}
async function coach(renew=false){await roster();const panel=page.getByRole('region',{name:'正式コーチ契約',exact:true});if(renew)await panel.getByRole('button',{name:/更新内容を確認/}).click();else{await panel.locator('summary').filter({hasText:'コーチを雇う'}).click();await panel.locator('.card2').filter({hasText:'打撃コーチ Lv1'}).getByRole('button',{name:'採用内容を確認',exact:true}).click();}
 await panel.getByRole('button',{name:'この内容でコーチ契約を確定',exact:true}).click();await expect(panel).toContainText('コーチ契約を保存しました',{timeout:120000});await idle();await home();}
async function playBatch(count){const details=page.locator('details.calm-batch');await details.locator('summary').click();await details.getByLabel('まとめて進める試合数').selectOption(String(count));await details.getByRole('checkbox',{name:'フル自動編成',exact:true}).first().check();await details.getByRole('button',{name:'まとめてシム',exact:true}).click();await expect(button('ホームへ戻る')).toBeVisible({timeout:120000});await hub();}
try{
 await launch();
 if(!resume){await page.goto(url+'?new');await button('読売ジャイアンツ').click();await expect(page.locator('.topbar')).toBeVisible({timeout:120000});await snapshot('native-new-game');await capture('native-new-game');}
 else {await page.goto(url);await hub();}
 if(!report.restores?.length)await restoreCheckpoint('initial');
 if(!process.argv.includes('--gm-policy-approved')){await writeFile(out+'/report.json',JSON.stringify(report,null,2));console.log('Stopped before GM decisions; rerun with --resume --gm-policy-approved after authorization.');}
 else {
  report.policy='Explicit FULL roster, accept retirement, 100% demand one-year renewals, no optional FA/posting, cash compensation, delegated draft, fixed rookie terms, batting Lv1 renew, stadium Lv1.';
  // Additional stages intentionally added as the real UI is exercised.
  if(!report.stages.some(s=>s.label==='season-start')){
   await configureRoster();await coach();
   await page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:/^経営/}).click();await page.getByRole('navigation',{name:'経営メニュー'}).getByRole('button',{name:'財務',exact:true}).click();
   await button('投資内容を確認').click();await button('この内容で投資を確定').click();await expect(page.getByText('現在 Lv1 →',{exact:false})).toBeVisible({timeout:120000});await idle();await home();
   await snapshot('preseason-management');await cold('preseason');await button('開幕前の確認へ').click();await button('⚾ 開幕！').click();await hub();await snapshot('season-start');
  }
 }
} catch(error){report.failure={message:error.stack,url:page?.url(),text:await page?.locator('body').innerText().catch(()=>null)};await capture('failure').catch(()=>{});throw error;}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await context?.close();}
