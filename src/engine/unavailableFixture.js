import { prepareTeamForGame } from './rosterAutomation';

// Only structured pregame roster validation can create an unplayed result.
// Simulator failures are never converted to forfeits.
export function prepareAnnualFixture(first, second, useDh) {
  const teams = [first, second].map(t => prepareTeamForGame(t, useDh, { strict: false }));
  const unavailable = teams.filter(t => !t.rosterGameValidation.valid)
    .map(t => ({ teamId: t.id, reasons: [...t.rosterGameValidation.errors] }))
    .sort((a,b) => String(a.teamId).localeCompare(String(b.teamId)));
  if (!unavailable.length) return { teams, result: null };
  const both = unavailable.length === 2, firstFailed = !teams[0].rosterGameValidation.valid;
  return { teams, result: { outcome: both ? 'no-contest' : 'forfeit', unavailable,
    score: { my: both ? null : firstFailed ? 0 : 9, opp: both ? null : firstFailed ? 9 : 0 },
    won: !both && !firstFailed, log: [], inningSummary: [] } };
}

export const outcomeFields = result => result?.outcome
  ? { outcome: result.outcome, unavailable: result.unavailable } : {};
export const isNoContest = result => result?.outcome === 'no-contest';
export const resultDrew = result => !isNoContest(result) && result.score.my === result.score.opp;
export function unavailableReason(result, teams = []) {
  return (result?.unavailable ?? []).map(r => `${teams.find(t=>t.id===r.teamId)?.name ?? r.teamId}：${r.reasons.join('、')}`).join(' / ');
}

// Both views must carry the same explicit evidence; null scores never imply a draw.
export function validateRegularResult(a,b,pair) {
  const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
  if(!a||!b||a.myScore!==b.oppScore||a.oppScore!==b.myScore
    ||![pair.homeId,pair.awayId].includes(a.oppId)||![pair.homeId,pair.awayId].includes(b.oppId)||a.oppId===b.oppId
    ||[a,b].some(r=>r.homeId!==pair.homeId||r.awayId!==pair.awayId)
    ||!same(outcomeFields(a),outcomeFields(b)))throw Error('正式試合の両球団結果が一致しません。');
  const noContest=isNoContest(a), unplayed=a.outcome!==undefined;
  if(unplayed) {
    if(!['no-contest','forfeit'].includes(a.outcome)||!Array.isArray(a.unavailable)
      ||a.unavailable.length!==(noContest?2:1)||new Set(a.unavailable.map(r=>r.teamId)).size!==a.unavailable.length
      ||a.unavailable.some(r=>![pair.homeId,pair.awayId].includes(r.teamId)||!Array.isArray(r.reasons)||!r.reasons.length||r.reasons.some(s=>typeof s!=='string'||!s.trim())))throw Error('不成立理由を確認できません。');
    if(noContest ? a.myScore!==null||a.oppScore!==null : ![a.myScore,a.oppScore].every(n=>n===0||n===9)||a.myScore===a.oppScore)throw Error('不成立スコアが一致しません。');
    if(!noContest) {
      // a is an arbitrary team's view: infer its own ID from the opponent.
      const own=a.oppId===pair.homeId?pair.awayId:pair.homeId;
      if(a.unavailable[0].teamId!==(a.myScore===0?own:a.oppId))throw Error('編成不能球団と不戦敗が一致しません。');
    }
  } else if(a.unavailable!==undefined||b.unavailable!==undefined||![a.myScore,a.oppScore].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error('正式試合スコアが不正です。');
  if(a.won!==(!noContest&&a.myScore>a.oppScore)||b.won!==(!noContest&&b.myScore>b.oppScore)
    ||a.drew!==(!noContest&&a.myScore===a.oppScore)||b.drew!==a.drew)throw Error('正式試合の勝敗区分が一致しません。');
  return {noContest,unplayed};
}
