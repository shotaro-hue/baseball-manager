import { test, expect } from '@playwright/test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mainNavigation } from './helpers/progression';

let body,preseasonBody;
test.beforeAll(async () => {
  const file = join(tmpdir(), `phase1e-${process.pid}.json`);
  await promisify(execFile)(process.execPath, ['scripts/phase1e-fixtures.mjs', file,'--both'], { env: { ...process.env, NODE_ENV: 'production' } });
  body = await readFile(file, 'utf8');
  preseasonBody = await readFile(file+'.preseason','utf8');
});
async function boot(page, preseason=false) {
  await page.route('**/phase1e-fixture.json', r => r.fulfill({contentType:'application/json',body:preseason?preseasonBody:body}));
  await page.goto('/');
  await page.evaluate(async () => {
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    if (!(await saveGame(await (await fetch('/phase1e-fixture.json')).json())).ok) throw Error('initial formal save failed');
  });
  await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');
  await expect(page.locator('.topbar')).toBeVisible();
}
async function finance(page, width) {
  await mainNavigation(page, width < 1024).getByRole('button',{name:/^経営/}).click();
  await page.getByRole('navigation',{name:'経営メニュー'}).getByRole('button',{name:'財務',exact:true}).click();
  await expect(page.getByRole('heading',{name:'財務',exact:true})).toBeVisible();
}
const saved = page => page.evaluate(async () => {
  const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
  const w = await loadGame(), t = w.teams.find(t => t.id === w.myId);
  return { revision:w.contractEconomy.revision,level:t.stadiumLevel,budget:t.budget,costs:w.contractEconomy.engine.spending.oneOffCosts,
    finance:t.clubFinance,players:t.players.map(p=>[p.id,p.salary]),farm:t.farm.map(p=>[p.id,p.salary]) };
});
for (const width of [360,390,1440]) test(`finance annual stadium formal save failure retry and cold reload ${width}px`, async ({page}, info) => {
  test.setTimeout(90000); await page.setViewportSize({width,height:844});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await boot(page); const before=await saved(page); await finance(page,width);
  await expect(page.getByRole('table',{name:'年度別の正式予算'})).toBeVisible();
  const tableFrame=page.getByRole('region',{name:'年度別の正式予算',exact:true});
  if(width<840) {
    await tableFrame.focus(); await tableFrame.press('ArrowRight');
    expect(await tableFrame.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(true);
    await tableFrame.evaluate(el=>{el.scrollLeft=el.scrollWidth;});
    await expect(tableFrame.getByRole('columnheader',{name:'残枠',exact:true})).toBeInViewport();
    await tableFrame.evaluate(el=>{el.scrollLeft=0;});
  }
  await page.screenshot({path:info.outputPath(`finance-before-${width}.png`),fullPage:true});
  await page.getByRole('button',{name:'投資内容を確認',exact:true}).click();
  await page.getByRole('button',{name:'投資の確認を閉じる',exact:true}).click();
  expect(await saved(page)).toEqual(before);
  await page.evaluate(() => {
    window.__phase1eSetItem=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1')throw Error('quota');return window.__phase1eSetItem.call(this,k,v);};
  });
  await page.getByRole('button',{name:'投資内容を確認',exact:true}).click();
  await page.getByRole('button',{name:'この内容で投資を確定',exact:true}).click();
  await expect(page.locator('.finance-action').filter({hasText:'球場投資'})).toContainText('投資を保存できませんでした', {timeout:30000});
  expect(await saved(page)).toEqual(before);
  await page.evaluate(() => {Storage.prototype.setItem=window.__phase1eSetItem;});
  await page.getByRole('button',{name:'投資内容を確認',exact:true}).click();
  const confirm=page.getByRole('button',{name:'この内容で投資を確定',exact:true});
  await confirm.focus();await confirm.press('Enter');
  await expect(page.getByText('現在 Lv1 →', {exact:false})).toBeVisible({timeout:30000});
  const after=await saved(page);
  expect(after.level).toBe(1);expect(after.budget).toBe(before.budget-100000);expect(after.revision).toBe(before.revision+1);expect(after.costs).toHaveLength(1);
  expect(after.finance).toEqual(before.finance);expect(after.players).toEqual(before.players);expect(after.farm).toEqual(before.farm);
  await page.screenshot({path:info.outputPath(`finance-after-${width}.png`),fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(after);
  await finance(page,width);await expect(page.getByRole('table',{name:'年度別の正式予算'})).toBeVisible();
  expect(errors).toEqual([]);
});

for(const width of [360,390,1440]) test(`finance annual coach hire dismiss formal cost and cold reload ${width}px`,async({page},info)=>{
 test.setTimeout(120000);await page.setViewportSize({width,height:844});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await boot(page,true);const before=await saved(page);
 await mainNavigation(page,width<1024).getByRole('button',{name:/^編成/}).click();
 const panel=page.getByRole('region',{name:'正式コーチ契約',exact:true});await expect(panel).toBeVisible();
 await expect(panel).toHaveCSS('background-color','rgb(255, 255, 255)');
 await panel.locator('summary').filter({hasText:'コーチを雇う'}).click();
 const option=panel.locator('.card2').filter({hasText:'打撃コーチ Lv1'});
 await expect(option).toContainText('800万円');
 await page.screenshot({path:info.outputPath(`coach-before-${width}.png`),fullPage:true});
 await option.getByRole('button',{name:'採用内容を確認',exact:true}).click();
 await panel.getByRole('button',{name:'コーチの確認を閉じる',exact:true}).click();expect(await saved(page)).toEqual(before);
 await option.getByRole('button',{name:'採用内容を確認',exact:true}).click();
 const confirm=panel.getByRole('button',{name:'この内容でコーチ契約を確定',exact:true});await confirm.focus();await confirm.press('Enter');
 await expect(panel).toContainText('コーチ契約を保存しました',{timeout:30000});await expect(panel).toContainText('当年度の効果が有効');
 const hired=await saved(page);expect(hired.budget).toBe(before.budget-800);expect(hired.revision).toBe(before.revision+1);
 await expect(panel.locator('.card2').filter({hasText:'打撃コーチ Lv4'}).getByRole('button')).toBeDisabled();
 await page.screenshot({path:info.outputPath(`coach-hired-${width}.png`),fullPage:true});
 await page.reload();await expect(page.locator('.topbar')).toBeVisible();expect(await saved(page)).toEqual(hired);
 await mainNavigation(page,width<1024).getByRole('button',{name:/^編成/}).click();
 await panel.getByRole('button',{name:'解任内容を確認',exact:true}).click();
 await expect(panel.getByRole('region',{name:'コーチ契約の確認',exact:true})).toContainText('解任しても残枠は増えません');
 await panel.getByRole('button',{name:'この内容でコーチ契約を確定',exact:true}).click();
 await expect(panel).toContainText('解任済み',{timeout:30000});const fired=await saved(page);expect(fired.budget).toBe(hired.budget);
 const staff=await page.evaluate(async()=>{const{loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame(),t=w.teams.find(t=>t.id===w.myId);return{contracts:w.contractEconomy.staffContracts,coaches:t.coaches};});
 expect(staff.contracts).toHaveLength(1);expect(staff.contracts[0].annualSalaryManYen).toBe(800);expect(staff.contracts[0].endedBy).toBeTruthy();expect(staff.coaches).toEqual([]);
 await page.screenshot({path:info.outputPath(`coach-dismissed-${width}.png`),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);expect(errors).toEqual([]);
});
