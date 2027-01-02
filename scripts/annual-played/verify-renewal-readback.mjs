import { assertRenewalReadback } from './renewalReadback.js';
let input = '';
for await (const chunk of process.stdin) input += chunk;
try {
  const { expected, data } = JSON.parse(input);
  assertRenewalReadback(expected, data);
  process.stdout.write(JSON.stringify({ ok: true }) + '\n');
} catch (error) {
  process.stderr.write(String(error.message) + '\n');
  process.exitCode = 1;
}
