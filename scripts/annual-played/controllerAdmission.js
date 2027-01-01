// Five-year children are admitted by one live, exclusively locked controller.
// The child binding is checked before report writes and before each UI action.
import { readFile, stat, realpath, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const ticks = text => text.split(') ')[1].trim().split(/\s+/)[19];
const sha = value => createHash('sha256').update(value).digest('hex');
const exists = path => stat(path).then(() => true, error => {
  if (error.code === 'ENOENT') return false;
  throw error;
});
const fail = message => { throw Error(`Controller admission: ${message}`); };

export async function acquireControllerAdmission(stateFile, output, { argv = process.argv } = {}) {
  if (!stateFile) fail('five-year runs require the managed launcher');
  stateFile = await realpath(stateFile);
  const deadline = Date.now() + 2000;
  let raw, state;
  do {
    raw = await readFile(stateFile, 'utf8'); state = JSON.parse(raw);
    if (state.child) break;
    await new Promise(r => setTimeout(r, 25));
  } while (Date.now() < deadline);
  if (!state.child) fail('child binding was not published');
  const identity = sha(raw);
  const check = async ({ claim = false, profile = state.allowedProfile } = {}) => {
    if (sha(await readFile(stateFile, 'utf8')) !== identity) fail('admission changed');
    if (JSON.stringify(argv.slice(2)) !== JSON.stringify(state.allowedArgs)) fail('child arguments differ');
    if (state.child.pid !== process.pid
      || state.child.startTicks !== ticks(await readFile(`/proc/${process.pid}/stat`, 'utf8')))
      fail('another child cannot reuse this admission');
    if (state.owner.startTicks !== ticks(await readFile(`/proc/${state.owner.pid}/stat`, 'utf8')))
      fail('controller owner expired');
    const lock = await stat(state.lockPath, { bigint: true });
    const held = (await readFile('/proc/locks', 'utf8')).split('\n').some(line => {
      const p = line.trim().split(/\s+/);
      return p[1] === 'FLOCK' && p[3] === 'WRITE' && p[4] === String(state.owner.pid)
        && p[5]?.split(':').at(-1) === String(lock.ino);
    });
    if (!held) fail('controller no longer owns the lock');
    const active = JSON.parse(await readFile(state.activeFile, 'utf8'));
    if (active.token !== state.token || active.stateFile !== stateFile) fail('child was superseded');
    const actualProfile = await realpath(profile);
    if (resolve(output) !== state.allowedOut
      || (state.mode === 'validation' ? dirname(actualProfile) !== state.formalOut : actualProfile !== state.allowedProfile))
      fail('output/profile differs from the admitted child');
    if (dirname(state.lockPath) !== state.formalOut || dirname(state.sourceProfile) !== state.formalOut)
      fail('formal control directory differs');
    if (await exists(state.formalOut + '/HOLD.json')) fail('profile has an unsettled hold');
    const requested = await exists(state.formalOut + '/STOP');
    if (state.mode === 'preservation') {
      if (!requested || !argv.includes('--inspect-only') || argv.includes('--gm-policy-approved')
        || state.allowedOut === state.formalOut || state.allowedProfile === state.sourceProfile
        || state.copyVerified !== true || sha(await readFile(state.formalOut + '/STOP')) !== state.stopSha256)
        fail('preservation permits only the verified separate read-only copy');
    } else if (requested) fail('STOP is present');
    if (claim) await writeFile(stateFile + '.claimed', JSON.stringify(state.child), { flag: 'wx' });
    return state;
  };
  await check({ claim: true });
  return { state, check };
}
