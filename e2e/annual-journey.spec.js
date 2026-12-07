import { test, expect } from '@playwright/test';
import { loadFixture, startNewGame, runSingle, saveHub, reloadAndLoad, readSave, waitSaveIdle } from './helpers/progression';
import { annualSnapshot, progressAnnualBatch, finishAnnualOffseason, prepareAnnualOpeningRoster } from './helpers/annual-journey';

test('annual journey market explains competition-held replies without a no-op confirmation after cold reload', async ({ page }, testInfo) => {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
    status: 200, contentType: 'text/css', body: '/* offline progression test */',
  }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  const saved = await page.evaluate(async () => {
    const { acquisitionFixture, acquisitionClock } = await import('/baseball-manager/src/engine/__tests__/fixtures/acquisitionWorld.js');
    const { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer } = await import('/baseball-manager/src/engine/acquisitionDecisions.js');
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    let w = acquisitionFixture({ phase: 'offseason', date: '2026-12-01' });
    const human = reduceAcquisitionRequest(w, acquisitionRequest(w, { type: 'offer', playerId: 'free', salary: 10000, years: 1 }));
    if (!human.ok) throw Error(human.error);
    w = acquisitionClock(human.world, '2026-12-01', 2);
    const cpu = reduceCpuAcquisitionOffer(w, acquisitionRequest(w, { type: 'offer', teamId: 1, playerId: 'free', salary: 12000, years: 3 }));
    if (!cpu.ok) throw Error(cpu.error);
    w = acquisitionClock(cpu.world, '2026-12-01', human.world.contractEconomy.decisions[0].dueTurn);
    if (!(await saveGame(w)).ok) throw Error('held competition save failed');
    return w.contractEconomy.decisions;
  });
  expect(saved[1].dueTurn).toBeGreaterThan(saved[0].dueTurn);
  const mount = () => page.evaluate(async () => {
    const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
    const { mountAcquisitionView } = await import('/baseball-manager/tests/helpers/acquisition-hook-harness.jsx');
    window.competitionHarness = mountAcquisitionView(await loadGame(), { offseason: true });
  });
  await mount();
  await page.getByRole('button', { name: '市場選手の交渉を確認', exact: true }).click();
  const detail = page.getByRole('region', { name: '選んだ候補の提示条件', exact: true });
  for (const [width, height] of [[360, 800], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(detail).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await testInfo.attach(`cpu-market-held-${width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  }
  await expect(detail).toContainText('他球団の提示を含めて検討中');
  await expect(detail).toContainText(`当初の回答予定：オフ第${saved[0].dueTurn}ターン`);
  await expect(detail).toContainText('オフのターンを進める');
  await expect(detail).not.toContainText('1.20億円');
  await expect(detail.getByRole('spinbutton', { name: '提示年俸（万円）', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '届いた回答を確認する', exact: true })).toHaveCount(0);
  expect((await readSave(page)).contractEconomy.decisions).toEqual(saved);
  await page.reload(); await mount();
  await page.getByRole('button', { name: '市場選手の交渉を確認', exact: true }).click();
  await expect(detail).toContainText('他球団の提示を含めて検討中');
  expect((await readSave(page)).contractEconomy.decisions).toEqual(saved);
  const result = await page.evaluate(async () => {
    const { offseasonTurnRequest } = await import('/baseball-manager/src/engine/economyDecisions.js');
    const gs = window.competitionHarness.current();
    return gs.commitOffseasonTurnRequest(offseasonTurnRequest(gs), gs.getProgressSessionToken());
  });
  expect(result.ok).toBe(true);
  await waitSaveIdle(page);
  await expect(detail).toContainText('獲得競争で敗北');
  const resolved = (await readSave(page)).contractEconomy;
  expect(resolved.decisions.map(d => d.status)).toEqual(['lost', 'accepted']);
  expect(resolved.decisions.map(d => d.dueTurn)).toEqual(saved.map(d => d.dueTurn));
  expect(resolved.engine.spending.reservations).toHaveLength(0);
  expect(errors).toEqual([]);
});

test('annual journey internal CPU market competition keeps the losing human offer after UI turns and cold reload', async ({ page }, testInfo) => {
  // This synthetic internal fixture uses the existing real views/hooks/storage.
  // Annual App resume remains gated off; real generated annual CLI runs are a
  // separate acceptance check and do not use this two-club fixture.
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
    status: 200, contentType: 'text/css', body: '/* offline progression test */',
  }));
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const mount = async (view, seed = false) => page.evaluate(async ({ view, seed }) => {
    const { saveGame, loadGame } = await import('/baseball-manager/src/engine/saveload.js');
    if (seed) {
      const { acquisitionFixture } = await import('/baseball-manager/src/engine/__tests__/fixtures/acquisitionWorld.js');
      const { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer } = await import('/baseball-manager/src/engine/acquisitionDecisions.js');
      const world = acquisitionFixture({ phase: 'offseason', date: '2026-12-01' });
      const offered = reduceCpuAcquisitionOffer(world, acquisitionRequest(world,
        { type: 'offer', teamId: 1, playerId: 'free', salary: 10000, years: 3 }));
      if (!offered.ok) throw Error(offered.error);
      const human = reduceAcquisitionRequest(offered.world, acquisitionRequest(offered.world,
        { type: 'offer', playerId: 'free', salary: 10000, years: 1 }));
      if (!human.ok) throw Error(human.error);
      if (!(await saveGame(human.world)).ok) throw Error('CPU competition fixture save failed');
    }
    const world = await loadGame();
    if (view === 'market') {
      const { mountAcquisitionView } = await import('/baseball-manager/tests/helpers/acquisition-hook-harness.jsx');
      window.competitionHarness = mountAcquisitionView(world, { offseason: true });
    } else {
      const { mountRenewalView } = await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
      window.competitionHarness = mountRenewalView(world);
    }
  }, { view, seed });
  await page.goto('/');
  await mount('contracts', true);
  await waitSaveIdle(page);
  const pending = (await readSave(page)).contractEconomy.decisions;
  expect(pending.map(d => [d.kind, d.teamId, d.status, d.request.action.salary, d.request.action.years])).toEqual([
    ['cpu-acquisition', 1, 'pending', 10000, 3], ['human-acquisition', 0, 'pending', 10000, 1],
  ]);
  expect(pending.every(d => d.willAccept)).toBe(true);
  expect(pending[0].score).toBeGreaterThan(pending[1].score);
  const dueTurn = Math.max(...pending.map(d => d.dueTurn));

  const turnPanel = page.getByRole('region', { name: 'オフシーズンのターン進行', exact: true });
  for (let turn = 1; turn <= dueTurn; turn++) {
    await turnPanel.getByRole('button', { name: 'オフシーズンを1ターン進める', exact: true }).click();
    await expect(turnPanel.locator('strong')).toHaveText(`オフ第${turn}ターン`);
    await waitSaveIdle(page);
  }
  const resolved = await readSave(page), economy = resolved.contractEconomy;
  expect(economy.decisions.map(d => [d.kind, d.teamId, d.status])).toEqual([
    ['cpu-acquisition', 1, 'accepted'], ['human-acquisition', 0, 'lost'],
  ]);
  expect(economy.decisions.map(d => d.dueTurn)).toEqual(pending.map(d => d.dueTurn));
  expect(economy.decisions[1].winnerProposalId).toBe(economy.decisions[0].proposalId);
  expect(economy.engine.spending.reservations).toHaveLength(0);
  expect(economy.engine.acquisitions.map(a => [a.proposalId, a.player.id])).toEqual([[pending[0].proposalId, 'free']]);
  expect(resolved.faPool.some(player => player.id === 'free')).toBe(false);
  expect(resolved.mailbox.find(mail => mail.economyProposalId === pending[1].proposalId)?.body).toContain('他球団');

  await page.reload();
  await mount('market');
  expect((await readSave(page)).contractEconomy).toEqual(economy);
  await page.getByRole('button', { name: '市場選手の交渉を確認', exact: true }).click();
  const detail = page.getByRole('region', { name: '選んだ候補の提示条件', exact: true });
  await expect(detail).toContainText('獲得競争で敗北');
  await expect(detail).toContainText('選手は他球団の提示を選択しました。');
  await expect(detail).toContainText('この選手は現在の市場にいません。保存済みの交渉履歴を表示しています。');
  await expect(detail.getByRole('spinbutton', { name: '提示年俸（万円）', exact: true })).toHaveCount(0);
  await expect(detail.getByRole('button', { name: '提示条件を確認する', exact: true })).toHaveCount(0);
  for (const [width, height] of [[360, 800], [390, 844], [1440, 900]]) {
    await page.setViewportSize({ width, height });
    await expect(detail).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await testInfo.attach(`cpu-market-lost-${width}`, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
  }
  expect(errors).toEqual([]);
});

test('annual journey opening roster is confirmed through UI when saved orders have vacancies', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  const mobile = testInfo.project.name === 'mobile-webkit';
  await loadFixture(page, 'invalid-lineup');
  await prepareAnnualOpeningRoster(page, mobile);
  await runSingle(page, mobile);
  expect((await saveHub(page, { progressOnly: true })).gameDay).toBe(2);
});

test('annual journey actual 143 games, all clubs, offseason, next year and persisted reload', async ({ page }, testInfo) => {
  test.setTimeout(600_000);
  const mobile = testInfo.project.name === 'mobile-webkit';
  // This acceptance test checks progression/storage, not external font delivery.
  // Keep all application console errors fatal without relying on Google Fonts.
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({
    status: 200, contentType: 'text/css', body: '/* offline progression test */',
  }));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => {
    if (msg.text().startsWith('[annual-stage]')) console.info(msg.text());
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(() => {
    let seed = 20261025;
    Math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  });
  const checkpoints = [];
  let oldScoutRecords;
  const readScoutRecords = () => page.evaluate(async () => {
    const w = await (await import('/baseball-manager/src/engine/saveload.js')).loadGame();
    const t = w.teams.find(t => t.id === w.myId);
    return { results: t.scoutResults, missions: t.scoutMissions };
  });
  const inspect = async (label, games) => {
    const s = await annualSnapshot(page);
    expect(await readScoutRecords()).toEqual(oldScoutRecords);
    checkpoints.push({ label, ...s });
    expect(s.teams).toHaveLength(12);
    expect(s.duplicateIds).toEqual([]);
    for (const t of s.teams) {
      expect(t.wins + t.losses + t.draws, `club ${t.id} played`).toBe(games);
      expect(t.results, `club ${t.id} result map`).toBe(games);
      expect(Number.isFinite(t.budget), `club ${t.id} budget`).toBe(true);
    }
    expect(s.teams.reduce((n, t) => n + t.wins, 0)).toBe(s.teams.reduce((n, t) => n + t.losses, 0));
    expect(s.myResultCount).toBe(games);
    expect(s.farm.nextRound).toBe(games + 1);
    expect(s.farm.cards).toBe(games * 6);
    expect(s.receipt.status).toBe('complete');
    return s;
  };
  try {
    await startNewGame(page);
    await saveHub(page);
    // Seed archival records through the normal save writer. The journey still
    // exercises fresh player generation, then single/batch/CPU/year progression.
    await page.evaluate(async () => {
      const io = await import('/baseball-manager/src/engine/saveload.js');
      const w = await io.loadGame(), t = w.teams.find(t => t.id === w.myId);
      t.scoutResults = [{ ...structuredClone(t.players[0]), id: 'archival-scout-report', name: '旧候補保全' }];
      t.scoutMissions = [{ id: 'archival-pending', name: '旧派遣', cost: 3000, weeksLeft: 1, qMin: 40, qMax: 60 }];
      if (!(await io.saveGame(w)).ok) throw Error('archival scout fixture failed');
    });
    oldScoutRecords = await readScoutRecords();
    await reloadAndLoad(page);
    await runSingle(page, mobile);
    await saveHub(page, { progressOnly: true });
    const first = await inspect('single', 1);
    await progressAnnualBatch(page, mobile, 100);
    await saveHub(page, { progressOnly: true });
    const mid = await inspect('101 games', 101);
    expect(mid.receipt.recordCount).toBeGreaterThan(first.receipt.recordCount);
    expect(mid.measuredBatting).toBeGreaterThan(0);
    expect(mid.farm.played).toBeGreaterThan(0);
    await reloadAndLoad(page);
    // Observe the state actually applied by App.handleLoad, including its
    // normalization, rather than comparing the same untouched disk root twice.
    await saveHub(page, { progressOnly: true });
    expect(await annualSnapshot(page)).toEqual(mid);
    await progressAnnualBatch(page, mobile, 42, { final: true });
    await page.getByRole('button', { name: '進行を保存', exact: true }).click();
    const end = await inspect('143 games', 143);
    expect(end.receipt.recordCount).toBeGreaterThan(mid.receipt.recordCount);
    await finishAnnualOffseason(page, end.year);
    await saveHub(page, { progressOnly: true });
    const next = await inspect('next year', 0);
    expect(next.year).toBe(end.year + 1);
    expect(next.gameDay).toBe(1);
    expect(next.saveId).toBe(end.saveId);
    expect(next.receiptRef).toEqual(end.receiptRef);
    expect(next.receipt).toEqual(end.receipt);
    expect(next.past).toContainEqual({ year: end.year, games: 143 });
    const standings = next.standings.find(s => s.year === end.year);
    expect([...standings.central, ...standings.pacific].map(t => t.wins + t.losses + t.draws)).toEqual(Array(12).fill(143));
    expect(next.farmArchives.find(a => a.year === end.year)?.nextRound).toBe(144);
    await reloadAndLoad(page);
    await saveHub(page, { progressOnly: true });
    expect(await annualSnapshot(page)).toEqual(next);
    await prepareAnnualOpeningRoster(page, mobile);
    await runSingle(page, mobile);
    await saveHub(page, { progressOnly: true });
    const reopened = await inspect('next year first game', 1);
    expect(reopened.year).toBe(next.year);
    expect(reopened.past).toEqual(next.past);
    expect(reopened.receipt.recordCount).toBeGreaterThan(end.receipt.recordCount);
    expect(reopened.receiptHead).not.toEqual(end.receiptHead);
    const retained = await page.evaluate(async ({ current, previous }) => {
      const refs = await (await import('/baseball-manager/src/engine/battedBallReceipts.js')).collectBattedBallReceiptKeys(current);
      return refs.get(previous.head.key) === previous.head.digest;
    }, { current: reopened.receiptRef, previous: end.receiptRef });
    expect(retained, 'next-year history includes the completed-season immutable root').toBe(true);
    expect(errors).toEqual([]);
  } finally {
    await testInfo.attach('annual-checkpoints', { body: JSON.stringify({ checkpoints, errors }), contentType: 'application/json' });
  }
});

test('annual journey FA compensation human protection confirms only after review at all viewports', async ({ page }, testInfo) => {
  await page.route('https://fonts.googleapis.com/**', route => route.fulfill({status:200,contentType:'text/css',body:''}));
  await page.goto('/');
  await page.evaluate(async()=>{
    const {compensationWorld,offerAndAnswer}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');
    const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
    if(!(await saveGame(offerAndAnswer(compensationWorld()))).ok)throw Error('fixture save failed');
    window.compensationHarness=mountRenewalView(await loadGame());
  });
  const panel=page.getByRole('region',{name:'FA補償',exact:true});
  await expect(panel).toContainText('保護名簿提出待ち');
  await panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true}).click();
  await waitSaveIdle(page);
  expect((await readSave(page)).contractEconomy.engine.faProtectionLists).toHaveLength(0);
  await panel.getByRole('button',{name:'自動選定案を入力する',exact:true}).click();
  await expect(panel).toContainText('選択 28 / 28人');
  for(const [width,height] of [[360,800],[390,844],[1440,900]]){
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await testInfo.attach(`fa-protection-${width}`,{body:await panel.screenshot({path:testInfo.outputPath(`fa-protection-${width}.png`)}),contentType:'image/png'});
  }
  expect((await readSave(page)).contractEconomy.engine.faProtectionLists).toHaveLength(0);
  await panel.getByRole('button',{name:'保護名簿を確認する',exact:true}).click();
  await expect(panel.getByRole('region',{name:'FA補償の最終確認'})).toContainText('保護する28人');
  await panel.getByRole('button',{name:'この内容で確定・保存する',exact:true}).click();
  await expect(panel).toContainText('補償精算済み・翌春加入待ち');
  const saved=await readSave(page);expect(saved.contractEconomy.engine.faProtectionLists).toHaveLength(1);
  await page.reload();await page.evaluate(async()=>{
    const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
    window.compensationHarness=mountRenewalView(await loadGame());
  });
  await expect(panel).toContainText('補償精算済み・翌春加入待ち');
  expect((await readSave(page)).contractEconomy.engine.spending.faCompensations).toEqual(saved.contractEconomy.engine.spending.faCompensations);
});

test('annual journey FA compensation human personnel compares contracts and saves a pending spring move',async({page},testInfo)=>{
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));
  await page.goto('/');
  await page.evaluate(async()=>{
    const {compensationWorld,offerAndAnswer}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');
    const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
    if(!(await saveGame(offerAndAnswer(compensationWorld({humanTeamId:1})))).ok)throw Error('fixture save failed');
    window.compensationHarness=mountRenewalView(await loadGame());
  });
  const panel=page.getByRole('region',{name:'FA補償',exact:true});
  await panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true}).click();
  await expect(panel).toContainText('保護名簿提出済み');await waitSaveIdle(page);
  const candidates=panel.getByRole('region',{name:'freeの人的補償候補'});
  await candidates.locator('details').nth(0).locator('summary').click();
  await candidates.locator('details').nth(1).locator('summary').click();
  await candidates.getByRole('button',{name:'比較に追加',exact:true}).nth(0).click();
  await candidates.getByRole('button',{name:'比較に追加',exact:true}).nth(0).click();
  await panel.getByRole('button',{name:'2人を比較',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'選手比較',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'選手比較を閉じる',exact:true}).click();
  for(const [width,height] of [[360,800],[390,844],[1440,900]]){
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await testInfo.attach(`fa-personnel-${width}`,{body:await panel.screenshot({path:testInfo.outputPath(`fa-personnel-${width}.png`)}),contentType:'image/png'});
  }
  await candidates.getByRole('button',{name:/を指名案に選ぶ/}).first().click();
  await panel.getByRole('button',{name:'人的補償の指名を確認する',exact:true}).click();
  await panel.getByRole('button',{name:'この内容で確定・保存する',exact:true}).click();
  await expect(panel).toContainText('補償精算済み・翌春加入待ち');
  const saved=await readSave(page), move=saved.contractEconomy.engine.faPersonnelMoves[0];
  expect(move.joinedDate).toBeUndefined();expect(saved.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>p.id===move.player.id)).toBe(false);
});

test('annual journey FA compensation checks human combined capacity, duplicate picks and explicit cash recovery',async({page},testInfo)=>{
 await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));await page.goto('/');
 await page.evaluate(async()=>{
  const {preparedHumanCompensationWorld}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');
  const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
  const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
  const r=await saveGame(preparedHumanCompensationWorld('capacity'));if(!r.ok)throw Error(r.reason);
  window.compensationHarness=mountRenewalView(await loadGame());
 });
 const panel=page.getByRole('region',{name:'FA補償',exact:true}),first=panel.getByRole('region',{name:'competing-free-0の人的補償候補'}),second=panel.getByRole('region',{name:'competing-free-1の人的補償候補'});
 await first.locator('details').nth(0).locator('summary').click();await second.locator('details').nth(0).locator('summary').click();
 await second.locator('details').nth(1).locator('summary').click();
 await first.getByRole('button',{name:'1-28を指名案に選ぶ',exact:true}).click();
 await expect(second.getByRole('button',{name:'1-28を指名案に選ぶ',exact:true})).toBeDisabled();
 await second.getByRole('button',{name:'1-29を指名案に選ぶ',exact:true}).click();
 await expect(panel.getByRole('alert')).toContainText('合算審査');
 await expect(panel.getByRole('button',{name:'人的補償の指名を確認する',exact:true})).toBeDisabled();
 for(const [width,height] of [[360,800],[390,844],[1440,900]]){
  await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await testInfo.attach(`combined-capacity-${width}`,{body:await panel.screenshot(),contentType:'image/png'});
 }
 await first.getByRole('button',{name:'指名案を解除する',exact:true}).click();await expect(panel.getByRole('alert')).toHaveCount(0);
 const claim=panel.getByRole('region',{name:'FA補償案件 competing-free-0',exact:true});
 await claim.getByRole('button',{name:'金銭補償を確認する',exact:true}).click();
 await panel.getByRole('button',{name:'この内容で確定・保存する',exact:true}).click();await expect(claim).toContainText('精算済み');await waitSaveIdle(page);
 await expect(second.getByRole('button',{name:'指名案を解除する',exact:true})).toBeVisible();
 await panel.getByRole('button',{name:'人的補償の指名を確認する',exact:true}).click();
 await panel.getByRole('button',{name:'この内容で確定・保存する',exact:true}).click();await expect(panel).toContainText('未精算の補償はありません');
 const saved=await readSave(page);expect(saved.contractEconomy.engine.spending.faCompensations.map(c=>c.resolution).sort()).toEqual(['cash-only','player-and-cash']);
});

test('annual journey FA compensation accepts a combined-income proposal even when one player alone is unaffordable',async({page})=>{
 await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));await page.goto('/');
 await page.evaluate(async()=>{
  const {preparedHumanCompensationWorld}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');
  const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
  const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
  if(!(await saveGame(preparedHumanCompensationWorld('profit'))).ok)throw Error('save failed');
  window.compensationHarness=mountRenewalView(await loadGame());
 });
 const panel=page.getByRole('region',{name:'FA補償',exact:true});
 const first=panel.getByRole('region',{name:'competing-free-0の人的補償候補'}),second=panel.getByRole('region',{name:'competing-free-1の人的補償候補'});
 await first.locator('details').nth(0).locator('summary').click();
 // Individual-ineligible candidates are draftable; only the shared combined
 // quote decides whether final confirmation is available.
 await second.locator('details').filter({hasText:'1-29 ·'}).locator('summary').click();
 await second.getByRole('button',{name:'1-29を指名案に選ぶ',exact:true}).click();await expect(panel.getByRole('alert')).toContainText('合算審査');
 await panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true}).click();await waitSaveIdle(page);
 await expect(second.getByRole('button',{name:'指名案を解除する',exact:true})).toBeVisible();
 await first.getByRole('button',{name:'1-28を指名案に選ぶ',exact:true}).click();await expect(panel.getByRole('alert')).toHaveCount(0);
 await panel.getByRole('button',{name:'人的補償の指名を確認する',exact:true}).click();
 await panel.getByRole('button',{name:'この内容で確定・保存する',exact:true}).click();await expect(panel).toContainText('未精算の補償はありません');
 expect((await readSave(page)).contractEconomy.engine.faPersonnelMoves).toHaveLength(2);
});

test('annual journey FA compensation separates settled history and excludes non-FA acquisitions across cold reload',async({page},testInfo)=>{
 await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));await page.goto('/');
 await page.evaluate(async()=>{
  const {historicalCompensationWorld}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');
  const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
  const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
  if(!(await saveGame(historicalCompensationWorld())).ok)throw Error('save failed');
  window.compensationHarness=mountRenewalView(await loadGame());
 });
 const panel=page.getByRole('region',{name:'FA補償',exact:true}),before=await readSave(page);
 await expect(panel.locator('section[aria-label^="FA補償案件"]')).toHaveCount(1);
 await expect(panel).toContainText('現年度CランクFA');await expect(panel).toContainText('補償対象外');
 await expect(panel).not.toContainText('無関係な自由契約');
 await expect(panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true})).toHaveCount(0);
 await panel.locator('details[aria-label="過年度のFA補償履歴"] > summary').click();await expect(panel).toContainText('補償精算済み');
 for(const [width,height] of [[360,800],[390,844]]){
  await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await testInfo.attach(`compensation-history-${width}`,{body:await panel.screenshot(),contentType:'image/png'});
 }
 await page.reload();await page.evaluate(async()=>{
  const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
  window.compensationHarness=mountRenewalView(await loadGame());
 });
 const after=await readSave(page);expect(after.contractEconomy.engine).toEqual(before.contractEconomy.engine);
 await expect(panel.locator('section[aria-label^="FA補償案件"]')).toHaveCount(1);
});

test('annual journey FA compensation recovers a CPU tie without repeating the failed nominations after cold reload',async({page})=>{
 await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));await page.goto('/');
 await page.evaluate(async()=>{
  const {competingCompensationWorld}=await import('/baseball-manager/src/engine/__tests__/fixtures/faCompensationWorld.js');const {saveGame,loadGame}=await import('/baseball-manager/src/engine/saveload.js');
  const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');
  if(!(await saveGame(competingCompensationWorld({standings:'tie'}))).ok)throw Error('save failed');window.compensationHarness=mountRenewalView(await loadGame());
 });
 const panel=page.getByRole('region',{name:'FA補償',exact:true});
 await panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true}).click();
 await expect(panel).toContainText('未精算の補償はありません');await expect(panel).toContainText('CPUは成立しない指名案から撤退');
 const before=(await readSave(page)).contractEconomy.engine;
 await page.reload();await page.evaluate(async()=>{
  const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const {mountRenewalView}=await import('/baseball-manager/tests/helpers/renewal-hook-harness.jsx');window.compensationHarness=mountRenewalView(await loadGame());
 });
 await expect(panel.getByRole('button',{name:'補償工程を進める（CPU判断・精算）',exact:true})).toHaveCount(0);
 expect((await readSave(page)).contractEconomy.engine).toEqual(before);
});

test('annual journey formal draft keeps failed nomination, cold resumes and hands off rookie decisions', async ({ page }, testInfo) => {
  await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({status:200,contentType:'text/css',body:''}));
  await page.goto('/');
  await page.evaluate(async()=>{
    const {draftFixture}=await import('/baseball-manager/src/engine/__tests__/fixtures/annualDraftWorld.js');
    const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');
    if(!(await saveGame(draftFixture())).ok)throw Error('fixture save failed');
  });
  const mount=()=>page.evaluate(async()=>{
    const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRookieView}=await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');
    window.draftHarness=mountRookieView(await loadGame(),{screen:'draft_preview'});
  });
  await mount();
  await page.getByRole('button',{name:'保存済み候補の準備を確認する',exact:true}).click();
  await expect(page.getByRole('heading',{name:'2027年 ドラフト展望',exact:true})).toBeVisible();
  for(const [width,height] of [[360,800],[390,844],[1440,900]]) {
    await page.setViewportSize({width,height});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await testInfo.attach(`formal-draft-preview-${width}`,{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  }
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'正式ドラフトを開始する',exact:true}).click();
  await expect(page.getByRole('heading',{name:'1位指名',exact:true})).toBeVisible();
  await page.getByRole('button',{name:/支配下新人/}).first().click();
  await page.setViewportSize({width:360,height:800});
  await expect(page.locator('section[aria-label="指名する新人の契約条件"]')).toContainText('年俸 600万円');
  await testInfo.attach('formal-nomination-terms-360',{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  await page.getByRole('button',{name:'指名内容を確認',exact:true}).click();
  const before=await page.evaluate(()=>window.draftHarness.current().contractEconomy.revision);
  await page.evaluate(()=>{
    window.originalDraftStorageWrite=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1')throw new DOMException('quota','QuotaExceededError');return window.originalDraftStorageWrite.call(this,k,v);};
  });
  await page.getByRole('button',{name:'指名を確定',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('失敗');
  expect(await page.evaluate(()=>window.draftHarness.current().contractEconomy.revision)).toBe(before);
  await page.evaluate(()=>{Storage.prototype.setItem=window.originalDraftStorageWrite;});
  await page.getByRole('button',{name:'指名を確定',exact:true}).click();
  await expect(page.getByRole('heading',{name:'1位競合・抽選',exact:true})).toBeVisible();
  await page.reload();await mount();
  await expect(page.getByRole('heading',{name:'1位競合・抽選',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'くじを引く！',exact:true}).click();
  await page.getByRole('button',{name:'CPU球団の指名へ進む',exact:true}).click();

  await expect(page.getByRole('heading',{name:'2巡目以降の指名',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'残りの指名を自動操作する',exact:true}).click();
  await page.getByRole('button',{name:'新人契約・結果を確認する',exact:true}).click();
  await page.getByRole('button',{name:'支配下新人の留保条件を確認',exact:true}).click();
  await page.getByRole('button',{name:'この条件を留保する',exact:true}).click();
  await expect(page.getByText('留保済み・翌春加入待ち',{exact:true}).first()).toBeVisible();
  for(let i=0;i<10;i++) {
    const next=page.getByRole('button',{name:/の留保条件を確認$/});if(!(await next.count()))break;
    await next.first().click();await page.getByRole('button',{name:'この条件を留保する',exact:true}).click();
    await expect(page.getByRole('button',{name:'この条件を留保する',exact:true})).toHaveCount(0);
  }
  const cpu=page.getByRole('button',{name:'CPU新人の契約を処理する',exact:true});if(await cpu.count())await cpu.click();
  await page.getByRole('button',{name:'新人判断の完了を保存する',exact:true}).click();
  await expect(page.getByText('新人判断完了・翌春へ進めます（未完了の契約等があれば下に表示します）',{exact:true})).toBeVisible();
  for(const [width,height] of [[360,800],[390,844],[1440,900]]) {
    await page.setViewportSize({width,height});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await testInfo.attach(`formal-rookie-handoff-${width}`,{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
  }
  const result=await page.evaluate(()=>{const w=window.draftHarness.current();return {stage:w.contractEconomy.cycle.stage,owned:w.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>p.id==='rookie')};});
  expect(result).toEqual({stage:'ready-for-spring',owned:false});
});

test('annual journey formal rookie cold handoff retains CPU receipts and human terms',async({page})=>{
  await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({status:200,contentType:'text/css',body:''}));
  await page.goto('/');
  await page.evaluate(async()=>{
    const {rookieFixture}=await import('/baseball-manager/src/engine/__tests__/fixtures/rookieWorld.js');
    const {annualDraftRequest,reduceAnnualDraftRequest}=await import('/baseball-manager/src/engine/annualDraft.js');
    const {rookieRequest,reduceRookieRequest}=await import('/baseball-manager/src/engine/rookieContracts.js');
    const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');let w=rookieFixture();
    for(const playerId of ['rookie','development']){const r=reduceRookieRequest(w,rookieRequest(w,{type:'reserve',playerId}));if(!r.ok)throw Error(r.error);w=r.world;}
    for(const type of ['cpu-contracts','handoff']){const r=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type}));if(!r.ok)throw Error(r.error);w=r.world;}
    if(!(await saveGame(w)).ok)throw Error('handoff save failed');
  });
  await page.reload();
  await page.evaluate(async()=>{
    const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRookieView}=await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');
    window.draftHarness=mountRookieView(await loadGame());
  });
  await expect(page.getByText('留保済み・翌春加入待ち',{exact:true})).toHaveCount(2);
  await expect(page.getByText('新人判断完了・翌春へ進めます（未完了の契約等があれば下に表示します）',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>{const w=window.draftHarness.current();return {holds:w.contractEconomy.engine.spending.reservations.length,owned:w.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>p.id==='other')};})).toEqual({holds:3,owned:false});
});

test('annual journey spring commits rookies and the new year atomically, retries saving and cold reloads at three widths', async ({ page }, testInfo) => {
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:'/* offline spring acceptance */'}));
  await page.goto('/baseball-manager/');
  await page.evaluate(async () => {
    const { readySpringFixture } = await import('/baseball-manager/src/engine/__tests__/fixtures/springWorld.js');
    const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
    const { mountRookieView } = await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');
    const w=readySpringFixture(); if (!(await saveGame(w)).ok) throw Error('spring setup save');
    window.springHarness=mountRookieView(w);
  });
  for(const width of [360,390,1440]) {
    await page.setViewportSize({width,height:844});
    await expect(page.getByRole('button',{name:'翌春への進行を確認する',exact:true})).toBeEnabled();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(`spring-review-${width}.png`),fullPage:true});
  }
  await page.getByRole('button',{name:'翌春への進行を確認する',exact:true}).click();
  await expect(page.getByRole('button',{name:'2027年度への進行を確定する',exact:true})).toBeVisible();
  await page.evaluate(()=>{window.springStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='baseball_manager_v1')throw new DOMException('test quota','QuotaExceededError');return window.springStorageSet.call(this,k,v);};});
  await page.getByRole('button',{name:'2027年度への進行を確定する',exact:true}).click();
  await expect(page.getByText('保存できませんでした。旧年度は保持しています。再試行してください。',{exact:true})).toBeVisible();
  expect(await page.evaluate(()=>window.springHarness.current().year)).toBe(2026);
  await page.evaluate(()=>{Storage.prototype.setItem=window.springStorageSet;});
  await page.getByRole('button',{name:'2027年度への進行を確定する',exact:true}).click();
  await expect.poll(() => page.evaluate(() => window.springHarness.current().screen)).toBe('new_season');
  await expect(page.getByText('2027',{exact:true})).toBeVisible();
  const next=await page.evaluate(()=>{const gs=window.springHarness.current();return {year:gs.year,players:gs.teams.flatMap(t=>[...t.players,...t.farm]).filter(p=>p.id==='rookie'),screen:gs.screen,days:gs.schedule.length};});
  expect(next).toMatchObject({year:2027,screen:'new_season',days:146});expect(next.players).toHaveLength(1);expect(next.players[0].age).toBe(18);
  for(const width of [360,390,1440]) {
    await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    expect(await page.locator('button[aria-pressed]').evaluateAll(buttons=>buttons.length===4&&buttons.every(button=>[...button.children].every(child=>child.getBoundingClientRect().bottom<=button.getBoundingClientRect().bottom)))).toBe(true);
    await page.screenshot({path:testInfo.outputPath(`spring-new-year-${width}.png`),fullPage:true});
  }
  await page.reload();
  const cold=await page.evaluate(async()=>{const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const {mountRookieView}=await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');const w=await loadGame();window.springHarness=mountRookieView(w,{screen:w.offseasonPlan.resumeScreen});return {year:w.year,receipts:w.contractEconomy.cycle.transitionReceipts.length};});
  expect(cold).toEqual({year:2027,receipts:1});await expect(page.getByText('2027',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'⚾ 開幕！',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>window.springHarness.current().screen)).toBe('hub');
  expect(await page.evaluate(async()=>{const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const w=await loadGame();return {year:w.year,plan:w.offseasonPlan};})).toEqual({year:2027,plan:null});
});

test('annual journey spring cold year exposes formal contracts roster and schedule at three widths',async({page},testInfo)=>{
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css',body:''}));
  await page.setViewportSize({width:1440,height:844});await page.goto('/baseball-manager/');
  await page.evaluate(async()=>{
    const {readySpringFixture}=await import('/baseball-manager/src/engine/__tests__/fixtures/springWorld.js');
    const {reduceSpringTransitionRequest,reduceStartAnnualSeasonRequest,springTransitionRequest}=await import('/baseball-manager/src/engine/annualSpring.js');
    const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');let w=readySpringFixture();
    const spring=reduceSpringTransitionRequest(w,springTransitionRequest(w));if(!spring.ok)throw Error(spring.error);w=spring.world;
    const started=reduceStartAnnualSeasonRequest(w,{...springTransitionRequest(w),goal:'cs'});if(!started.ok)throw Error(started.error);
    if(!(await saveGame(started.world)).ok)throw Error('new year save');
  });
  await page.reload();
  await page.evaluate(async()=>{
    const {loadGame}=await import('/baseball-manager/src/engine/saveload.js');const {mountRookieView}=await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');
    window.springHarness=mountRookieView(await loadGame(),{screen:'hub',hub:true,tab:'contract'});
  });
  const active=page.locator('[data-hub-route]:not([hidden])');
  await expect(active).toHaveAttribute('data-hub-route','contract');
  await expect(active.getByRole('region',{name:'所属選手の契約一覧'})).toContainText('新人');
  await active.getByRole('button',{name:'新人の契約を確認',exact:true}).click();
  await expect(active.getByRole('region',{name:'選んだ選手の契約条件'})).toContainText('600万円');
  for(const width of [360,390,1440]){
    await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.screenshot({path:testInfo.outputPath(`spring-contract-${width}.png`),fullPage:true});
  }
  for(const tab of ['roster','schedule']) {
    await page.getByRole('complementary',{name:'監督メニュー'}).getByRole('button',{name:tab==='roster'?'編成':'日程',exact:true}).click();
    await expect(active).toHaveAttribute('data-hub-route',tab);
    if(tab==='roster')await expect(active).toContainText('新人');
    else await expect(active).toContainText('2027');
    for(const width of [360,390,1440]){
      await page.setViewportSize({width,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
      await page.screenshot({path:testInfo.outputPath(`spring-${tab}-${width}.png`),fullPage:true});
    }
  }
});

test('annual journey spring blocks unresolved rookie decisions in both engine and review UI', async ({ page }) => {
  await page.goto('/baseball-manager/');
  const before=await page.evaluate(async()=>{
    const {springFixture}=await import('/baseball-manager/src/engine/__tests__/fixtures/springWorld.js');
    const {saveGame}=await import('/baseball-manager/src/engine/saveload.js');
    const {mountRookieView}=await import('/baseball-manager/tests/helpers/rookie-hook-harness.jsx');
    const w=springFixture();if(!(await saveGame(w)).ok)throw Error('fixture save');window.springHarness=mountRookieView(w);
    return localStorage.getItem('baseball_manager_v1');
  });
  await expect(page.getByRole('button',{name:'翌春への進行を確認する',exact:true})).toBeDisabled();
  await expect(page.getByText(/自球団の新人2人が未判断/).first()).toBeVisible();
  const result=await page.evaluate(async()=>{
    const gs=window.springHarness.current();const {springTransitionRequest}=await import('/baseball-manager/src/engine/annualSpring.js');
    const r=await gs.commitSpringTransitionRequest(springTransitionRequest(gs),gs.getProgressSessionToken());
    return {ok:r.ok,error:r.error,year:window.springHarness.current().year,root:localStorage.getItem('baseball_manager_v1')};
  });
  expect(result).toMatchObject({ok:false,year:2026,root:before});expect(result.error).toContain('未判断');
});
