import { annualGameCount } from '../engine/annualGameProgress';
import { SEASON_GAMES } from '../constants';
import { contractEconomyMode } from '../engine/contractEconomy';

export const SEASON_PROGRESS_PROTOCOL_VERSION = 1;
export const ANNUAL_PROGRESS_UNAVAILABLE = '新契約制度の通常試合はまだ接続されていません。現在の正式セーブを保持したまま、対応版をお待ちください。';

// The batch core is also used by the gated annual validation CLI. That pure
// simulation is not a saveable annual candidate: its clock/decisions/receipts
// still need a formal producer. Never send it through the legacy UI adoption.
export function assertSeasonProgressSupported(world) {
  if (contractEconomyMode(world) === 'annual') throw new Error(ANNUAL_PROGRESS_UNAVAILABLE);
}

const fields = ['protocolVersion', 'taskId', 'economyMode', 'saveId', 'epoch', 'baseRevision',
  'sessionToken', 'year', 'startGameDay', 'myId'];
const validId = value => typeof value === 'string' && value.trim().length > 0;
const counter = value => Number.isSafeInteger(value) && value >= 0;

function inspectProtocol(protocol) {
  if (!protocol || Object.keys(protocol).length !== fields.length
    || fields.some(key => !Object.hasOwn(protocol, key))
    || protocol.protocolVersion !== SEASON_PROGRESS_PROTOCOL_VERSION
    || !validId(protocol.taskId) || !validId(protocol.saveId)
    || !['legacy', 'annual'].includes(protocol.economyMode)
    || (protocol.economyMode === 'annual' ? !validId(protocol.epoch) : protocol.epoch !== null)
    || !counter(protocol.baseRevision) || !counter(protocol.sessionToken)
    || !Number.isSafeInteger(protocol.year) || protocol.year < 1 || protocol.year > 9999
    || !Number.isSafeInteger(protocol.startGameDay) || protocol.startGameDay < 1 || protocol.startGameDay > SEASON_GAMES + (protocol.economyMode === 'annual' ? 1 : 0)
    || !(validId(protocol.myId) || counter(protocol.myId)))
    throw new Error('試合進行の識別情報を確認できません。画面を戻してやり直してください。');
}

export function createSeasonProgressProtocol(snapshot, { taskId, sessionToken }) {
  const economyMode = contractEconomyMode(snapshot);
  const protocol = { protocolVersion: SEASON_PROGRESS_PROTOCOL_VERSION, taskId, economyMode,
    saveId: snapshot.saveId, epoch: economyMode === 'annual' ? snapshot.contractEconomy.epoch : null,
    baseRevision: economyMode === 'annual' ? snapshot.contractEconomy.revision : (snapshot.saveRevision ?? 0),
    sessionToken, year: snapshot.year, startGameDay: snapshot.gameDay, myId: snapshot.myId };
  inspectProtocol(protocol);
  return protocol;
}

export function validateSeasonProgressReply(payload, expected) {
  inspectProtocol(payload?.protocol); inspectProtocol(expected);
  if (payload.taskId !== expected.taskId || fields.some(key => payload.protocol[key] !== expected[key]))
    throw new Error('異なるセーブまたは古い試合進行の応答を破棄しました。');
}

export function validateSeasonProgressStart(payload) {
  const { protocol, snapshot, taskId, mode = 'batch' } = payload ?? {};
  inspectProtocol(protocol);
  if (!['batch', 'singleDay'].includes(mode)) throw new Error('未知の試合進行方式です。');
  const expected = createSeasonProgressProtocol(snapshot, { taskId, sessionToken: protocol.sessionToken });
  validateSeasonProgressReply(payload, expected);
  if (protocol.economyMode === 'annual') annualGameCount(snapshot, mode === 'singleDay' ? 1 : payload.count);
  else assertSeasonProgressSupported(snapshot);
  return protocol;
}
