import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const files = ['progression.smoke.spec.js', 'initialization.spec.js'];
let originalConfig;
function list(group) {
  const config = group ? 'scripts/ci/progression-e2e.config.js' : 'playwright.config.js';
  const result = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test',
    ...files, `--config=${config}`, '--list', '--reporter=json', '--workers=1', '--retries=0'], {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, CI_PROGRESSION_GROUP: group ?? '' },
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.errors, [], `${group ?? 'original'} collection errors`);
  assert.equal(report.config.workers, 1);
  for (const project of report.config.projects) assert.equal(project.retries, 0);
  if (!group) originalConfig = report.config;
  else {
    // The JSON reporter includes project paths, matching rules and timeouts.
    assert.deepEqual(report.config.projects, originalConfig.projects, 'project settings changed');
    for (const key of ['fullyParallel', 'forbidOnly', 'globalTimeout', 'maxFailures'])
      assert.deepEqual(report.config[key], originalConfig[key], `${key} changed`);
    assert(report.config.webServer && !Array.isArray(report.config.webServer), 'exactly one webServer required');
    assert.equal(report.config.webServer.cwd, root);
    for (const key of ['command', 'url', 'timeout', 'reuseExistingServer'])
      assert.deepEqual(report.config.webServer[key], originalConfig.webServer[key], `webServer.${key} changed`);
  }
  const cases = [];
  function visit(suites = [], parents = []) {
    for (const suite of suites) {
      const titles = [...parents, suite.title];
      for (const spec of suite.specs ?? []) {
        for (const test of spec.tests) cases.push({
          key: JSON.stringify([test.projectName, spec.file, spec.line, spec.column, titles, spec.title]),
          expectedStatus: test.expectedStatus,
          timeout: test.timeout,
          annotations: test.annotations,
        });
      }
      visit(suite.suites, titles);
    }
  }
  visit(report.suites);
  assert.equal(new Set(cases.map(c => c.key)).size, cases.length, 'duplicate collected case');
  return cases;
}

const original = list(), progression = list('progression'), rosterAndUi = list('roster-and-ui');
assert(original.length > 0 && progression.length > 0 && rosterAndUi.length > 0, 'empty E2E group');
const combined = [...progression, ...rosterAndUi];
assert.equal(new Set(combined.map(c => c.key)).size, combined.length, 'E2E groups overlap');
const ordered = rows => rows.sort((a, b) => a.key.localeCompare(b.key));
assert.deepEqual(ordered(combined), ordered(original), 'E2E coverage/status changed by partitioning');
console.log(JSON.stringify({ original: original.length, progression: progression.length,
  rosterAndUi: rosterAndUi.length, missing: 0, duplicates: 0 }));
