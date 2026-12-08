import { beforeAll, expect, it } from 'vitest';
import { initialWorld } from '../../../scripts/annual-played/path';
import { createSeasonProgressProtocol, validateSeasonProgressReply, validateSeasonProgressStart } from '../seasonProgressProtocol';

const snapshot = { saveId: 'save', year: 2027, gameDay: 1, myId: 0, saveRevision: 7 };
const options = { taskId: 'task', sessionToken: 4 };
const protocol = () => createSeasonProgressProtocol(snapshot, options);

it('identifies a legacy task without manufacturing a contract engine', () => {
  const p = protocol();
  expect(p).toEqual({ protocolVersion: 1, taskId: 'task', economyMode: 'legacy', saveId: 'save',
    epoch: null, baseRevision: 7, sessionToken: 4, year: 2027, startGameDay: 1, myId: 0 });
  expect(validateSeasonProgressStart({ taskId: 'task', protocol: p, snapshot })).toEqual(p);
  expect(snapshot).not.toHaveProperty('contractEconomy');
});

it.each(Object.entries({ protocolVersion: 99, taskId: 'old', economyMode: 'annual', saveId: 'other',
  epoch: 'old', baseRevision: 6, sessionToken: 3, year: 2026, startGameDay: 2, myId: 1 }))(
  'rejects a mismatched reply %s before it can be used', (key, value) => {
    const expected = protocol();
    expect(() => validateSeasonProgressReply({ taskId: 'task', protocol: { ...expected, [key]: value } }, expected)).toThrow();
  });

it.each([undefined, {}, { protocolVersion: 0 }])('rejects absent/unknown protocols (%j)', p => {
  expect(() => validateSeasonProgressStart({ taskId: 'task', snapshot, protocol: p })).toThrow();
});

it.each(['saveId', 'year', 'gameDay', 'myId', 'saveRevision'])('binds START to snapshot %s', key => {
  const p = protocol(), changed = { ...snapshot, [key]: key === 'saveId' ? 'other' : snapshot[key] + 1 };
  expect(() => validateSeasonProgressStart({ taskId: 'task', protocol: p, snapshot: changed })).toThrow();
});

it('rejects unknown execution modes, invalid sessions, task mismatch and protocol extensions', () => {
  expect(() => validateSeasonProgressStart({ taskId: 'task', protocol: protocol(), snapshot, mode: 'other' })).toThrow();
  expect(() => createSeasonProgressProtocol(snapshot, { ...options, sessionToken: -1 })).toThrow();
  expect(() => validateSeasonProgressStart({ taskId: 'other', protocol: protocol(), snapshot })).toThrow();
  expect(() => validateSeasonProgressStart({ taskId: 'task', protocol: { ...protocol(), extra: true }, snapshot })).toThrow();
});

let annual;
beforeAll(() => { annual = initialWorld(20261129); });
it('retains the real annual identity and admits only the formal supported range', () => {
  const before = structuredClone(annual);
  const p = createSeasonProgressProtocol(annual, options);
  expect(p).toMatchObject({ economyMode: 'annual', saveId: annual.saveId, epoch: annual.contractEconomy.epoch,
    baseRevision: annual.contractEconomy.revision, year: 2026, startGameDay: 1 });
  expect(validateSeasonProgressStart({ taskId: 'task', protocol: p, snapshot: annual, count: 1 })).toEqual(p);
  expect(() => validateSeasonProgressStart({ taskId: 'task', protocol: p, snapshot: annual })).toThrow();
  expect(annual).toEqual(before);
});

it.each(['engine', 'epoch'])('never downgrades an annual world with missing %s', field => {
  const w = structuredClone(annual); delete w.contractEconomy[field];
  expect(() => createSeasonProgressProtocol(w, options)).toThrow();
});
