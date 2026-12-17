import { createSeasonContract, validateSeasonContract, isLegacyOpening, employmentContractId, normalizeEmploymentContract } from './seasonContract';
import { parseContractDate, registrationDateAllowed } from './contractCalendar';
import { salaryForPeriodManYen } from './monthlyPayroll';
import { MIN_SALARY_SHIHAKA } from '../constants';

// Unconnected GM-01 foundation. Persist only original terms and transaction
// boundaries; payer intervals, salary schedules and annual totals are derived.
const fail = message => { throw new Error(message || '契約負担台帳を確認してください。'); };
const id = value => (typeof value === 'string' && value.trim().length > 0) || (Number.isSafeInteger(value) && value >= 0);
const money = value => Number.isSafeInteger(value) && value >= 0;
const yearDate = (year, suffix) => `${String(year).padStart(4, '0')}-${suffix}`;
const add = (a, b) => { const n = a + b; if (!Number.isSafeInteger(n) || n < 0) fail('給与負担の合計が不正です。'); return n; };

function normalize(action) {
  if (!action || !id(action.id) || !id(action.teamId)) fail();
  const d = parseContractDate(action.effectiveDate);
  const base = { id: action.id, type: action.type, teamId: action.teamId, effectiveDate: action.effectiveDate };
  if (action.type === 'legacy-opening') {
    const contract = normalizeEmploymentContract(action.contract);
    if (!isLegacyOpening(contract) || action.id !== contract.openingId || action.teamId !== contract.teamId || action.effectiveDate !== contract.observedDate) fail();
    return { ...base, contract };
  }
  if (action.type === 'sign') {
    validateSeasonContract(action.contract);
    const contract = createSeasonContract(action.contract);
    if (d.year !== contract.startSeason || d.month >= 12) fail('契約開始日と効力年度が一致しません。');
    if (contract.purpose === 'renewal') {
      if (action.effectiveDate !== yearDate(contract.startSeason, '02-01')) fail('更改は対象年度の2月1日から有効です。');
    } else if (!registrationDateAllowed(contract.startSeason, action.effectiveDate)) fail('新規登録期限を過ぎています。');
    return { ...base, contract };
  }
  if (!id(action.contractId)) fail();
  const next = { ...base, contractId: action.contractId };
  if (action.type === 'transfer') {
    if (!id(action.toTeamId) || action.toTeamId === action.teamId) fail();
    return { ...next, toTeamId: action.toTeamId };
  }
  if (action.type === 'increase' || action.type === 'convert-to-controlled') {
    if (!money(action.annualSalaryManYen)) fail();
    return { ...next, annualSalaryManYen: action.annualSalaryManYen };
  }
  if (action.type === 'end') {
    if (!['release', 'retirement', 'posting'].includes(action.reason) || !['retain', 'waive'].includes(action.settlement)) fail('終了理由と残債の合意が未確認です。');
    const agreement = action.terminationAgreement;
    if (agreement !== undefined && (!agreement || !id(agreement.id) || agreement.agreedDate > action.effectiveDate
      || Object.keys(agreement).some(k => !['id', 'agreedDate'].includes(k)))) fail('新しい解除合意の日付・IDを確認してください。');
    if (agreement !== undefined) parseContractDate(agreement.agreedDate);
    return { ...next, reason: action.reason, settlement: action.settlement,
      ...(agreement !== undefined ? { terminationAgreement: { id: agreement.id, agreedDate: agreement.agreedDate } } : {}) };
  }
  fail('取引の種類が無効です。');
}

const opening = record => normalize({ id: record.actionId, type: isLegacyOpening(record.contract) ? 'legacy-opening' : 'sign', teamId: record.initialTeamId,
  effectiveDate: record.effectiveDate, contract: record.contract });
const signature = action => JSON.stringify(normalize(action));

function projectRecord(record) {
  if (!record || !Array.isArray(record.changes)) fail();
  const first = opening(record), c = first.contract, endDate = yearDate(c.endSeason, '12-01');
  const actions = [first];
  const view = { contract: c, effectiveDate: first.effectiveDate, employmentEndDate: endDate,
    liabilityEndDate: endDate, lastDate: first.effectiveDate, ended: false,
    payers: [{ teamId: first.teamId, startDate: first.effectiveDate, endDate }],
    rates: [{ startDate: first.effectiveDate, annualSalaryManYen: isLegacyOpening(c) ? c.observedAnnualSalaryManYen : c.annualSalaryManYen }],
    registrations: [{ startDate: first.effectiveDate, registrationType: c.registrationType }] };
  for (const raw of record.changes) {
    const action = normalize(raw), date = action.effectiveDate, current = view.payers.at(-1);
    actions.push(action);
    if (action.terminationAgreement && action.terminationAgreement.agreedDate < view.lastDate)
      fail('解除合意は現在の雇用・給与条件の確定後に記録してください。');
    if (['sign', 'legacy-opening'].includes(action.type) || action.contractId !== employmentContractId(c) || view.ended
      || date < view.lastDate || date >= endDate || current.teamId !== action.teamId) fail('取引日または給与負担者が変わっています。');
    if (['transfer', 'increase', 'convert-to-controlled'].includes(action.type)) {
      if (!registrationDateAllowed(parseContractDate(date).year, date)) fail('登録・移籍期限を過ぎています。');
    }
    if (action.type === 'transfer') {
      if (date === current.startDate) view.payers[view.payers.length - 1] = { ...current, teamId: action.toTeamId };
      else view.payers.splice(view.payers.length - 1, 1, { ...current, endDate: date }, { teamId: action.toTeamId, startDate: date, endDate });
    } else if (action.type === 'increase' || action.type === 'convert-to-controlled') {
      const rate = view.rates.at(-1);
      if (action.type === 'convert-to-controlled') {
        if (view.registrations.at(-1).registrationType !== 'development') fail('育成区分を記録した契約だけを支配下へ転換できます。');
        if (action.annualSalaryManYen < MIN_SALARY_SHIHAKA || action.annualSalaryManYen < rate.annualSalaryManYen) fail('支配下最低年俸と既存年俸を下回る転換はできません。');
        view.registrations.push({ startDate: date, registrationType: 'controlled' });
      } else if (action.annualSalaryManYen <= rate.annualSalaryManYen) fail('期中の変更で既存年俸を引き下げることはできません。');
      const next = { startDate: date, annualSalaryManYen: action.annualSalaryManYen };
      if (date === rate.startDate) view.rates[view.rates.length - 1] = next;
      else view.rates.push(next);
    } else {
      if (isLegacyOpening(c) && action.settlement === 'waive' && !action.terminationAgreement) fail('旧契約の残額放棄には新しく記録した解除合意が必要です。');
      if (action.reason === 'release' && c.guaranteed && action.settlement !== 'retain') fail('保証契約の残債を球団都合で取り消すことはできません。');
      view.employmentEndDate = date;
      view.liabilityEndDate = action.settlement === 'waive' ? date : endDate;
      view.ended = true;
    }
    view.lastDate = date;
  }
  return { ...view, actions };
}

function rowsFor(view) {
  const c = view.contract, totals = new Map();
  for (let season = isLegacyOpening(c) ? c.observedSeason + 1 : c.startSeason; season <= c.endSeason; season++) {
    for (const payer of view.payers) for (let i = 0; i < view.rates.length; i++) {
      const rate = view.rates[i], rateEnd = view.rates[i + 1]?.startDate ?? yearDate(c.endSeason, '12-01');
      for (const [kind, kindStart, kindEnd] of [
        ['salary', view.effectiveDate, view.employmentEndDate],
        ['guarantee', view.employmentEndDate, view.liabilityEndDate],
      ]) {
        const start = [payer.startDate, rate.startDate, kindStart, yearDate(season, '02-01')].sort().at(-1);
        const end = [payer.endDate, rateEnd, kindEnd, view.liabilityEndDate, yearDate(season, '12-01')].sort()[0];
        if (start >= end) continue;
        const amount = salaryForPeriodManYen(rate.annualSalaryManYen, season, start, end);
        const key = JSON.stringify([payer.teamId, season, kind]);
        const row = totals.get(key) ?? { contractId: employmentContractId(c), playerId: c.playerId, teamId: payer.teamId, season, kind, amountManYen: 0 };
        totals.set(key, { ...row, amountManYen: add(row.amountManYen, amount) });
      }
    }
  }
  const rows = [...totals.values()];
  rows.reduce((total, row) => add(total, row.amountManYen), 0);
  return rows;
}

// Opt-in, private immutable records for a multi-transaction candidate. Mutable
// saves never enter this cache: snapshots clone and recursively freeze records.
// Whole-ledger identity/overlap validity is established by full inspection or
// by checking a new sign against the unchanged, privately validated records.
const snapshotViews = new WeakMap();
const snapshotLedgers = new WeakMap();
export const isContractLedgerSnapshotRecord = record => snapshotViews.has(record);
function freezeSnapshot(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeSnapshot); Object.freeze(value);
  }
  return value;
}
export function snapshotContractLedger(ledger) {
  if (snapshotLedgers.has(ledger)) return ledger;
  const { records, ...metadata } = ledger;
  const snapshot = freezeSnapshot({ ...structuredClone(metadata), records: records.map(record =>
    snapshotViews.has(record) ? record : freezeSnapshot(structuredClone(record))) });
  // Validate the exact isolated copy once, including all cross-record IDs and
  // overlaps. Its normalized projections are detached from mutable inputs.
  const views = freezeSnapshot(viewsFor(snapshot));
  snapshot.records.forEach((record, i) => { if (!snapshotViews.has(record)) snapshotViews.set(record, views[i]); });
  snapshotLedgers.set(snapshot, views);
  return snapshot;
}

// Exact immutable identity only; callers cannot mark a mutable ledger trusted.
export const isContractLedgerSnapshot = ledger => snapshotLedgers.has(ledger);

// A sign appends one record to a privately validated, deeply frozen ledger.
// Reuse its unchanged views and check every new cross-record relationship,
// without rebuilding ID sets and sorting all players' old intervals again.
function appendSnapshotSign(ledger, next) {
  const previous = snapshotLedgers.get(ledger), record = freezeSnapshot(structuredClone(next.records.at(-1)));
  const view = projectRecord(record), action = view.actions[0], player = view.contract.playerId;
  const contractId = String(employmentContractId(view.contract)), actionId = String(action.id);
  const playerId = String(player), teamId = String(action.teamId);
  let playerCollision = false, contractDuplicate = false, teamCollision = false, actionDuplicate = false, overlap = false;
  for (const old of previous) {
    const oldPlayer = old.contract.playerId;
    if (String(oldPlayer) === playerId && oldPlayer !== player) playerCollision = true;
    if (String(employmentContractId(old.contract)) === contractId) contractDuplicate = true;
    for (const oldAction of old.actions) {
      if (String(oldAction.teamId) === teamId && oldAction.teamId !== action.teamId
        || oldAction.type === 'transfer' && String(oldAction.toTeamId) === teamId && oldAction.toTeamId !== action.teamId) teamCollision = true;
      if (String(oldAction.id) === actionId) actionDuplicate = true;
    }
    if (oldPlayer === player && old.effectiveDate < old.employmentEndDate && view.effectiveDate < view.employmentEndDate
      && old.effectiveDate < view.employmentEndDate && view.effectiveDate < old.employmentEndDate) overlap = true;
  }
  if (playerCollision) fail('識別IDの型が衝突しています。');
  if (contractDuplicate) fail('契約IDが重複しています。');
  if (teamCollision) fail('識別IDの型が衝突しています。');
  if (actionDuplicate) fail('取引IDが重複しています。');
  const projected = freezeSnapshot({ ...view, rows: rowsFor(view) });
  if (overlap) fail('同一選手の契約期間が重複しています。');
  const { records, ...metadata } = next;
  const snapshot = freezeSnapshot({ ...structuredClone(metadata), records: [...ledger.records, record] });
  snapshotViews.set(record, projected);
  snapshotLedgers.set(snapshot, Object.freeze([...previous, projected]));
  return snapshot;
}

function viewsFor(ledger) {
  if (snapshotLedgers.has(ledger)) return snapshotLedgers.get(ledger);
  if (!ledger || ![1, 2].includes(ledger.version) || !Array.isArray(ledger.records)
    || !Number.isInteger(ledger.closedThroughSeason) || ledger.closedThroughSeason < 0 || ledger.closedThroughSeason > 9999) fail();
  const contractIds = new Set(), actionIds = new Set(), byPlayer = new Map(), views = [];
  const playerIds = new Map(), teamIds = new Map(), agreementIds = new Set();
  const typedId = (value, seen) => {
    if (seen.has(String(value)) && seen.get(String(value)) !== value) fail('識別IDの型が衝突しています。');
    seen.set(String(value), value);
  };
  for (const record of ledger.records) {
    if (isLegacyOpening(record?.contract) && ledger.version !== 2) fail('開始残高には台帳v2が必要です。');
    const cached = snapshotViews.get(record);
    const view = cached ?? projectRecord(record), { actions } = view;
    typedId(view.contract.playerId, playerIds);
    if (contractIds.has(String(employmentContractId(view.contract)))) fail('契約IDが重複しています。');
    contractIds.add(String(employmentContractId(view.contract)));
    for (const action of actions) {
      typedId(action.teamId, teamIds);
      if (action.type === 'transfer') typedId(action.toTeamId, teamIds);
      if (actionIds.has(String(action.id))) fail('取引IDが重複しています。');
      actionIds.add(String(action.id));
      if (action.terminationAgreement) {
        const agreementId = String(action.terminationAgreement.id);
        if (agreementIds.has(agreementId)) fail('解除合意IDが複数の終了取引で重複しています。');
        agreementIds.add(agreementId);
      }
    }
    const list = byPlayer.get(view.contract.playerId) ?? [];
    if (view.effectiveDate < view.employmentEndDate) list.push(view);
    byPlayer.set(view.contract.playerId, list);
    views.push(cached ?? { ...view, rows: rowsFor(view) });
  }
  for (const list of byPlayer.values()) {
    list.sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate));
    for (let i = 1; i < list.length; i++) if (list[i].effectiveDate < list[i - 1].employmentEndDate) fail('同一選手の契約期間が重複しています。');
  }
  return views;
}

export const createContractLedger = () => ({ version: 1, closedThroughSeason: 0, records: [] });
export function validateContractLedger(ledger) { viewsFor(ledger); return true; }
export function contractLiabilityRows(ledger) { return viewsFor(ledger).flatMap(view => view.rows); }

export function applyContractLedgerAction(ledger, input) {
  validateContractLedger(ledger);
  const action = normalize(input);
  if (action.type === 'legacy-opening') fail('開始残高は移行候補でのみ生成できます。');
  for (const record of ledger.records) {
    const previous = record.actionId === action.id ? opening(record) : record.changes.find(a => a.id === action.id);
    if (previous) {
      if (signature(previous) !== signature(action)) fail('同じ取引IDの条件が変わっています。');
      return ledger;
    }
  }
  if (parseContractDate(action.effectiveDate).year <= ledger.closedThroughSeason) fail('閉じた年度へ取引を追加できません。');
  let records;
  if (action.type === 'sign') records = [...ledger.records, { contract: action.contract, actionId: action.id,
    initialTeamId: action.teamId, effectiveDate: action.effectiveDate, changes: [] }];
  else {
    if (!ledger.records.some(r => employmentContractId(r.contract) === action.contractId)) fail('対象契約が見つかりません。');
    records = ledger.records.map(r => employmentContractId(r.contract) === action.contractId ? { ...r, changes: [...r.changes, action] } : r);
  }
  const next = { ...ledger, records };
  // Keep the private immutable candidate path intact across its next action.
  // New signs retain the old snapshot proof and check all new relationships.
  // Other changes use full snapshot inspection; ordinary/cold ledgers retain
  // the mutable public result and full validation.
  if (snapshotLedgers.has(ledger)) return action.type === 'sign' ? appendSnapshotSign(ledger, next) : snapshotContractLedger(next);
  validateContractLedger(next);
  return next;
}

export function closeContractLedgerThrough(ledger, season) {
  validateContractLedger(ledger);
  if (!Number.isInteger(season) || season < ledger.closedThroughSeason || season < 1 || season > 9999) fail('締め年度を確認してください。');
  return season === ledger.closedThroughSeason ? ledger : { ...ledger, closedThroughSeason: season };
}

export function isContractLedgerExtension(before, after) {
  validateContractLedger(before); validateContractLedger(after);
  if (before === after) return true;
  if (after.version !== before.version || after.closedThroughSeason < before.closedThroughSeason) return false;
  const beforeById = new Map(before.records.map(r => [employmentContractId(r.contract), r]));
  const afterById = new Map(after.records.map(r => [employmentContractId(r.contract), r]));
  for (const record of after.records) {
    const old = beforeById.get(employmentContractId(record.contract));
    if (!old && (isLegacyOpening(record.contract) || parseContractDate(record.effectiveDate).year <= before.closedThroughSeason)) return false;
    if (record.changes.slice(old?.changes.length ?? 0).some(action => parseContractDate(action.effectiveDate).year <= before.closedThroughSeason)) return false;
  }
  return before.records.every(old => {
    const next = afterById.get(employmentContractId(old.contract));
    if (next === old) return true;
    return next && JSON.stringify(opening(old)) === JSON.stringify(opening(next)) && next.changes.length >= old.changes.length
      && old.changes.every((action, i) => signature(action) === signature(next.changes[i]));
  });
}

/** Current employment, independent of retained guarantee liability. */
export function contractEmploymentAt(ledger, date) {
  parseContractDate(date);
  return employmentAt(viewsFor(ledger), date);
}

// One validated, synchronous snapshot for an annual budget's several dates.
// Mutable/cold-loaded input is validated on every call. Only explicitly
// cloned, deeply frozen candidate snapshots reuse per-record projections.
export function contractEmploymentsAt(ledger, dates) {
  const unique = [...new Set(dates)]; unique.forEach(parseContractDate);
  const views = viewsFor(ledger);
  return new Map(unique.map(date => [date, employmentAt(views, date)]));
}

function employmentAt(views, date) {
  return views.filter(view => view.effectiveDate <= date && date < view.employmentEndDate).map(view => {
    const payer = view.payers.find(p => p.startDate <= date && date < p.endDate);
    const rate = view.rates.filter(r => r.startDate <= date).at(-1);
    const registration = view.registrations.filter(r => r.startDate <= date).at(-1);
    return { contract: view.contract, teamId: payer.teamId, annualSalaryManYen: rate.annualSalaryManYen,
      ...(registration.registrationType !== undefined ? { registrationType: registration.registrationType } : {}) };
  });
}
