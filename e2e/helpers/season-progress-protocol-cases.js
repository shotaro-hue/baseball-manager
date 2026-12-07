import { test, expect } from '@playwright/test';
import { startSingle, openBatch } from './progression';

export function registerSeasonProgressProtocolCases() {
  for (const width of [360, 390, 1440]) test(`E1 new game annual progress boundary keeps the formal save at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 360 ? 800 : width === 390 ? 844 : 900 });
    await page.goto('/');
    const expected = await page.evaluate(async () => {
      const { ANNUAL_ECONOMY_RELEASE_ENABLED } = await import('/baseball-manager/src/engine/contractEconomy.js');
      if (ANNUAL_ECONOMY_RELEASE_ENABLED) throw new Error('public annual gate must remain off');
      const { initialWorld } = await import('/baseball-manager/scripts/annual-played/path.js');
      const { saveGame } = await import('/baseball-manager/src/engine/saveload.js');
      const world = initialWorld(20261129);
      if (!(await saveGame(world)).ok) throw new Error('annual boundary save failed');
      return { year: world.year, gameDay: world.gameDay, saveId: world.saveId, economy: JSON.stringify(world.contractEconomy) };
    });
    await page.goto('/baseball-manager/e2e/fixtures/phase1d/index.html');
    await expect(page.locator('.topbar')).toBeVisible();
    await startSingle(page, width < 768);
    const warning = page.getByText('新契約制度の通常試合はまだ接続されていません。現在の正式セーブを保持したまま、対応版をお待ちください。', { exact: true });
    await expect(warning).toBeVisible();
    const box = await warning.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0); expect(box.x + box.width).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath(`annual-progress-${width}.png`), fullPage: true });
    const panel = await openBatch(page, width < 768);
    await panel.getByRole('button', { name: 'まとめてシム', exact: true }).click();
    await expect(warning).toBeVisible();
    const saved = await page.evaluate(async () => {
      const { loadGame } = await import('/baseball-manager/src/engine/saveload.js');
      const w = await loadGame();
      return { year: w.year, gameDay: w.gameDay, saveId: w.saveId, economy: JSON.stringify(w.contractEconomy) };
    });
    expect(saved).toEqual(expected);
    await expect(page.locator('.mode-card')).toHaveCount(0);
  });
}
