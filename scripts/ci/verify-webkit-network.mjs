import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { webkit } from '@playwright/test';

// Linux's official WebKit bundle includes its own libsoup. Checking the system
// package would not detect an older library loaded from the browser bundle.
assert.equal(process.platform, 'linux', 'This check inspects the Linux CI bundle');
const browserDir = dirname(webkit.executablePath());
for (const port of ['wpe', 'gtk']) {
  const library = realpathSync(join(browserDir, `minibrowser-${port}`, 'sys/lib/libsoup-3.0.so.0'));
  const bytes = readFileSync(library);
  const match = bytes.toString('latin1').match(/libsoup\/(\d+)\.(\d+)\.(\d+)/);
  assert(match, `Cannot identify bundled libsoup: ${library}`);
  const [major, minor, patch] = match.slice(1).map(Number);
  // Playwright #42803 / WebKit #74619: the queue-item double-finish fix is in 3.6.6.
  assert(major > 3 || major === 3 && (minor > 6 || minor === 6 && patch >= 6),
    `Bundled libsoup ${match[0]} lacks the required 3.6.6 network-process fix`);
  console.log(JSON.stringify({ port, library, version: match[0],
    sha256: createHash('sha256').update(bytes).digest('hex') }));
}
