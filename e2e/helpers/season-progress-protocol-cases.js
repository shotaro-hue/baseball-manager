import { test, expect } from '@playwright/test';
import { startSingle, openBatch } from './progression';

export function registerSeasonProgressProtocolCases() {
  registerAnnualProgressRecoveryCase();
  for (const width of [360, 390, 1440]) test(`E1 new game annual progress boundary plays saves and resumes at ${width}px`, async ({ page }, testInfo) => {
    test.setTimeout(90_000); // Three real Worker/CAS/save/reload operations, replacing a refusal-only check.
    await page.setViewportSize({ width, height: width === 360 ? 800 : width === 390 ? 844 : 900 });
    await page.goto('/');
    await page.evaluate(async () => {
      const { ANNUAL_ECONOMY_RELEASE_ENABLED } = await import('/baseball-manager/src/engine/contractEconomy.js');
      if (ANNUAL_ECONOMY_RELEASE_ENABLED) throw new Error('public annual gate must remain off');
      const { initialWorld } = await import('/baseball-manager/scripts/annual-played/path.js');
      const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
      const world = initialWorld(20261129);
      // Fixed game stream: injury on game 5, none on game 6. The five-game
      // batch after the opening single must retain that earlier alert.
      world.contractEconomy.randomRoot.seed = 'summary-0';
      if (!(await saveGame(world)).ok) throw new Error('annual starting save failed');
    });
    const saved = async () => page.evaluate(async () => {
      const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
      const w = await loadGame();
      return { year: w.year, gameDay: w.gameDay, saveId: w.saveId, economy: w.contractEconomy,
        teams: w.teams.map(t => ({ id:t.id, wins:t.wins, losses:t.losses, draws:t.draws, budget:t.budget,
          finance:t.clubFinance, players:[...t.players,...t.farm].map(p=>({id:p.id,stats:p.stats,salary:p.salary})) })),
        farm:w.farmCompetition, results:w.allTeamResultsMap, history:w.gameResultsMap, receipt:w.battedBallReceipt };
    });
    await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');
    await expect(page.locator('.topbar')).toBeVisible();
    const initial = await saved();
    await startSingle(page, width < 768);
    await page.getByRole('button', { name:/オートシムモード/ }).click();
    await expect(page.getByRole('button', { name:'ホームに戻る',exact:true })).toBeVisible({ timeout: 30_000 });
    const first = await saved();
    expect(first.gameDay).toBe(2); expect(first.teams.every(t=>t.wins+t.losses+t.draws===1)).toBe(true);
    expect(Object.keys(first.history)).toHaveLength(1);
    expect(first.teams.map(t=>t.budget)).toEqual(initial.teams.map(t=>t.budget));
    expect(first.teams.map(t=>t.players)).not.toEqual(initial.teams.map(t=>t.players));
    expect(first.teams.map(t=>t.finance)).not.toEqual(initial.teams.map(t=>t.finance));
    expect(first.farm.nextRound).toBe(2); expect(first.receipt.coverage).not.toBe('incomplete');
    await page.reload();
    await expect(page.locator('.topbar')).toBeVisible();
    expect(await saved()).toEqual(first);
    const panel = await openBatch(page, width < 768);
    await panel.getByLabel('まとめて進める試合数').selectOption('5');
    await panel.getByRole('button', { name:'まとめてシム',exact:true }).click();
    await expect(page.getByRole('button', { name:'ホームへ戻る',exact:true })).toBeVisible({ timeout: 30_000 });
    const batch = await saved();
    expect(batch.gameDay).toBe(7); expect(batch.teams.every(t=>t.wins+t.losses+t.draws===6)).toBe(true);
    expect(batch.economy.revision).toBe(first.economy.revision+1);
    expect(batch.farm.nextRound).toBe(7); expect(Object.keys(batch.history)).toHaveLength(6);
    await expect(page.locator('.batch-state')).toContainText('保存済み');
    await page.getByText('負傷・リーグの詳細', { exact: true }).click();
    await expect(page.locator('.batch-disclosure')).toContainText('田口 麗斗 · 軽微 · 10日');
    await expect(page.locator('.batch-disclosure')).not.toContainText('負傷なし');
    await expect(page.locator('.batch-disclosure p').filter({ hasText: /Blowout|Close game/ })).toHaveCount(8);
    await page.reload(); await expect(page.locator('.topbar')).toBeVisible();
    expect(await saved()).toEqual(batch);
    await startSingle(page, width < 768);
    await page.getByRole('button', { name:/オートシムモード/ }).click();
    await expect(page.getByRole('button', { name:'ホームに戻る',exact:true })).toBeVisible({ timeout: 30_000 });
    expect((await saved()).gameDay).toBe(8);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await page.screenshot({ path:testInfo.outputPath(`annual-progress-${width}.png`),fullPage:true });
  });
}

// Publish/ack fault uses the real save and adoption route. It never alters a
// candidate or game outcome, and recovery must not write or calculate again.
export function registerAnnualProgressRecoveryCase() {
 for(const width of [360,390,1440]) test(`E1 new game annual progress recovery stays reachable after publish at ${width}px`,async({page},testInfo)=>{
  test.setTimeout(60_000);await page.setViewportSize({width,height:844});await page.goto('/');
  await page.evaluate(async()=>{
   const {initialWorld}=await import('/baseball-manager/scripts/annual-played/path.js');
   const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');
   if(!(await saveGame(initialWorld(20261129))).ok)throw Error('recovery start save failed');
  });
  await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');await expect(page.locator('.topbar')).toBeVisible();
  await page.evaluate(()=>{
   const get=Storage.prototype.getItem,set=Storage.prototype.setItem,revision=window.__phase1dRevision;
   window.__phase1dWrites=0;window.__phase1dInterrupted=false;
   Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1')window.__phase1dWrites++;return set.call(this,k,v);};
   Storage.prototype.getItem=function(k){if(k==='baseball_manager_v1'&&!window.__phase1dInterrupted&&window.__phase1dRevision>revision){window.__phase1dInterrupted=true;throw Error('intentional annual ack read failure');}return get.call(this,k);};
  });
  await startSingle(page,width<768);await page.getByRole('button',{name:/オートシムモード/}).click();
  const recover=page.getByRole('button',{name:'保存済みの試合を復旧',exact:true});
  await expect(recover).toBeVisible({timeout:30_000});
  await expect(page.getByRole('alert')).toContainText('試合は正式保存済み');
  expect(await page.evaluate(()=>window.__phase1dWrites)).toBe(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:testInfo.outputPath(`annual-recovery-${width}.png`),fullPage:true});
  await recover.click();await expect(page.locator('.topbar')).toContainText('第2戦',{timeout:15_000});
  expect(await page.evaluate(()=>window.__phase1dWrites)).toBe(1);
  const saved=await page.evaluate(async()=>{const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame();return {day:w.gameDay,results:Object.keys(w.gameResultsMap),revision:w.contractEconomy.revision};});
  expect(saved.day).toBe(2);expect(saved.results).toHaveLength(1);
  await page.reload();await expect(page.locator('.topbar')).toContainText('第2戦');
 });
}
