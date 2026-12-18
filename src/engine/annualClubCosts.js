// Immutable #581 price books. New prices require a new policy version; cold
// validation must never reinterpret a purchase using today's mutable settings.
export const STADIUM_POLICY_VERSION = 1;
const priceBooksV1 = { club: Object.freeze([100000,250000,500000]),
  legacy: Object.freeze([5000000,10000000,20000000]) };
function purchaseCost(book, level, version = STADIUM_POLICY_VERSION) {
  if (version !== 1 || !Object.hasOwn(priceBooksV1, book)) throw Error('未対応の球場投資policyです。');
  return priceBooksV1[book][level];
}
import { toAnnualState, fromAnnualState } from './contractEconomy';
import { assessAnnualSpendingChange } from './annualSpending';

const fail = message => { throw Error(message); };
const stable = value => JSON.stringify(value, (_, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const kind = 'upgrade-stadium';
const requestFields = ['kind', 'saveId', 'epoch', 'baseRevision', 'season', 'teamId', 'level'].sort();

export function stadiumInvestmentRequest(world) {
  const t = world.teams.find(t => t.id === world.myId), e = world.contractEconomy;
  return { kind, saveId: world.saveId, epoch: e?.epoch, baseRevision: e?.revision,
    season: world.year, teamId: world.myId, level: t?.stadiumLevel ?? 0 };
}
const requestId = r => JSON.stringify(['club-cost', r.kind, r.saveId, r.epoch, r.baseRevision, r.season, r.teamId, r.level]);
const expenseFor = (r, amountManYen, season) => ({ id: requestId(r), kind: 'stadium', teamId: r.teamId, season, amountManYen });

// Proofs live in the existing transaction history; costs stay in oneOffCosts.
// Check both directions on cold read, including the projected stadium level.
export function inspectStadiumInvestments(world) {
  const e = world.contractEconomy, levels = new Map(), proven = new Set();
  for (const t of e.engine.transactions) {
    if (t.clubInvestment === undefined) continue;
    const p = t.clubInvestment, r = p.request, club = world.teams.find(t => t.id === r?.teamId);
    if (!club || stable(Object.keys(r).sort()) !== stable(requestFields) || r.kind !== kind || r.saveId !== world.saveId || r.epoch !== e.epoch
      || !Number.isSafeInteger(r.baseRevision) || r.baseRevision < 0 || r.baseRevision >= e.revision
      || !Number.isInteger(r.season) || r.season > world.year || r.season < 1
      || !Number.isInteger(r.level) || r.level < 0 || r.level >= 3
      || ![r.season, r.season + 1].includes(p.budgetSeason)
      || t.id !== requestId(r) || t.signature !== stable(r)
      || !['club', 'legacy'].includes(p.priceBook)
      || p.amountManYen !== purchaseCost(p.priceBook, r.level, p.policyVersion === undefined ? 1 : p.policyVersion)
      || levels.has(r.teamId) && levels.get(r.teamId) !== r.level) fail('球場投資の確定履歴が一致しません。');
    const expense = e.engine.spending.oneOffCosts.filter(c => c.id === t.id);
    if (expense.length !== 1 || stable(expense[0]) !== stable(expenseFor(r, p.amountManYen, p.budgetSeason)))
      fail('球場投資と正式支出が一致しません。');
    proven.add(t.id); levels.set(r.teamId, r.level + 1);
  }
  for (const c of e.engine.spending.oneOffCosts) {
    // Existing pre-integration expenses retain their original compatibility.
    if (typeof c.id === 'string' && c.id.startsWith('["club-cost",') && !proven.has(c.id)) fail('球場投資の確定履歴がありません。');
  }
  for (const [teamId, level] of levels) if (world.teams.find(t => t.id === teamId).stadiumLevel !== level)
    fail('球場レベルと正式投資が一致しません。');
}

export function reduceStadiumInvestment(world, request) {
  try {
    const state = toAnnualState(world), e = world.contractEconomy, r = request && { ...request };
    if (!r || stable(Object.keys(r).sort()) !== stable(requestFields)
      || r.kind !== kind || r.saveId !== world.saveId || r.epoch !== e.epoch || r.teamId !== world.myId)
      fail('球場投資のセーブ・球団・入力を確認してください。');
    const id = requestId(r), receipt = state.transactions.find(t => t.id === id);
    if (receipt) {
      if (receipt.signature !== stable(r)) fail('球場投資の操作が一致しません。');
      return { ok: true, world, replayed: true };
    }
    if (r.baseRevision !== e.revision || r.season !== world.year) fail('状態が変更されています。投資内容を確認し直してください。');
    const club = world.teams.find(t => t.id === r.teamId), level = club.stadiumLevel ?? 0;
    if (!Number.isInteger(level) || level < 0 || level >= 3 || r.level !== level) fail('球場レベルが不正か、すでに最高レベルです。');
    const cost = purchaseCost(club.clubFinance ? 'club' : 'legacy', level), spending = { ...state.spending,
      oneOffCosts: [...state.spending.oneOffCosts, expenseFor(r, cost, state.spending.budgetSeason)] };
    const assessment = assessAnnualSpendingChange(state.spending, spending);
    if (!assessment.ok) fail('正式予算の残枠が不足しています。');
    const nextBase = { ...world, contractEconomy: { ...e, revision: e.revision + 1 } };
    const next = fromAnnualState(nextBase, { ...state, economyIdentity: { ...state.economyIdentity, baseRevision: e.revision + 1 }, spending,
      teams: state.teams.map(t => t.id === club.id ? { ...t, stadiumLevel: level + 1 } : t),
      transactions: [...state.transactions, { id, signature: stable(r), clubInvestment: { request: r, policyVersion: STADIUM_POLICY_VERSION, priceBook: club.clubFinance ? 'club' : 'legacy', budgetSeason: spending.budgetSeason, amountManYen: cost } }] });
    return { ok: true, world: next, replayed: false };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}
