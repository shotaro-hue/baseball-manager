import { offerCpuMarket } from './annualCpuMarket';
import { acquisitionRequest, reduceAcquisitionRequest, validateAcquisitionDecisions, dueAcquisitionDecisions, resolveMarketReplies } from './acquisitionDecisions';
import { renewalRequest, reduceRenewalRequest, validateRenewalDecisions, dueRenewalDecisions, resolveRenewalReplies } from './renewalDecisions';
import { validateEconomyClock } from './economyCalendar';
import { contractEconomyMode, toAnnualState, createOffseasonReplyEconomyBatch } from './contractEconomy';
import { snapshotAnnualSpendingProposals } from './annualSpending';
import { requiresYearEndGrowth } from './annualYearEndGrowth';

// Explicit saved-clock boundary for human UI now, day/Worker producers later.
// Both reducers run in one unpublished candidate; a failure returns the original.
export function advanceEconomyDecisions(world, request) {
  try {
    const e = world.contractEconomy;
    if (contractEconomyMode(world) !== 'annual' || request?.saveId !== world.saveId || request.epoch !== e?.epoch
      || !Number.isSafeInteger(request.baseRevision) || request.baseRevision < 0 || request.baseRevision > e.revision
      || Object.keys(request).some(k => !['saveId', 'epoch', 'baseRevision', 'action'].includes(k))
      || request.action?.type !== 'resolve-due' || Object.keys(request.action).length !== 1)
      throw new Error('回答処理のセーブ・世代・revisionを確認してください。');
    validateRenewalDecisions(world); validateAcquisitionDecisions(world); toAnnualState(world);
    // A retry after the entire due batch completed is a read-only acknowledgement.
    // A stale callback must never resolve newly due promises in a newer world.
    if (!dueRenewalDecisions(world).length && !dueAcquisitionDecisions(world).length) return { ok: true, world, replayed: true };
    if (request.baseRevision !== e.revision) throw new Error('回答処理のrevisionが古くなっています。');
    let next = world;
    const batch = e.clock.phase === 'offseason' ? createOffseasonReplyEconomyBatch(world) : null;
    for (const [reduce, envelope, due, resolve] of [[reduceRenewalRequest, renewalRequest, dueRenewalDecisions, resolveRenewalReplies], [reduceAcquisitionRequest, acquisitionRequest, dueAcquisitionDecisions, resolveMarketReplies]]) {
      if (!due(next).length) continue;
      if (batch) {
        const before = next;
        next = resolve(before,(source,command)=>batch.apply(source,command));
        if (next !== before) {
          next = {...next,contractEconomy:{...next.contractEconomy,revision:before.contractEconomy.revision+1}};
          validateRenewalDecisions(next); validateAcquisitionDecisions(next);
        }
        continue;
      }
      const r = reduce(next, envelope(next, { type: 'resolve-due' }));
      if (!r.ok) throw new Error(r.error);
      next = r.world;
    }
    if (next === world) return { ok: true, world, replayed: true };
    if (batch) next = batch.finish(next);
    next = { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } };
    validateRenewalDecisions(next); validateAcquisitionDecisions(next);
    return { ok: true, world: next, replayed: false };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}

// The clock is the receipt for a turn. Exact revision matching makes a second
// click/stale callback a rejection, never another turn or another random draw.
export function offseasonTurnRequest(world) {
  return { saveId: world.saveId, epoch: world.contractEconomy?.epoch,
    baseRevision: world.contractEconomy?.revision, action: { type: 'advance-offseason-turn' } };
}

// Read-only shared guidance for the reducer and contract screen. Existing
// promises may still reach their saved answers before growth is available.
export function offseasonTurnGrowthIssue(world) {
  return requiresYearEndGrowth(world) && !world.contractEconomy.decisions.some(d => d.status === 'pending'
    && d.teamId === world.myId && ['human-renewal', 'human-acquisition'].includes(d.kind))
    ? '先に期末引退判断を確定し、年度末成長・要求年俸を保存してください。回答待ちのない成長保存前はターンを進められません。'
    : null;
}

export function advanceOffseasonTurn(world, request) {
  const original = world;
  try {
    const e = world.contractEconomy;
    if (e?.mode !== 'annual' || request?.saveId !== world.saveId || request.epoch !== e?.epoch
      || !Number.isSafeInteger(request.baseRevision) || request.baseRevision !== e.revision || !Number.isSafeInteger(e.revision + 1)
      || Object.keys(request).some(k => !['saveId', 'epoch', 'baseRevision', 'action'].includes(k))
      || request.action?.type !== 'advance-offseason-turn' || Object.keys(request.action).length !== 1)
      throw new Error('ターン進行のセーブ・世代・revisionを確認してください。');
    // Share the existing immutable ledger and proposal/answer records, while
    // preserving mutable candidate lists and budget/cost metadata. Every derived
    // plan still rechecks those fields; cold/CAS/Worker inputs revalidate.
    const snapshot = snapshotAnnualSpendingProposals(e.engine.spending);
    world = { ...world, contractEconomy: { ...e, engine: { ...e.engine,
      spending: { ...e.engine.spending, ledger: snapshot.ledger,
        reservations: [...snapshot.reservations], resolvedReservations: [...snapshot.resolvedReservations] } } } };
    toAnnualState(world); validateRenewalDecisions(world); validateAcquisitionDecisions(world);
    if (e.clock.phase !== 'offseason' || e.clock.offseasonTurn >= 37)
      throw new Error('オフのターン進行は第37ターンまでです。届いた回答・未解決案件を確認してください。');
    const growthIssue = offseasonTurnGrowthIssue(world);
    if (growthIssue) throw new Error(growthIssue);
    const resolve = source => {
      if (!dueRenewalDecisions(source).length && !dueAcquisitionDecisions(source).length) return source;
      const r = advanceEconomyDecisions(source, acquisitionRequest(source, { type: 'resolve-due' }));
      if (!r.ok) throw new Error(r.error);
      return r.world;
    };
    // Honour already-due replies at their current clock (also old dueDate
    // promises). Then resolve the newly due batch before publishing anything.
    let next = world, marketReport = null;
    // Old annual saves retain their existing promises until CPU contract
    // preparation is explicitly completed; never infer/migrate it on load.
    if (e.engine.transactions.some(t => t.cpuContracts?.season === world.year)) {
      const bids = offerCpuMarket(next);
      if (!bids.ok) throw new Error(bids.error);
      next = bids.world; marketReport = bids.report ?? null;
    }
    next = resolve(next);
    next = resolve({ ...next, contractEconomy: { ...next.contractEconomy,
      clock: { ...e.clock, offseasonTurn: e.clock.offseasonTurn + 1 } } });
    next = { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } };
    validateEconomyClock(next, world); validateRenewalDecisions(next); validateAcquisitionDecisions(next);
    return { ok: true, world: next, replayed: false, marketReport };
  } catch (error) { return { ok: false, world: original, replayed: false, error: error.message }; }
}
