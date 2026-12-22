import { contractEconomyMode, reduceEconomyCommand, toAnnualState, createCpuAcquisitionEconomyBatch } from './contractEconomy';
import { createSeasonContract } from './seasonContract';
import { isIkuseiPlayer } from './rosterCapacity';
import { validateMarketPlayer, acquisitionDecisionPlayerIssue, evaluateAcquisitionOffer } from './annualAcquisitions';
import { economyRandomContext } from './economyRandom';
import { replyTiming, isDecisionDue } from './decisionClock';

const kind = 'human-acquisition';
const fail = message => { throw new Error(message); };
const stable = value => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const key = (...parts) => JSON.stringify([kind, ...parts]);
const cpuKind = 'cpu-acquisition';
const isAcquisition = d => [kind, cpuKind].includes(d?.kind);
const dkey = (d, ...parts) => JSON.stringify([d.kind, ...parts]);
const decisionId = r => r.action.teamId === undefined ? key(r.saveId, r.epoch, r.baseRevision, r.action.playerId)
  : JSON.stringify([cpuKind, r.saveId, r.epoch, r.baseRevision, r.action.teamId, r.action.playerId]);
const fixed = ({ status, resolvedClock, resolutionRequest, resolutionTransactionId, failureReason, winnerProposalId, ...d }) => d;
const evidence = d => ({ proposalId: d.proposalId, status: d.status, resolvedClock: d.resolvedClock,
  ...(d.resolutionRequest ? { resolutionRequest: d.resolutionRequest } : {}),
  ...(d.failureReason ? { failureReason: d.failureReason } : {}),
  ...(d.winnerProposalId ? { winnerProposalId: d.winnerProposalId } : {}) });
const resolutions = { accepted: 'accepted', rejected: 'rejected', cancelled: 'cancelled', replaced: 'cancelled', expired: 'cancelled', invalidated: 'cancelled', lost: 'lost' };
const expired = (d, clock) => d.season !== clock.season || (d.offeredClock.phase === 'offseason'
  ? clock.phase !== 'offseason' || clock.offseasonTurn > d.deadlineTurn
  : clock.date > `${d.season}-07-31` || clock.phase === 'offseason');
const due = (d, clock) => expired(d, clock) || isDecisionDue(d, clock);

export function acquisitionRequest(world, action) {
  return { saveId: world.saveId, epoch: world.contractEconomy?.epoch,
    baseRevision: world.contractEconomy?.revision, action: structuredClone(action) };
}
function inspectRequest(r, cpu = false) {
  const fields = { offer: ['playerId', 'salary', 'years', 'replaceProposalId', ...(cpu ? ['teamId'] : [])], cancel: ['proposalId'], 'resolve-due': [] }, a = r?.action;
  if (!r || Object.keys(r).some(k => !['saveId', 'epoch', 'baseRevision', 'action'].includes(k))
    || !Number.isSafeInteger(r.baseRevision) || r.baseRevision < 0 || !a || !Object.hasOwn(fields, a.type)
    || Object.keys(a).some(k => k !== 'type' && !fields[a.type].includes(k))) fail('市場交渉の操作・入力項目を確認してください。');
  if (cpu && (a.type !== 'offer' || a.teamId === undefined || a.replaceProposalId !== undefined)) fail('CPU市場提示の対象を確認してください。');
  if (a.type === 'offer' && (!Number.isSafeInteger(a.salary) || a.salary <= 0
    || !Number.isInteger(a.years) || a.years < 1 || a.years > 3)) fail('年俸は整数の万円、契約年数は1〜3年で提示してください。');
}
export function dueAcquisitionDecisions(world) {
  const e = world.contractEconomy;
  return (e?.decisions ?? []).filter(d => isAcquisition(d)
    && d.status === 'pending' && due(d, e.clock));
}

function rankedMarketOffers(world, playerId) {
  const e = world.contractEconomy;
  const tie = d => economyRandomContext(e.randomRoot,
    { saveId: world.saveId, epoch: e.epoch, season: d.season, subjectId: d.playerId,
      operationId: JSON.stringify([e.engine.spending.reservations.find(h => h.proposal.id === d.proposalId)?.proposal.marketEntry.id, d.teamId]) },
    'fa-market-choice').random();
  return e.decisions.filter(d => isAcquisition(d) && d.status === 'pending' && d.playerId === playerId
    && d.willAccept && !expired(d, e.clock))
    .sort((a,b) => b.score-a.score || tie(b)-tie(a) || stable(a.teamId).localeCompare(stable(b.teamId)));
}

// Read-only UI guidance from the same ordering as resolution. A saved due time
// is still honoured, but a stronger offer may be awaiting its promised reply.
export function acquisitionReplyAvailability(world) {
  const ready = [], held = [], best = new Map(), clock = world.contractEconomy?.clock;
  for (const d of dueAcquisitionDecisions(world)) {
    if (!best.has(d.playerId)) best.set(d.playerId, rankedMarketOffers(world, d.playerId)[0]);
    const winner = best.get(d.playerId);
    (d.willAccept && !expired(d, clock) && winner && !due(winner, clock) ? held : ready).push(d);
  }
  return { ready, held };
}

function withDecision(world, d) {
  const e = world.contractEconomy, pending = d.status === 'pending';
  const labels = { pending: '回答待ち', accepted: '受諾', rejected: '辞退', cancelled: '取消', replaced: '差替済み', expired: '期限切れ', invalidated: '条件変更により失効', lost: '他球団と契約（獲得競争で敗北）' };
  const id = dkey(d, 'mail', d.proposalId), a = d.request.action;
  const mail = { id, type: 'economy_acquisition_reply', read: false, resolved: !pending,
    economyProposalId: d.proposalId, title: `【市場交渉】${d.playerName}`, from: `${d.playerName} / 代理人`,
    dateLabel: `${d.season}年`, body: `${labels[d.status]}：年俸${a.salary}万円・${a.years}年。`
      + (d.status === 'accepted' && d.offeredClock.phase === 'offseason' ? '翌春の加入待ちです。必要な補償は別途精算します。' : '')
      + (d.failureReason ?? '') };
  const receiptId = pending ? dkey(d, 'offer', d.proposalId) : d.resolutionTransactionId;
  return { ...world, mailbox: d.kind === cpuKind ? world.mailbox : [...world.mailbox.filter(m => m.id !== id), mail], contractEconomy: { ...e,
    decisions: e.decisions.some(n => n.kind === d.kind && n.proposalId === d.proposalId)
      ? e.decisions.map(n => n.kind === d.kind && n.proposalId === d.proposalId ? d : n) : [...e.decisions, d],
    engine: { ...e.engine, transactions: e.engine.transactions.map(t => t.id !== receiptId ? t : { ...t,
      ...(pending ? { acquisitionDecision: fixed(d) } : d.status === 'lost' ? { acquisitionCompetition: [...(t.acquisitionCompetition ?? []), evidence(d)] } : { acquisitionResolution: evidence(d) }) }) } } };
}
const native = (world, transaction) => reduceEconomyCommand(world, { saveId: world.saveId,
  epoch: world.contractEconomy.epoch, baseRevision: world.contractEconomy.revision, transaction });
const resultWorld = r => { if (!r.ok) fail(r.error); return r.world; };

export function validateAcquisitionDecisions(world) {
  const e = world.contractEconomy;
  if (e?.mode !== 'annual') return true;
  const seen = new Set();
  for (const d of e.decisions) {
    if (d?.kind === 'human-renewal') continue;
    if (!isAcquisition(d)) fail('未対応の市場回答予定です。');
    inspectRequest(d.request, d.kind === cpuKind);
    const r = d.request, a = r.action;
    const hold = [...e.engine.spending.reservations, ...e.engine.spending.resolvedReservations]
      .find(h => h.kind === 'offer' && h.proposal.id === d.proposalId), p = hold?.proposal;
    if (d.version !== 1 || a.type !== 'offer' || r.saveId !== world.saveId || r.epoch !== e.epoch
      || r.baseRevision >= e.revision || d.proposalId !== decisionId(r) || seen.has(d.proposalId)
      || !p || !p.marketEntry || d.playerId !== a.playerId || d.playerId !== p.contract.playerId
      || (d.kind === cpuKind ? d.teamId === world.myId || a.teamId !== d.teamId || d.offeredClock.phase !== 'offseason' : d.teamId !== world.myId)
      || d.teamId !== p.teamId || d.season !== p.contract.signedSeason || d.playerName === undefined
      || a.salary !== p.contract.annualSalaryManYen || a.years !== p.contract.termYears || p.contract.guaranteed !== true
      || !d.evaluation?.valid || typeof d.evaluation.accepted !== 'boolean' || d.willAccept !== d.evaluation.accepted
      || !Number.isInteger(d.score) || d.score < 0 || d.score > 100 || d.score !== d.evaluation.score
      || !Number.isFinite(d.demand?.demandSalary) || d.demand.demandSalary <= 0
      || !Number.isFinite(d.demand?.minAcceptSalary) || d.demand.minAcceptSalary <= 0
      || d.offeredClock?.season !== d.season || d.offeredClock.date !== p.offeredDate
      || d.offeredClock.phase !== p.contract.agreementPhase
      || !Number.isSafeInteger(d.offeredClock.offseasonTurn) || d.offeredClock.offseasonTurn < 0
      || stable(replyTiming(d.offeredClock, d.score)) !== stable({ dueDate: d.dueDate, dueTurn: d.dueTurn, deadlineTurn: d.deadlineTurn })
      || (d.status === 'pending' ? hold.resolution !== undefined
        : !Object.hasOwn(resolutions, d.status) || hold.resolution !== resolutions[d.status])) fail('市場の回答予定と留保・契約条件が一致しません。');
    const original = e.engine.transactions.find(t => t.id === dkey(d, 'offer', d.proposalId));
    const command = original && JSON.parse(original.signature);
    if (command?.type !== 'offer-fa' || command.proposal?.id !== d.proposalId
      || stable(original.acquisitionDecision) !== stable(fixed(d))) fail('市場の正式提示記録が見つかりません。');
    if (d.status !== 'pending') {
      const receipt = e.engine.transactions.find(t => t.id === d.resolutionTransactionId);
      const resolved = receipt && JSON.parse(receipt.signature);
      const type = ['accepted', 'lost'].includes(d.status) ? 'accept-fa' : d.status === 'rejected' ? 'reject-fa' : 'cancel-fa';
      if (!d.resolvedClock || resolved?.type !== type || resolved.proposalId !== (d.status === 'lost' ? d.winnerProposalId : d.proposalId)
        || (d.status === 'lost' ? !receipt.acquisitionCompetition?.some(x => stable(x) === stable(evidence(d)))
          || !e.engine.spending.resolvedReservations.some(h => h.proposal.id === d.winnerProposalId && h.resolution === 'accepted'
            && h.proposal.contract.playerId === d.playerId) : stable(receipt.acquisitionResolution) !== stable(evidence(d)))
        || (['accepted', 'rejected'].includes(d.status) && (!due(d, d.resolvedClock) || expired(d, d.resolvedClock)))
        || (d.status === 'expired' && !expired(d, d.resolvedClock))) fail('市場回答と取引履歴が一致しません。');
    }
    seen.add(d.proposalId);
  }
  for (const t of e.engine.transactions) {
    let id; try { id = JSON.parse(t.id); } catch { continue; }
    if (Array.isArray(id) && [kind, cpuKind].includes(id[0]) && id[1] === 'offer' && !seen.has(id[2])) fail('市場の回答予定が失われています。');
  }
  return true;
}
export function preservesAcquisitionDecisions(before, after) {
  return before.decisions.filter(isAcquisition).every(d => {
    const n = after.decisions.find(n => n.kind === d.kind && n.proposalId === d.proposalId);
    return n && stable(fixed(d)) === stable(fixed(n)) && (d.status === 'pending' || stable(d) === stable(n));
  });
}

export const reduceAcquisitionRequest = (world, request) => reduceRequest(world, request, false);
// CPU market batches keep their published request identity at the batch root.
// The actual request and every native transaction still use the latest candidate.
export const reduceCpuAcquisitionOffer = (world, request, publicationRevision) => reduceRequest(world, request, true, publicationRevision);

// The entire candidate stays private until its native/world inspections pass.
// Existing single-offer APIs continue to use their full independent admission.
export function reduceCpuAcquisitionOffers(world, actions) {
  try {
    if (!actions.length) return { ok: true, world, replayed: true };
    let next = structuredClone(world);
    validateAcquisitionDecisions(next);
    const batch = createCpuAcquisitionEconomyBatch(next), root = world.contractEconomy.revision;
    for (const action of actions) {
      const r = reduceRequest(next, acquisitionRequest(next, action), true, root, batch);
      if (!r.ok) fail(r.error);
      next = r.world;
    }
    next = batch.finish(next);
    next = { ...next, contractEconomy: { ...next.contractEconomy, revision: root + 1 } };
    validateAcquisitionDecisions(next); toAnnualState(next);
    return { ok: true, world: next, replayed: false };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}

function reduceRequest(world, request, cpu, publicationRevision, batch) {
  try {
    if (contractEconomyMode(world) !== 'annual') fail('新契約制度の市場交渉が必要です。');
    inspectRequest(request, cpu); validateAcquisitionDecisions(world);
    if (!batch) toAnnualState(world);
    const e = world.contractEconomy, a = request.action;
    if (request.saveId !== world.saveId || request.epoch !== e.epoch || request.baseRevision > e.revision)
      fail('市場交渉のセーブ・世代が変更されています。');
    if (publicationRevision !== undefined && (!cpu || !Number.isSafeInteger(publicationRevision)
      || publicationRevision < 0 || publicationRevision > e.revision || request.baseRevision !== e.revision))
      fail('市場交渉のrevisionが古くなっています。再確認してください。');
    const savedRequest = publicationRevision === undefined ? request : { ...request, baseRevision: publicationRevision };
    const teamId = cpu ? a.teamId : world.myId, decisionKind = cpu ? cpuKind : kind;
    if (cpu && (teamId === world.myId || e.clock.phase !== 'offseason' || !world.teams.some(t => t.id === teamId))) fail('自球団の判断をCPUへ委任できません。');
    const own = e.decisions.filter(d => d.kind === decisionKind && d.teamId === teamId);
    const opKey = (...parts) => JSON.stringify([decisionKind, ...parts]);
    if (a.type === 'offer') {
      const replay = own.find(d => d.proposalId === decisionId(savedRequest));
      if (replay) {
        if (stable(replay.request) !== stable(savedRequest)) fail('同じ市場提示IDの条件が変わっています。');
        return { ok: true, world, replayed: true };
      }
    } else if (a.type === 'cancel') {
      if (own.some(d => d.proposalId === a.proposalId && stable(d.resolutionRequest) === stable(request)))
        return { ok: true, world, replayed: true };
    } else if (!dueAcquisitionDecisions(world).length) return { ok: true, world, replayed: true };
    if (request.baseRevision !== e.revision) fail('市場交渉のrevisionが古くなっています。再確認してください。');
    const clock = e.clock;
    let next = world;
    if (a.type === 'offer') {
      if (!['preseason', 'season', 'offseason'].includes(clock.phase) || (clock.phase === 'offseason' && clock.offseasonTurn > 30))
        fail('新しい市場交渉を提示できる期間ではありません。');
      const player = world.faPool.find(p => p.id === a.playerId), team = world.teams.find(t => t.id === teamId);
      const existing = own.find(d => d.playerId === a.playerId && d.status === 'pending');
      if (!player || !team || existing?.proposalId !== a.replaceProposalId) fail('市場選手・差替対象を確認してください。');
      if (existing && due(existing, clock)) fail('回答期日に到達しています。先に回答を確定してください。');
      const entry = validateMarketPlayer(player);
      const issue = acquisitionDecisionPlayerIssue(player);
      if (issue) fail(issue.error);
      const { demand, evaluation, score } = evaluateAcquisitionOffer(player, { salary: a.salary, years: a.years }, team, {
        year: world.year, teams: world.teams,
        awards: world.seasonHistory?.awards?.find(x => x.year === world.year),
        championship: world.seasonHistory?.championships?.find(x => x.year === world.year),
      });
      const proposalId = decisionId(savedRequest);
      const proposal = { id: proposalId, type: 'sign', teamId, offeredDate: clock.date, marketEntry: entry,
        effectiveDate: clock.phase === 'offseason' ? `${world.year + 1}-02-01` : clock.date,
        contract: createSeasonContract({ contractId: opKey('contract', proposalId), playerId: player.id,
          signedSeason: world.year, agreementPhase: clock.phase, purpose: 'acquisition', termYears: a.years,
          annualSalaryManYen: a.salary, guaranteed: true, registrationType: isIkuseiPlayer(player) ? 'development' : 'controlled' }) };
      if (existing) {
        const id = key('replace', proposalId);
        next = withDecision(resultWorld(native(next, { id, type: 'cancel-fa', proposalId: existing.proposalId })),
          { ...existing, status: 'replaced', resolvedClock: { ...clock }, resolutionTransactionId: id });
      }
      next = withDecision(resultWorld(batch ? batch.apply(next, { id: opKey('offer', proposalId), type: 'offer-fa', proposal })
        : native(next, { id: opKey('offer', proposalId), type: 'offer-fa', proposal })),
        { version: 1, kind: decisionKind, proposalId, playerId: player.id, playerName: player.name ?? '選手', teamId,
          season: world.year, request: structuredClone(savedRequest), demand, evaluation, score, willAccept: evaluation.accepted,
          offeredClock: { ...clock }, ...replyTiming(clock, score), status: 'pending' });
    } else if (a.type === 'cancel') {
      const d = own.find(d => d.proposalId === a.proposalId && d.status === 'pending');
      if (!d || due(d, clock)) fail('回答期日に到達した提示・確定済み提示は取り消せません。');
      const id = key('cancel', d.proposalId, request.baseRevision);
      next = withDecision(resultWorld(native(next, { id, type: 'cancel-fa', proposalId: d.proposalId })),
        { ...d, status: 'cancelled', resolvedClock: { ...clock }, resolutionRequest: structuredClone(request), resolutionTransactionId: id });
    } else {
      next = resolveMarketReplies(world);
      if (next === world) return { ok: true, world, replayed: true };
    }
    // One human action is one published revision, including both replacement
    // transactions or a batch of replies. Intermediate worlds are never saved.
    next = { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } };
    validateAcquisitionDecisions(next);
    if (!batch) toAnnualState(next);
    return { ok: true, world: next, replayed: false };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}


// Keep saved consent and reply clocks. A due bidder waits for a stronger live
// offer's promised reply; its terms can still be cancelled/replaced until due.
export function resolveMarketReplies(world, apply = native) {
  const clock = world.contractEconomy.clock;
  let next = world;
  const finish = (d, status, failureReason) => {
    const id = dkey(d, 'reply', d.proposalId);
    let result = apply(next, { id, type: status === 'accepted' ? 'accept-fa' : status === 'rejected' ? 'reject-fa' : 'cancel-fa', proposalId: d.proposalId });
    if (!result.ok) {
      if (status !== 'accepted') fail(result.error);
      status = 'invalidated'; failureReason = result.error;
      result = apply(next, { id, type: 'cancel-fa', proposalId: d.proposalId });
    }
    next = withDecision(resultWorld(result), { ...d, status, resolvedClock: { ...clock }, resolutionTransactionId: id,
      ...(failureReason ? { failureReason } : {}) });
    if (status === 'accepted') {
      const lost = next.contractEconomy.engine.spending.resolvedReservations.filter(h => h.resolution === 'lost').map(h => h.proposal.id);
      for (const loser of next.contractEconomy.decisions.filter(x => isAcquisition(x) && x.status === 'pending' && lost.includes(x.proposalId))) {
        next = withDecision(next, { ...loser, status: 'lost', winnerProposalId: d.proposalId,
          resolvedClock: { ...clock }, resolutionTransactionId: id, failureReason: '選手は他球団の提示を選択しました。' });
      }
    }
  };
  const ids = [...new Set(dueAcquisitionDecisions(world).map(d => d.playerId))].sort((a,b) => stable(a).localeCompare(stable(b)));
  for (const playerId of ids) {
    let pending = () => next.contractEconomy.decisions.filter(d => isAcquisition(d) && d.status === 'pending' && d.playerId === playerId);
    for (const d of pending().filter(d => due(d, clock))) {
      if (expired(d, clock)) finish(d, 'expired', '登録期限または回答期限を過ぎています。');
      else if (!d.willAccept) finish(d, 'rejected');
    }
    // All participants share the saved score; CPU/human and processing order
    // receive no bonus. The stable tie stream never depends on revision.
    for (;;) {
      const offers = rankedMarketOffers(next, playerId);
      const best = offers[0];
      if (!best || !due(best, clock)) break;
      finish(best, 'accepted');
      if (next.contractEconomy.decisions.find(d => d.proposalId === best.proposalId).status === 'accepted') break;
    }
  }
  return next;
}
