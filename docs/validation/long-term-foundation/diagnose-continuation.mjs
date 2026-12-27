// Standalone diagnostic only. Does not register, modify, or replace CI tests.
import { chromium, webkit, devices, expect } from '/workspace/baseball-manager/node_modules/@playwright/test/index.mjs';
import { createServer } from '/workspace/baseball-manager/node_modules/vite/dist/node/index.js';
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const root='/workspace/pr587-evidence', kind=process.argv[2];
const body=await readFile(`${root}/final.json`,'utf8');
const server=await createServer({root:'/workspace/baseball-manager',configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const {fingerprintWorld,assertSameWorld}=await server.ssrLoadModule('/scripts/annual-played/worldComparison.js');
const browser=await ({chromium,webkit}[kind]).launch();
const options=kind==='webkit'?{...devices['iPhone 13'],screen:undefined,viewport:{width:390,height:844}}:{...devices['Desktop Chrome'],screen:undefined,viewport:{width:1440,height:844}};
const context=await browser.newContext({...options,baseURL:'http://127.0.0.1:3000'});
const result={kind,browserVersion:browser.version(),viewport:options.viewport,source:'284b7236a6fc0c5318cf9706a6d591c37ed2214b',press:[],readiness:[],snapshots:[],cold:[],pageErrors:[],started:new Date().toISOString()};
let page;
const attach=async()=>{page=await context.newPage();page.on('pageerror',e=>result.pageErrors.push(e.message));};
const checkpoint=async name=>{
 const w=JSON.parse(await page.evaluate(async()=>JSON.stringify(await(await import('/baseball-manager/src/engine/saveload.js')).loadGame())));
 assert(w,`${name}: loadGame returned no world`);
 const fp=fingerprintWorld(w);
 const s={name,day:w.gameDay,revision:w.contractEconomy.revision,phase:w.contractEconomy.clock.phase,stage:w.contractEconomy.cycle.stage,records:w.teams.map(t=>[t.id,t.wins,t.losses,t.draws,t.clubFinance.postedRounds.length]),farm:w.farmCompetition.nextRound,playoff:w.offseasonPlan?.playoff,fingerprint:fp};
 await writeFile(`${root}/${kind}-${name}.json`,JSON.stringify(s,null,2));
 result.snapshots.push(s);console.log(kind,name,s.day,s.revision,fp.hash);return s;
};
// Independent functional readiness observation; no existing CI test is changed.
const ready=async name=>{
 const began=performance.now();
 await page.locator('.topbar').waitFor({state:'visible',timeout:60000});
 const observation={name,visibleMs:performance.now()-began};
 result.readiness.push(observation);console.log(kind,'readiness',JSON.stringify(observation));
};
const answer=async required=>{
 const d=page.getByRole('dialog',{name:'記者会見',exact:true});
 if(required)await expect(d).toBeVisible();
 if(!await d.isVisible())return;
 await d.getByRole('button',{name:/冷静分析|バランス/}).click();
 const began=performance.now();await d.getByRole('button',{name:'回答する',exact:true}).click();
 const assertionStart=performance.now();let original5s='passed',failure;
 try{await expect(d).toBeHidden({timeout:5000});}catch(e){original5s='failed';failure=e.message;}
 // This observation continues AFTER recording the unchanged 5s assertion result.
 await d.waitFor({state:'hidden',timeout:60000});
 const observation={original5s,failure,clickToHiddenMs:performance.now()-began,assertionStartToHiddenMs:performance.now()-assertionStart};
 result.press.push(observation);console.log(kind,'press',JSON.stringify(observation));
 await page.getByRole('button',{name:'保存',exact:true}).click();
 await expect(page.locator('.home-save')).toContainText('保存済み');
};
const cold=async(before,name)=>{
 await page.close();await attach();await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');
 await ready(name);
 const after=await checkpoint(name);assertSameWorld(before.fingerprint,after.fingerprint,name);
 result.cold.push({name,components:Object.keys(after.fingerprint.components).length,hash:after.fingerprint.hash,matched:true});
 await answer(false);return after;
};
try{
 await context.tracing.start({screenshots:true,snapshots:true,sources:true});
 await attach();await page.route('**/phase1d3-fixture.json',r=>r.fulfill({contentType:'application/json',body}));
 await page.goto('/');
 await page.evaluate(async()=>{const{saveGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await(await fetch('/phase1d3-fixture.json')).json();if(!(await saveGame(w)).ok)throw Error('starting save failed');});
 await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');await ready('boot');
 await answer(true);const press=await checkpoint('after-press');assert.equal(press.day,143);
 await cold(press,'press-cold');
 await expect(page.locator('.notif').filter({hasText:'💾 セーブしました'})).toHaveCount(0);
 if(kind==='webkit')await page.locator('main.mobile-home').getByRole('button',{name:/1試合ずつ采配/}).click();
 else await page.locator('.desktop-dashboard').getByRole('button',{name:'試合へ進む',exact:true}).click();
 await page.getByRole('button',{name:/オートシムモード/}).click();
 await expect(page.getByRole('button',{name:'ホームに戻る',exact:true})).toBeVisible({timeout:30000});
 const final=await checkpoint('final');assert.equal(final.day,144);assert.equal(final.farm,144);assert(final.records.every(r=>r[1]+r[2]+r[3]===143));
 await cold(final,'final-cold');
 const advance=async(name,button)=>{
  await page.getByRole('button',{name:'ポストシーズンに戻る',exact:true}).click();
  await page.getByRole('button',{name:button,exact:true}).click();
  if(button==='次の1試合を進める')await expect(page.getByRole('status')).toContainText('正式保存済み',{timeout:30000});
  else await expect(page.getByRole('button',{name:'引退・シーズン終了後の手続きへ',exact:true})).toBeVisible({timeout:30000});
  return checkpoint(name);
 };
 const first=await advance('ps-first','次の1試合を進める');await cold(first,'ps-first-cold');
 const second=await advance('ps-second','次の1試合を進める');assert.equal(second.revision,first.revision+1);assert.deepEqual(second.playoff.cs1_se.games,first.playoff.cs1_se.games);await cold(second,'ps-second-cold');
 const complete=await advance('ps-complete','残り全試合をまとめてシム');assert(complete.playoff.champion);assert.deepEqual(complete.records,final.records);
 await cold(complete,'ps-complete-cold');
 await page.screenshot({path:`${root}/${kind}-complete.png`,fullPage:true});
 assert.deepEqual(result.pageErrors,[]);result.functionalOutcome='passed';
}catch(e){result.functionalOutcome='failed';result.error=e.stack;console.error(e);await page?.screenshot({path:`${root}/${kind}-failure.png`,fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{result.finished=new Date().toISOString();await writeFile(`${root}/${kind}-result.json`,JSON.stringify(result,null,2));await context.tracing.stop({path:`${root}/${kind}-trace.zip`});await browser.close();await server.close();}
