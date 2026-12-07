import { registerSeasonProgressProtocolCases } from './helpers/season-progress-protocol-cases';
import {registerGrowthAppCases} from './helpers/growth-app-cases';
import {registerGrowthDesignCases} from './helpers/growth-design-cases';
import {registerPlanningAppCases} from './helpers/planning-app-cases';
import {registerPlanningDesignCases} from './helpers/planning-design-cases';
import {registerFaMarketCases} from './helpers/fa-market-cases';
import { test, expect } from '@playwright/test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import { startNewGame, mainNavigation, openBatch, runBatch, runSingle, startSingle, saveHub, waitSaveIdle, readSave, reloadAndLoad, progressSignature, loadFixture } from './helpers/progression';

// Preserve the emergency-coverage scenarios independently of new-game roster calibration.
const injuryTeams=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/injury-rosters-122d02b-seed1.json.gz',import.meta.url))));

registerSeasonProgressProtocolCases();
registerGrowthAppCases();
registerGrowthDesignCases();
registerPlanningDesignCases();
registerPlanningAppCases();
registerFaMarketCases();

// Measured E1 includes real detailed Worker simulation and multiple IDB loads.
test.setTimeout(60_000);
let errors = [], expectedConsoleErrors = [];
test.beforeEach(async ({ page }, testInfo) => { errors = []; expectedConsoleErrors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', msg => { if (msg.type() === 'error' && /runSingleDaySimulation failed|runBatchGames failed|Save failed|Auto save failed|年度更新処理に失敗/.test(msg.text())) {
  if (testInfo.annotations.some(a => a.type === 'expected-console-error' && a.description === msg.text())) expectedConsoleErrors.push(msg.text());
  else errors.push(msg.text());
 } }); });
test.afterEach(async ({}, testInfo) => { expect(errors, 'Unhandled page exceptions').toEqual([]);
 for (const annotation of testInfo.annotations.filter(a => a.type === 'expected-console-error')) expect(expectedConsoleErrors, 'Injected failure must reach the real save implementation').toContain(annotation.description);
});

for(const width of [360,390,1440])test(`F04 farm historical rankings, retired detail and persisted awards at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:width===360?800:width===390?844:900});await page.goto('/');
 const fixture=JSON.parse(gunzipSync(readFileSync(new URL('./fixtures/new-game.json.gz',import.meta.url))));
 const expected=await page.evaluate(async s=>{
  const {createFarmCompetition,applyFarmRound}=await import('/baseball-manager/src/engine/farmRecords.js');
  const {simulateFarmRound}=await import('/baseball-manager/src/engine/farmGame.js');
  const {selectFarmUsage}=await import('/baseball-manager/src/engine/farmSelectors.js');
  const {advanceFarmYear}=await import('/baseball-manager/src/engine/farmMigration.js');
  const {generateSeasonSchedule}=await import('/baseball-manager/src/engine/scheduleGen.js');
  const {calcMeasuredFarmAwards,selectFarmRanking}=await import('/baseball-manager/src/engine/farmRankings.js');
  const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');
  let c=createFarmCompetition({teams:s.teams,saveId:s.saveId,year:s.year});
  for(let round=1;round<=143;round++)c=applyFarmRound(c,simulateFarmRound({teams:s.teams,saveId:s.saveId,year:s.year,round,usage:selectFarmUsage(c)}),s.teams);
  s.teams=s.teams.map(t=>({...t,wins:0,losses:0,draws:143}));s.gameDay=144;s.farmCompetition=c;s.farmCompetitionVersion=1;s.schedule=generateSeasonSchedule(s.year,s.teams);
  const awards=calcMeasuredFarmAwards(c,s.year);s.seasonHistory={...s.seasonHistory,awards:[{year:s.year,farmAwards:awards}]};
  const row=selectFarmRanking(s,{league:'セ',metric:'PA'}).rows[0];
  const nextTeams=s.teams.map(t=>({...t,wins:0,losses:0,draws:0,players:t.players.filter(p=>p.id!==row.playerId),farm:t.farm.filter(p=>p.id!==row.playerId)}));
  const next=advanceFarmYear(s,{year:s.year+1,teams:nextTeams,nextSchedule:generateSeasonSchedule(s.year+1,nextTeams)});
  next.farmCompetition=applyFarmRound(next.farmCompetition,simulateFarmRound({teams:nextTeams,saveId:next.saveId,year:next.year,round:1}),nextTeams);
  next.teams=nextTeams.map(t=>({...t,draws:1}));next.gameDay=2;
  if(!(await saveGame(next)).ok)throw new Error('farm historical fixture save failed');
  return {year:s.year,retiredName:row.name,playerId:row.playerId,PA:row.stats.PA,awards};
 },fixture);
 await reloadAndLoad(page);await mainNavigation(page,width<768).getByRole('button',{name:'成績',exact:true}).click();
 await page.getByRole('tab',{name:'二軍',exact:true}).click();
 await page.getByLabel('二軍リーグ').selectOption('パ');
 await page.locator('section[aria-label="二軍ランキング"] summary').filter({hasText:'球団別の実施状況'}).click();
 await page.locator('section[aria-label="二軍ランキング"] summary').filter({hasText:'未実施理由'}).click();
 await expect(page.getByRole('region',{name:'二軍ランキング',exact:true})).toContainText('捕手不足');
 await page.getByLabel('二軍リーグ').selectOption('セ');
 await page.getByLabel('二軍年度').selectOption(String(expected.year));
 await page.getByLabel('二軍順位指標').selectOption('PA');
 const region=page.getByRole('region',{name:'二軍ランキング',exact:true});
 await expect(region).toContainText('過年度の未実施理由は未記録');
 await region.getByRole('button',{name:expected.retiredName,exact:true}).first().click();
 const detail=page.getByRole('region',{name:'二軍記録詳細'});await expect(detail).toContainText(`${expected.PA}打席`);
 await expect(region).toContainText('年間表彰');await expect(region).not.toContainText('規定確定後');
 await detail.getByRole('button',{name:'記録詳細を閉じる'}).click();
 await page.getByLabel('二軍リーグ').selectOption('パ');await region.getByRole('tab',{name:'投球',exact:true}).click();
 await expect(region).toContainText('投球回');
 const restored=await saveHub(page);expect(restored.seasonHistory.awards[0].farmAwards).toEqual(expected.awards);
 expect(restored.seasonHistory.farmArchives[0].players.some(p=>p.playerId===expected.playerId)).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath(`farm-f04-${width}.png`),fullPage:true});
});

test('E1 new game, five games, persisted reload, one more game', async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === 'mobile-webkit';
  await startNewGame(page);
  expect(await page.evaluate(async () => {
    const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
    return (await loadGame()).contractEconomy;
  })).toBeUndefined();
  const initial = progressSignature(await saveHub(page, { progressOnly: true }));
  await expect(page.locator('.topbar')).toContainText('残り143試合');
  if (mobile) await mainNavigation(page, true).getByRole('button', { name: '日程', exact: true }).click();
  if (mobile) await mainNavigation(page, true).getByRole('button', { name: 'ホーム', exact: true }).click();
  await runBatch(page, mobile);
  const saved = await saveHub(page, { progressOnly: true }), before = progressSignature(saved);
  expect(before.played - initial.played).toBe(5);
  expect(before.gameDay).toBe(initial.gameDay + 5);
  await expect(page.locator('.topbar')).toContainText('残り138試合');
  await reloadAndLoad(page);
  await expect(page.locator('.topbar')).toContainText('残り138試合');
  expect(progressSignature(await saveHub(page, { progressOnly: true, playerId: before.player.id }), before.player.id)).toEqual(before);
  await runSingle(page, mobile);
  const after = progressSignature(await saveHub(page, { progressOnly: true, playerId: before.player.id }), before.player.id);
  expect(after.played).toBe(before.played + 1);
  expect(after.gameDay).toBe(before.gameDay + 1);
  await expect(page.locator('.topbar')).toContainText('残り137試合');
  expect(await page.evaluate(async () => {
    const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
    return (await loadGame()).contractEconomy;
  })).toBeUndefined();
});

test('E2 final regular game in batch saves its dated plan before an immediate reload', async ({ page }) => {
  const mobile = page.viewportSize().width < 768;
  await loadFixture(page, 'late');
  const initial = await readSave(page), before = progressSignature(initial);
  const press = page.getByRole('dialog', { name: '記者会見', exact: true });
  await expect(press).toBeVisible();
  await press.getByRole('button').filter({ hasNotText: '回答する' }).nth(0).click();
  await press.getByRole('button', { name: '回答する', exact: true }).click();
  await expect(press).toHaveCount(0);
  await waitSaveIdle(page);
  // Inspect the FIRST publication, so a later 750ms autosave cannot mask a
  // missing plan in the batch's own completed save. Storage remains real.
  await page.evaluate(async () => {
    const { readRootBody, decodeRootJson } = await import('/baseball-manager/src/engine/saveRootBodies.js');
    const original = Storage.prototype.setItem;
    window.batchPublishedRoots = [];
    Storage.prototype.setItem = function(key, value) {
      original.call(this, key, value);
      if (key === 'baseball_manager_v1') window.batchPublishedRoots.push((async () => {
        const body = await readRootBody(value);
        return JSON.parse(await decodeRootJson(body) ?? body);
      })());
    };
  });
  const panel = await openBatch(page, mobile);
  await panel.getByLabel('まとめて進める試合数').selectOption('1');
  await panel.getByRole('button', { name: 'まとめてシム', exact: true }).click();
  await expect(page.getByRole('heading', { name: `${before.year}年 ポストシーズン`, exact: true })).toBeVisible();
  await waitSaveIdle(page);
  const first = await page.evaluate(async () => (await Promise.all(window.batchPublishedRoots)).find(s => s.gameDay === 144));
  expect(first?.offseasonPlan).toMatchObject({ stage: 'postseason', resumeScreen: 'playoff' });
  const saved = await readSave(page);
  expect(first.offseasonPlan).toEqual(saved.offseasonPlan);
  expect(progressSignature(saved).played).toBe(143);
  expect(Object.keys(saved.gameResultsMap)).toHaveLength(143);
  expect(saved.gameResultsMap).toMatchObject(initial.gameResultsMap);
  expect(saved.allTeamResultsMap).toMatchObject(initial.allTeamResultsMap);
  expect(saved.gameResultsMap[143]).toBeDefined();
  const date = saved.schedule[143].date;
  expect(saved.offseasonPlan.playoff.calendar.regularSeasonEndDate).toBe(
    `${before.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`);
  const start = new Date(`${saved.offseasonPlan.playoff.calendar.regularSeasonEndDate}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() + 2);
  expect(saved.offseasonPlan.playoff.cs1_se.startDate).toBe(start.toISOString().slice(0, 10));
  await reloadAndLoad(page);
  await expect(page.getByRole('heading', { name: `${before.year}年 ポストシーズン`, exact: true })).toBeVisible();
  const restored = await readSave(page);
  expect(restored.offseasonPlan).toEqual(saved.offseasonPlan);
  expect(restored.schedule).toEqual(saved.schedule);
  expect(restored.teams).toEqual(saved.teams);
  expect(restored.gameResultsMap).toEqual(saved.gameResultsMap);
  expect(restored.allTeamResultsMap).toEqual(saved.allTeamResultsMap);
});

test('E2 final regular game, postseason save/reload, offseason and next year', async ({ page }) => {
  test.setTimeout(120_000); // Full annual lifecycle includes real simulation, storage and lazy screens.
  const mobile = page.viewportSize().width < 768;
  await loadFixture(page, 'late');
  const before = progressSignature(await readSave(page));
  const press = page.getByRole('dialog', { name: '記者会見', exact: true });
  await expect(press).toBeVisible();
  // Choose the first offered answer deliberately, within this modal.
  const choices = press.getByRole('button').filter({ hasNotText: '回答する' });
  await choices.nth(0).click();
  await press.getByRole('button', { name: '回答する', exact: true }).click();
  await expect(press).toHaveCount(0);
  await expect(page.locator('.topbar')).toContainText('残り1試合');
  await startSingle(page, mobile);
  await page.getByRole('button', { name: /オートシムモード/ }).click();
  await expect(page.getByRole('heading', { name: `${before.year}年 ポストシーズン`, exact:true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'まとめてシム', exact:true })).toHaveCount(0);
  await page.getByRole('button', { name: '次の1試合を進める', exact:true }).click();
  await expect(page.getByRole('status')).toBeVisible();
  await waitSaveIdle(page);
  await page.getByRole('button', { name: '進行を保存', exact:true }).click();
  await waitSaveIdle(page);
  const during = await readSave(page);
  expect(Object.values(during.offseasonPlan?.playoff ?? {}).reduce((n,s) => n + (s?.games?.length ?? 0),0)).toBe(1);
  const finalDate = during.schedule[143].date;
  expect(during.offseasonPlan.playoff.calendar).toEqual({ version: 1,
    regularSeasonEndDate: `${before.year}-${String(finalDate.month).padStart(2, '0')}-${String(finalDate.day).padStart(2, '0')}` });
  expect(during.offseasonPlan.playoff.cs1_se.games[0].date).toBe(during.offseasonPlan.playoff.cs1_se.startDate);
  expect(progressSignature(during).played).toBe(143);
  const series = await page.locator('.playoff-series[data-active="true"]').innerText();
  await reloadAndLoad(page);
  await expect(page.locator('.playoff-series[data-active="true"]')).toHaveText(series, { useInnerText: true });
  expect((await readSave(page)).offseasonPlan.playoff).toEqual(during.offseasonPlan.playoff);
  await page.getByRole('button', { name: '編成を見直す', exact:true }).click();
  await expect(page.locator('.topbar')).toContainText('残り0試合');
  await expect(page.getByRole('button', { name: 'まとめてシム', exact:true })).toHaveCount(0);
  await page.getByRole('button', { name: 'ポストシーズンに戻る', exact:true }).click();
  await page.getByRole('button', { name: '残り全試合をまとめてシム', exact:true }).click();
  await expect(page.getByRole('button', { name: '引退・シーズン終了後の手続きへ', exact:true })).toBeVisible();
  await waitSaveIdle(page);
  await page.getByRole('button', { name: '進行を保存', exact:true }).click();
  await waitSaveIdle(page);
  const closed = await readSave(page);
  expect(await page.evaluate(async s => {
    const { postseasonClosingDate } = await import('/baseball-manager/src/engine/playoff.js');
    return postseasonClosingDate(s.offseasonPlan.playoff, { year: s.year, schedule: s.schedule });
  }, closed)).toBe(closed.offseasonPlan.playoff.jpSeries.games.at(-1).date);
  await page.getByRole('button', { name: '引退・シーズン終了後の手続きへ', exact:true }).click();
  // Every required choice is made through normal UI, including real retirement
  // candidates, contract renewal, the draft and spring training.
  const retire = page.getByRole('button', { name: '引退を受け入れる', exact:true });
  while (await retire.count()) await retire.nth(0).click();
  await page.getByRole('button', { name: '引退結果を確認して次へ', exact:true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '確定して国内FA補強へ', exact:true }).click();
  await page.getByRole('button', { name: '交渉・補強を始める', exact:true }).click();
  await page.getByRole('button', { name: '結果確認', exact:true }).click();
  await page.getByRole('button', { name: '編成終了の最終確認', exact:true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '確認して確定する', exact:true }).click();
  await page.getByRole('button', { name: 'ドラフトへ進む', exact:true }).click();
  await page.getByRole('button', { name: /ドラフト会議を開始する/ }).click();
  await page.getByRole('button', { name: /全ドラフト自動処理/ }).click();
  await page.getByRole('button', { name: /結果レビューへ/ }).click();
  await page.getByRole('button', { name: new RegExp(`${before.year + 1}年シーズン開幕`) }).click();
  await page.getByRole('button', { name: /キャンプ終了・開幕へ/ }).click();
  await page.getByRole('button', { name: /開幕！/ }).click();
  await expect(page.locator('.topbar')).toContainText(`${before.year + 1}年`);
  await expect(page.locator('.topbar')).toContainText('残り143試合');
  const next = await saveHub(page), nextProgress = progressSignature(next);
  expect(nextProgress).toMatchObject({year:before.year+1,gameDay:1,wins:0,losses:0,draws:0});
  expect(next.seasonHistory.championships.some(c => c.year === before.year)).toBe(true);
  const career = await page.evaluate(async ({id,saveId}) => (await import('/baseball-manager/src/engine/saveload.js')).loadPlayerCareerLogById(id,saveId), {id:before.player.id,saveId:next.saveId});
  const previousCareer = career.find(entry => entry.year === before.year && entry.teamId === before.myId);
  expect(previousCareer).toBeDefined();
  const regularStats = progressSignature(during, before.player.id).player.stats;
  for (const [key, value] of Object.entries(previousCareer.stats)) expect(value, `previous ${key}`).toBe(regularStats[key] ?? 0);
  const previousStandings = next.seasonHistory.standingsHistory.find(entry => entry.year === before.year);
  const previousTeam = [...previousStandings.central, ...previousStandings.pacific].find(team => team.id === before.myId);
  expect(previousTeam.wins + previousTeam.losses + previousTeam.draws).toBe(143);
  expect(next.scheduleArchive.at(-1).year).toBe(before.year);
  expect(Object.keys(next.scheduleArchive.at(-1).gameResultsMap)).toHaveLength(143);
  expect(next.gameResultsMap).toEqual({}); expect(next.recentResults).toEqual([]);
  expect(next.allStarDone).toBe(false); expect(next.lastPressDay).toBe(0);
  await reloadAndLoad(page);
  const reopened = await saveHub(page);
  expect(reopened.scheduleArchive).toEqual(next.scheduleArchive);
  expect(progressSignature(reopened)).toEqual(nextProgress);
  await runSingle(page, mobile);
  expect(progressSignature(await saveHub(page)).played).toBe(1);
});

for (const corrupt of ['date', 'missing-source']) test(`E2 final regular game rejects corrupt postseason ${corrupt} before hydration`, async ({ page }) => {
  await loadFixture(page, 'draw-complete', { resume: false });
  const raw = await page.evaluate(async corrupt => {
    const { loadGame, saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    const { initPlayoff } = await import('/baseball-manager/src/engine/playoff.js');
    const { readRootBody, prepareRootBody } = await import('/baseball-manager/src/engine/saveRootBodies.js');
    const s = await loadGame();
    s.offseasonPlan.playoff = initPlayoff(s.teams, { year: s.year, schedule: s.schedule });
    if (!(await saveGame(s, { skipCompression: true })).ok) throw new Error('dated save setup failed');
    const key = 'baseball_manager_v1';
    const root = JSON.parse(await readRootBody(localStorage.getItem(key)));
    if (corrupt === 'date') root.offseasonPlan.playoff.cs1_se.startDate = `${root.year}-01-01`;
    else delete root.schedule;
    const raw = await prepareRootBody(JSON.stringify(root));
    localStorage.setItem(key, raw);
    localStorage.removeItem(`${key}_bk1`); localStorage.removeItem(`${key}_bk2`);
    return raw;
  }, corrupt);
  await page.reload();
  await page.getByRole('button', { name: '続きから', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('復旧できませんでした');
  await expect(page.getByRole('button', { name: '続きから', exact: true })).toBeEnabled();
  await expect(page.getByRole('heading', { name: /ポストシーズン/ })).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('baseball_manager_v1'))).toBe(raw);
});

test('E2 draw-inclusive completed fixture cannot start regular games', async ({ page }) => {
  await loadFixture(page, 'draw-complete');
  await page.getByRole('button', { name: '編成を見直す', exact:true }).click();
  await expect(page.locator('.topbar')).toContainText('残り0試合');
  const before = progressSignature(await readSave(page));
  expect(before.played).toBe(143); expect(before.draws).toBe(1);
  await mainNavigation(page, false).getByRole('button', { name: 'ホーム',exact:true }).click();
  await expect(page.locator('.desktop-dashboard').getByRole('button', { name: '試合へ進む',exact:true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'まとめてシム',exact:true })).toHaveCount(0);
  expect(progressSignature(await saveHub(page))).toEqual(before);
});

test('E3 invalid lineup, useful guidance, UI repair, one game', async ({ page }) => {
  await loadFixture(page, 'invalid-lineup');
  const before = progressSignature(await readSave(page));
  await startSingle(page, false);
  await expect(page.getByText(/先発メンバーが不足しています/)).toBeVisible();
  await expect(page.locator('.topbar')).toContainText('第1戦');
  await expect(page.locator('.topbar')).toContainText('残り143試合');
  await expect(page.locator('.topbar')).toContainText('0勝0敗0分');
  expect(progressSignature(await readSave(page))).toEqual(before);
  await page.getByRole('button', { name: 'ロスターへ', exact:true }).click();
  await page.locator('details.roster-full-settings > summary').click();
  await page.locator('details.roster-full-settings').getByRole('button', { name: '自動編成', exact:true }).click();
  await mainNavigation(page, false).getByRole('button', { name: 'ホーム',exact:true }).click();
  await runSingle(page, false);
  await expect(page.getByText(/先発メンバーが不足しています/)).toHaveCount(0);
  const after = progressSignature(await saveHub(page));
  expect(after.played).toBe(before.played+1); expect(after.gameDay).toBe(before.gameDay+1);
});

test('E6 scheduled CPU catcher allocation, farm records and persisted reload', async ({ page }) => {
  await loadFixture(page, 'new');
  const state = await readSave(page);
  await page.evaluate(async state => {
    const { createInitialTeams } = await import('/baseball-manager/src/engine/bootstrapTeams.js');
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    const random = Math.random;
    let seed = 4;
    try {
      Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
      state.teams = createInitialTeams();
    } finally { Math.random = random; }
    state.myId = 4;
    // Exercise the real scheduled CPU roster pass on the next day.
    state.teams.forEach(t => { t.managementMeta = { ...t.managementMeta, lastRosterDay: -14 }; });
    if (!(await saveGame(state)).ok) throw new Error('daily catcher fixture save failed');
  }, state);
  await reloadAndLoad(page);
  await runBatch(page, false);
  const saved = await saveHub(page);
  const cpu = saved.teams.find(t => t.id === 0);
  expect(cpu.managementMeta.lastRosterDay).toBeGreaterThanOrEqual(1);
  const firstCard = saved.farmCompetition.cards.find(c => c.round === 1 && (c.homeId === 0 || c.awayId === 0));
  expect(firstCard.status).toBe('played');
  const allHealthy = [...cpu.players, ...cpu.farm].filter(p => !p.isPitcher && p.pos === '捕手'
    && !p.育成 && !p.isIkusei && !(p.injuryDaysLeft > 0));
  if (allHealthy.length >= 4) {
    expect(cpu.players.filter(p => allHealthy.some(c => c.id === p.id)).length).toBeGreaterThanOrEqual(3);
    expect(cpu.farm.some(p => allHealthy.some(c => c.id === p.id))).toBe(true);
  } else if (allHealthy.length >= 3) {
    expect(cpu.players.filter(p => allHealthy.some(c => c.id === p.id)).length).toBeGreaterThanOrEqual(2);
    expect(cpu.farm.some(p => allHealthy.some(c => c.id === p.id))).toBe(true);
  }
  await reloadAndLoad(page);
  const reopened = await saveHub(page);
  expect(reopened.teams.find(t => t.id === 0)).toEqual(cpu);
  expect(reopened.farmCompetition).toEqual(saved.farmCompetition);
});

test('E5 multiple short injuries, farm coverage, persisted reload and next game', async ({ page }) => {
  await loadFixture(page, 'new');
  const state = await readSave(page);
  const expected = await page.evaluate(async ({state,teams}) => {
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    state.teams = teams;
    state.myId = 4;
    const team = state.teams.find(t => t.id === state.myId);
    const injured = team.players.filter(p => ['遊撃手', '二塁手'].includes(team.fieldingNoDh[p.id]));
    injured.forEach(p => { p.injuryDaysLeft = 10; p.injury = '軽微'; });
    if (!(await saveGame(state)).ok) throw new Error('multiple injury fixture save failed');
    return { injured: injured.map(p => p.id), farmIds: team.farm.map(p => p.id) };
  }, {state,teams:injuryTeams});
  await reloadAndLoad(page);
  await runBatch(page, false);
  const saved = await saveHub(page);
  const team = saved.teams.find(t => t.id === saved.myId);
  expect(progressSignature(saved).played).toBe(5);
  expect(team.lineupNoDh).toHaveLength(8);
  expect(team.lineupNoDh.some(id => expected.farmIds.includes(id))).toBe(true);
  expect(team.lineupNoDh.some(id => expected.injured.includes(id))).toBe(false);
  await reloadAndLoad(page);
  const reopened = await saveHub(page);
  const resumed = reopened.teams.find(t => t.id === reopened.myId);
  expect(resumed.lineupNoDh).toEqual(team.lineupNoDh);
  expect(resumed.fieldingNoDh).toEqual(team.fieldingNoDh);
  await runSingle(page, false);
  const next = await saveHub(page);
  expect(progressSignature(next).played).toBe(6);
});

test('E4 shortstop injury, emergency fielding moves, batch and persisted reload', async ({ page }) => {
  await loadFixture(page, 'new');
  const fixture = await readSave(page);
  const expected = await page.evaluate(async ({state,teams}) => {
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    state.teams = teams;
    state.myId = 4;
    const team = state.teams.find(t => t.id === state.myId);
    const shortstop = team.players.find(p => team.fieldingNoDh[p.id] === '遊撃手');
    const second = team.players.find(p => team.fieldingNoDh[p.id] === '二塁手');
    shortstop.injuryDaysLeft = 10;
    shortstop.injury = '軽微';
    const result = await saveGame(state);
    if (!result.ok) throw new Error('injury fixture save failed');
    return { shortstop: shortstop.id, second: second.id,
      retainedOrder: team.lineupNoDh.filter(id => id !== shortstop.id), rotation: team.rotation,
      starter: team.rotation[team.rotIdx % team.rotation.length],
      injuryHistories: Object.fromEntries([...team.players,...team.farm].map(p=>[p.id,JSON.stringify(p.injuryHistory || [])])) };
  }, {state:fixture,teams:injuryTeams});
  await reloadAndLoad(page);
  await runBatch(page, false);
  const saved = await saveHub(page);
  const team = saved.teams.find(t => t.id === saved.myId);
  expect(progressSignature(saved).played).toBe(5);
  expect(team.lineupNoDh).toHaveLength(8);
  expect(team.lineupNoDh).not.toContain(expected.shortstop);
  // The first game starts before any new post-game injuries. Check its exact
  // batting order and starter rather than assuming five random games stay healthy.
  const firstLog = saved.gameResultsMap[1].log;
  const batting = firstLog.filter(e => e.scorer && e.batId && !e.isStolenBase && e.result !== 'change');
  const pitching = firstLog.filter(e => !e.scorer && e.pitcherId && !e.isStolenBase && e.result !== 'change');
  expect(batting.slice(0, 7).map(e => e.batId)).toEqual(expected.retainedOrder);
  expect(new Set(batting.slice(0, 8).map(e => e.batId)).size).toBe(8);
  expect(pitching[0].pitcherId).toBe(expected.starter);
  // Further random injuries can legitimately reassign a healthy outfielder when
  // covering an injured infielder. Preserve the exact single-injury expectation
  // only while its premise holds; always validate the resulting active lineup.
  const additionalInjuries = [...team.players,...team.farm].filter(p =>
    JSON.stringify(p.injuryHistory || []) !== expected.injuryHistories[p.id]);
  const validation = await page.evaluate(async team => {
    const {validateLineup,validateTeamRoster}=await import('/baseball-manager/src/engine/rosterAutomation.js');
    return {lineup:validateLineup(team,false),roster:validateTeamRoster(team)};
  },team);
  expect(validation.lineup.errors).toEqual([]);
  expect(validation.roster.valid).toBe(true);
  const healthy = new Set(team.players.filter(p => !(p.injuryDaysLeft > 0)).map(p => p.id));
  if (!additionalInjuries.some(p => !p.isPitcher)) {
    const retainedHealthy = expected.retainedOrder.filter(id => healthy.has(id));
    expect(team.lineupNoDh.filter(id => retainedHealthy.includes(id))).toEqual(retainedHealthy);
    if (healthy.has(expected.second)) expect(team.fieldingNoDh[expected.second]).toBe('遊撃手');
  }
  if (!additionalInjuries.some(p => p.isPitcher)) {
    const healthyRotation = expected.rotation.filter(id => healthy.has(id));
    expect(team.rotation.filter(id => healthyRotation.includes(id))).toEqual(healthyRotation);
  }
  await reloadAndLoad(page);
  const reopened = await saveHub(page);
  expect(progressSignature(reopened)).toEqual(progressSignature(saved));
  const resumed = reopened.teams.find(t => t.id === reopened.myId);
  expect(resumed.lineupNoDh).toEqual(team.lineupNoDh);
  expect(resumed.fieldingNoDh).toEqual(team.fieldingNoDh);
});

for (const width of [360,390,1440]) test(`F03 farm records survive progress/reload and render at ${width}px`,async({page},testInfo)=>{
 await page.setViewportSize({width,height:900});const mobile=width<768;
 await loadFixture(page,'legacy');
 await runBatch(page,mobile,5);const after=await saveHub(page);
 expect(after.farmCompetition.nextRound).toBe(6);expect(after.farmCompetition.cards).toHaveLength(30);
 expect(after.farmCompetition.source).toBe('migrated');
 await reloadAndLoad(page);const restored=await saveHub(page);expect(restored.farmCompetition).toEqual(after.farmCompetition);
 await runSingle(page,mobile);const next=await saveHub(page);expect(next.farmCompetition.nextRound).toBe(7);expect(next.farmCompetition.cards).toHaveLength(36);
 await mainNavigation(page,mobile).getByRole('button',{name:/編成/}).click();
 if(!mobile)await page.locator('.roster-full-settings > summary').click();
 await (mobile?page.locator('.mobile-roster'):page.locator('.roster-full-settings .detail-roster-toolbar')).getByRole('button',{name:/二軍/}).click();
 await expect(page.getByText(/二軍実測（簡易試合モデル）/)).toBeVisible();
 const team=next.teams.find(t=>t.id===next.myId),p=team.farm[0];
 await page.getByText(p.name,{exact:true}).first().click();
 const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();
 await dialog.getByRole('tab',{name:'今季成績',exact:true}).click();
 await expect(dialog.getByRole('region',{name:'二軍成績'})).toContainText('二軍実測');
 await expect(dialog.getByRole('region',{name:'二軍成績'})).toContainText('球団間合計');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath(`farm-${width}.png`),fullPage:true});
 await dialog.getByRole('button',{name:'選手詳細を閉じる'}).click();
});

// UI-01B shares the existing CI progression gate without a duplicate spec.
import { registerHomeCases } from './helpers/ui-home-cases';
import { registerRenewalDesignCases } from './helpers/renewal-design-cases';
import { registerRenewalAppCases } from './helpers/renewal-app-cases';
registerRenewalDesignCases();
registerRenewalAppCases();
registerHomeCases({ consumeExpectedError(message) {
  const index = errors.indexOf(message);
  expect(index, 'Intentional storage fault must emit its exact expected diagnostic').toBeGreaterThanOrEqual(0);
  errors.splice(index, 1); // Any additional/unexpected error still fails the existing afterEach.
} });
