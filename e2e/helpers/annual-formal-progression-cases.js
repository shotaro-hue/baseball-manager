import { test,expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PRESS_CONFERENCE_INTERVAL } from '../../src/constants';
import { startSingle,openBatch } from './progression';

export function registerAnnualFormalProgressionCases({unplayedOnly=false}={}) {
 test.describe('E1 new game annual formal special and postseason',()=>{
  let fixtures;
  test.beforeAll(async ({},info)=>{
   // New acceptance setup owns all 858 real regular games, not browser clicks.
   test.setTimeout(180_000);
   fixtures=process.env.PHASE1D3_FIXTURES??join(tmpdir(),`phase1d3-${unplayedOnly?'unplayed-':''}${process.pid}-${info.project.name}`);
   if(!process.env.PHASE1D3_FIXTURES)await promisify(execFile)(process.execPath,['scripts/phase1d3-fixtures.mjs',fixtures,...(unplayedOnly?['--unavailable-only']:[])],{env:{...process.env,NODE_ENV:'production'},maxBuffer:1024*1024});
  });
  async function boot(page,label) {
   const body=await readFile(join(fixtures,`${label}.json`),'utf8');
   const input=JSON.parse(body);
   const needsInterview=Boolean(input.pressEvent)||(input.gameDay>1&&input.gameDay<=143
    &&input.contractEconomy.clock.phase==='season'&&input.gameDay-(input.lastPressDay??0)>=PRESS_CONFERENCE_INTERVAL);
   await page.route('**/phase1d3-fixture.json',route=>route.fulfill({contentType:'application/json',body}));
   await page.goto('/');
   await page.evaluate(async()=>{
    const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');
    const w=await(await fetch('/phase1d3-fixture.json')).json();
    if(!(await saveGame(w)).ok)throw Error('formal starting save failed');
   });
   await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');
   await expect(page.locator('.topbar')).toBeVisible();
   await answerInterview(page,needsInterview);
  }
  async function answerInterview(page,required=false) {
   const dialog=page.getByRole('dialog',{name:'記者会見',exact:true});
   if(required)await expect(dialog).toBeVisible();
   if(await dialog.isVisible()) {
    // Explicit validation policy: answer through the normal screen, never clear state.
    await dialog.getByRole('button',{name:/冷静分析|バランス/}).click();
    await dialog.getByRole('button',{name:'回答する',exact:true}).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('button',{name:'保存',exact:true}).click();
    await expect(page.locator('.home-save')).toContainText('保存済み');
   }
  }
  const saved=page=>page.evaluate(async()=>{
   const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');
   const {annualGameEvidenceProof}=await import('/baseball-manager/src/engine/annualGameEvidence.js');
   const w=await loadGame();return {day:w.gameDay,revision:w.contractEconomy.revision,clock:w.contractEconomy.clock,stage:w.contractEconomy.cycle.stage,
    playoff:w.offseasonPlan?.playoff,allStar:w.allStarResult,allStarDone:w.allStarDone,receipt:w.battedBallReceipt,
    records:w.teams.map(t=>[t.id,t.wins,t.losses,t.draws,t.clubFinance.postedRounds.length]),farm:w.farmCompetition.nextRound,
    proof:annualGameEvidenceProof({teams:w.teams,history:w.allTeamResultsMap,seasonHistory:w.seasonHistory,economy:w.contractEconomy})};
  });
  for(const width of [360,390,1440]) {
   if(unplayedOnly) {
   test(`E1 new game annual unplayed result saves cold-loads and continues at ${width}px`,async({page},info)=>{
    // New six-round journey; each progression wait remains 30s.
    test.setTimeout(180_000);await page.setViewportSize({width,height:844});
    const pageErrors=[];page.on('pageerror',error=>pageErrors.push(error.message));
    const both=width!==390;await boot(page,both?'unavailable':'unavailable-human');
    const before=await saved(page);expect(before.day).toBe(1);expect(before.farm).toBe(1);
    expect(before.records.every(r=>r[1]+r[2]+r[3]===0&&r[4]===0)).toBe(true);
    await page.screenshot({path:info.outputPath(`unplayed-before-${width}.png`),fullPage:true});
    await startSingle(page,width<768);await page.getByRole('button',{name:/オートシムモード/}).click();
    await expect(page.getByText(both?'双方不成立（日程消化・勝敗なし）':'不戦敗',{exact:true})).toBeVisible({timeout:30_000});
    await expect(page.getByText('試合は開催していません。個人成績・打球記録は加算しません。',{exact:true})).toBeVisible();
    if(both)await expect(page.locator('.result-screen')).toContainText('—');
    const after=await saved(page);expect(after.day).toBe(2);expect(after.farm).toBe(2);
    const result=await page.evaluate(async()=>{const{loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame(),t=w.teams.find(t=>t.id===w.myId),g=w.gameResultsMap[1];return {outcome:g.outcome,drew:g.drew,my:g.myScore,opp:g.oppScore,log:g.log,noContests:t.noContests??0,record:t.wins+t.losses+t.draws};});
    expect(result.outcome).toBe(both?'no-contest':'forfeit');expect(result.drew).toBe(false);
    expect(result.my).toBe(both?null:0);expect(result.opp).toBe(both?null:9);expect(result.log).toEqual([]);
    expect(result.noContests).toBe(both?1:0);expect(result.record).toBe(both?0:1);
    await page.screenshot({path:info.outputPath(`unplayed-${width}.png`),fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    const returnButton=page.getByRole('button',{name:'ホームに戻る',exact:true});
    await returnButton.focus();await expect(returnButton).toBeFocused();await returnButton.press('Enter');
    await expect(page.locator('.topbar')).toBeVisible();
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(after);
    const panel=await openBatch(page,width<768);await panel.getByLabel('まとめて進める試合数').selectOption('5');
    await panel.getByRole('button',{name:'まとめてシム',exact:true}).click();
    await expect(page.getByRole('button',{name:'ホームへ戻る',exact:true})).toBeVisible({timeout:30_000});
    const next=await saved(page);expect(next.day).toBe(7);expect(next.farm).toBe(7);
    const resumed=await page.evaluate(async()=>{const{loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame(),t=w.teams.find(t=>t.id===w.myId);return {second:w.gameResultsMap[2].outcome,third:w.gameResultsMap[3].outcome,playedLog:w.gameResultsMap[3].log.length,noContests:t.noContests??0,record:t.wins+t.losses+t.draws};});
    expect(resumed.second).toBe(both?'no-contest':'forfeit');expect(resumed.third).toBeUndefined();expect(resumed.playedLog).toBeGreaterThan(0);
    expect(resumed.noContests).toBe(both?2:0);expect(resumed.record).toBe(both?4:6);
    await expect(page.locator('.batch-result')).toContainText(both?'双方不成立 1日程':'不戦');
    await page.screenshot({path:info.outputPath(`unplayed-batch-${width}.png`),fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.getByRole('button',{name:'ホームへ戻る',exact:true}).click();
    await expect(page.locator('.topbar')).toBeVisible();
    expect(pageErrors).toEqual([]);
   });
   } else {
   test(`E1 new game annual formal All-Star saves cold-loads and returns at ${width}px`,async({page},info)=>{
    test.setTimeout(90_000);await page.setViewportSize({width,height:844});await boot(page,'special');
    const before=await saved(page),panel=await openBatch(page,width<768);
    await panel.getByLabel('まとめて進める試合数').selectOption('5');await panel.getByRole('button',{name:'まとめてシム',exact:true}).click();
    await expect(page.getByRole('button',{name:'オールスター結果を見る',exact:true})).toBeVisible({timeout:30_000});
    const after=await saved(page);expect(after.day).toBe(before.day+1);expect(after.allStarDone).toBe(true);
    expect(after.records.every(r=>r[1]+r[2]+r[3]===after.day-1)).toBe(true);expect(after.farm).toBe(after.day);
    await page.getByRole('button',{name:'オールスター結果を見る',exact:true}).click();await expect(page.getByText('2026-07-15・2026-07-16／通常公式戦の成績とは別集計')).toBeVisible();
    await page.screenshot({path:info.outputPath(`allstar-${width}.png`),fullPage:true});
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(after);await answerInterview(page);
    await startSingle(page,width<768);await page.getByRole('button',{name:/オートシムモード/}).click();
    await expect(page.getByRole('button',{name:'ホームに戻る',exact:true})).toBeVisible({timeout:30_000});
    const next=await saved(page);expect(next.day).toBe(after.day+1);expect(next.allStar).toEqual(after.allStar);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   });
   test(`E1 new game annual formal final game and PS resume at ${width}px`,async({page},info)=>{
    test.setTimeout(120_000);await page.setViewportSize({width,height:844});await boot(page,'final');
    await startSingle(page,width<768);await page.getByRole('button',{name:/オートシムモード/}).click();
    await expect(page.getByRole('button',{name:'ホームに戻る',exact:true})).toBeVisible({timeout:30_000});
    const final=await saved(page);expect(final.day).toBe(144);expect(final.records.every(r=>r[1]+r[2]+r[3]===143)).toBe(true);expect(final.farm).toBe(144);
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(final);await answerInterview(page);
    await page.getByRole('button',{name:'ポストシーズンに戻る',exact:true}).click();
    await page.getByRole('button',{name:'次の1試合を進める',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('正式保存済み',{timeout:30_000});const first=await saved(page);
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(first);await answerInterview(page);
    await page.getByRole('button',{name:'ポストシーズンに戻る',exact:true}).click();
    await page.getByRole('button',{name:'次の1試合を進める',exact:true}).click();
    await expect(page.getByRole('status')).toContainText('正式保存済み',{timeout:30_000});
    const second=await saved(page);expect(second.revision).toBe(first.revision+1);
    expect(second.playoff.cs1_se.games).toEqual(first.playoff.cs1_se.games);
    await page.screenshot({path:info.outputPath(`ps-resume-${width}.png`),fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   });
   test(`E1 new game annual formal PS completion cold resume and offseason at ${width}px`,async({page},info)=>{
    test.setTimeout(120_000);await page.setViewportSize({width,height:844});await boot(page,'ps-mid');
    const before=await saved(page);
    await page.getByRole('button',{name:'ポストシーズンに戻る',exact:true}).click();
    await page.getByRole('button',{name:'残り全試合をまとめてシム',exact:true}).click();
    await expect(page.getByRole('button',{name:'引退・シーズン終了後の手続きへ',exact:true})).toBeVisible({timeout:30_000});
    const complete=await saved(page);expect(complete.playoff.champion).toBeTruthy();expect(complete.records).toEqual(before.records);
    await page.getByRole('button',{name:'引退・シーズン終了後の手続きへ',exact:true}).click();
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(complete);
    await page.getByRole('button',{name:'シーズン終了後の手続きに戻る',exact:true}).click();
    await page.getByRole('button',{name:'閉幕と翌年度予算を保存してオフを開始',exact:true}).click();
    await expect(page.getByRole('region',{name:'オフシーズン開始'})).toHaveCount(0,{timeout:30_000});
    const off=await saved(page);expect(off.clock.phase).toBe('offseason');expect(off.stage).toBe('offseason-open');
    await page.screenshot({path:info.outputPath(`offseason-${width}.png`),fullPage:true});
    await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(off);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
   });
   }
  }
 });
}
