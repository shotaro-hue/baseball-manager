import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  // Playwrightはe2eフォルダだけを見る
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  testIgnore: '**/characterization/**', // explicit advisory suite owns historical unsafe observations

  timeout: 30_000,

  expect: {
    timeout: 5_000,
  },

  fullyParallel: false,

  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined,

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
  ],

  use: {
    baseURL: 'http://127.0.0.1:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  webServer: {
    command: 'npm run dev -- --host 127.0.0.1',
    url: 'http://127.0.0.1:5173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },

  projects: [
    // Preserve pre-1.64 viewport-derived screen emulation when the official
    // browser bundle is upgraded for the libsoup network-process fix.
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'], screen: undefined,
      },
    },
    {
      name: 'mobile-webkit',
      testMatch: ['**/annual-management-costs.spec.js', '**/annual-unplayed-progression.spec.js', '**/annual-formal-progression.spec.js', '**/eligibility-detail.spec.js', '**/initialization.spec.js', '**/annual-journey.spec.js', '**/progression.smoke.spec.js', '**/finance.spec.js', '**/save-contract-transactions.spec.js', '**/save-generations.spec.js', '**/career-generations.spec.js', '**/hub-navigation.spec.js', '**/club-reading.spec.js', '**/management-decisions.spec.js', '**/management-lists.spec.js', '**/core-reliability.spec.js', '**/offseason-save-feedback.spec.js', '**/offseason-save-progression.spec.js', '**/save-capacity.spec.js', '**/save-capacity-ui.spec.js', '**/archive-lock.spec.js', '**/storage-version-fence.spec.js', '**/batted-ball-receipts.spec.js'],
      grep: /eligibility detail|local master|annual journey|E1 new game|E2 final regular game|finance|save generations|career generations|hub navigation|club reading|management decisions|management lists|core reliability|offseason save|save capacity|archive lock|storage version fence|archive receipts/,
      use: { ...devices['iPhone 13'], screen: undefined, viewport: { width: 390, height: 844 } },
    },
  ],
});
