import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import base from '../../playwright.config.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const rosterAndUi = /F03|F04|UI-03|UI-01B/;
const group = process.env.CI_PROGRESSION_GROUP;
if (!['progression', 'roster-and-ui'].includes(group)) {
  throw new Error('CI_PROGRESSION_GROUP must be progression or roster-and-ui');
}
// Complementary exclusions partition the original set without replacing the
// mobile-webkit project's existing grep (which limits its supported cases).
const exclude = group === 'progression' ? rosterAndUi
  : new RegExp(`^(?![\\s\\S]*(?:${rosterAndUi.source}))`);

// One config object keeps one server; multiple defineConfig arguments would
// concatenate webServer entries rather than replace the original entry.
export default defineConfig({
  ...base,
  testDir: `${root}e2e`,
  outputDir: `${root}test-results`,
  projects: base.projects.map(project => ({
    ...project,
    grepInvert: [project.grepInvert ?? base.grepInvert ?? [], exclude].flat(),
  })),
  webServer: { ...base.webServer, cwd: root },
  reporter: [['list'], ['html', { open: 'never', outputFolder: `${root}playwright-report` }]],
});
