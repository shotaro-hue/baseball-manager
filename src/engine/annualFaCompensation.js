import { toAnnualState, fromAnnualState } from './contractEconomy';
import { applyAnnualTransaction, createFaPersonnelPreview } from './annualTransactions';
import { faProtectionView } from './faProtection';
import { faCashCompensationManYen } from './faCompensation';
import { contractEmploymentAt } from './contractLedger';
import { ownedPlayers } from './renewalRules';
import { nextAnnualRosters } from './annualNextRosters';
import { needsFor, additionValue } from './annualCpuReinforcement';
import { ownedDraftCurrent } from './draftReports';
import { MAX_FA_PROTECTED_PLAYERS } from '../constants';

const fail = message => { throw Error(message); };
const order = (a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b));
const accepted = state => state.spending.resolvedReservations.filter(r => r.kind === 'offer' && r.resolution === 'accepted');

// No UI ledger: obligations, original proposals, protection and move receipts
// are the only sources. The spring builder can use pending/complete directly.
export function faCompensationCases(state) {
  return accepted(state).map(({ proposal: p }) => {
    const record = state.spending.faCompensations?.find(c => c.proposalId === p.id);
    const move = state.faPersonnelMoves?.find(m => m.proposalId === p.id);
    const acquisition = state.acquisitions?.find(a => a.proposalId === p.id);
    const protection = record?.resolution === 'pending' ? faProtectionView(state, { proposalId: p.id }) : null;
    const lost = state.transactions.some(t => t.faPersonnel?.lostProposalIds.includes(p.id));
    const status = !record ? 'exempt' : record.resolution !== 'pending'
      ? (!acquisition?.joinedDate || move && !move.joinedDate ? 'awaiting-spring' : 'settled')
      : lost ? 'renomination' : !protection.submitted ? 'awaiting-protection' : 'awaiting-selection';
    return { proposalId: p.id, proposal: p, teamId: p.teamId, originTeamId: p.marketEntry?.originTeamId,
      record, protection, status, pending: record?.resolution === 'pending',
      cashManYen: record ? faCashCompensationManYen(p) : 0,
      personnelCashManYen: record ? faCashCompensationManYen(p, 'player-and-cash') : 0 };
  });
}
export function faCompensationProgress(state) {
  const cases = faCompensationCases(state), pending = cases.filter(c => c.pending);
  return { cases, pending, complete: pending.length === 0,
    issue: pending.length ? `FA補償が${pending.length}件未精算です。契約画面の「FA補償」で保護名簿・補償方法・人的指名を確認してください。` : null };
}

export function suggestFaProtection(state, proposalId) {
  const view = faProtectionView(state, { proposalId });
  const team = nextAnnualRosters(state).find(t => t.id === view.teamId);
  const people = ownedPlayers(state.teams.find(t => t.id === view.teamId));
  const future = contractEmploymentAt(state.spending.ledger, `${view.season}-02-01`);
  const ranked = view.eligiblePlayerIds.map(id => {
    const p = people.find(p => p.id === id), without = { ...team, players: team.players.filter(p => p.id !== id), farm: team.farm.filter(p => p.id !== id) };
    const value = additionValue(without, p, needsFor(without));
    const employment = future.find(e => e.contract.playerId === id && e.teamId === team.id);
    const salary = employment?.contract.annualSalaryManYen ?? p.salary;
    const score = (employment ? 20 : 0) + value.value + ownedDraftCurrent(p) * .3
      + Math.max(0, (p.potential ?? 50) - ownedDraftCurrent(p)) * ((p.age ?? 27) <= 25 ? .3 : .1)
      - Math.max(0, (p.age ?? 27) - 32) - salary / 5000;
    return { id, score };
  });
  return ranked.sort((a,b) => b.score-a.score || order(a.id,b.id)).slice(0, MAX_FA_PROTECTED_PLAYERS).map(p => p.id);
}

export function faPersonnelCandidates(state, proposalId, priorSelections = []) {
  const c = faCompensationCases(state).find(c => c.proposalId === proposalId && c.pending);
  if (!c?.protection.submitted) return [];
  const source = state.teams.find(t => t.id === c.teamId);
  const team = nextAnnualRosters(state).find(t => t.id === c.originTeamId), needs = needsFor(team);
  const future = contractEmploymentAt(state.spending.ledger, `${c.proposal.contract.startSeason}-02-01`);
  const preview = createFaPersonnelPreview(state);
  return c.protection.candidatePlayerIds.filter(id => !priorSelections.some(s => s.playerId === id)).map(playerId => {
    const player = ownedPlayers(source).find(p => p.id === playerId);
    const employment = future.find(e => e.contract.playerId === playerId);
    const q = preview.quote({ proposalId, teamId: c.originTeamId, playerId }, priorSelections);
    const value = additionValue(team, player, needs);
    const salary = employment?.contract.annualSalaryManYen;
    const years = employment ? employment.contract.endSeason - c.proposal.contract.startSeason + 1 : null;
    // Same needs/current/future assessment as FA recruiting; cash opportunity
    // cost and committed salary make cash-only a real economic choice.
    const score = value.value / (1 + (salary ?? 0) / 5000 + (salary ?? 0) * Math.max(0, (years ?? 1)-1) / 15000)
      - (c.cashManYen - c.personnelCashManYen) / 1000;
    return { player, employment, salary, years, value, score, ok: q.ok, error: q.error, rows: q.rows };
  }).sort((a,b) => Number(b.ok)-Number(a.ok) || b.score-a.score || order(a.player.id,b.player.id));
}

export function compensationRequest(world, action = { type: 'process-cpu' }) {
  return { saveId: world.saveId, epoch: world.contractEconomy?.epoch,
    baseRevision: world.contractEconomy?.revision, action: structuredClone(action) };
}

export function reduceCompensationRequest(world, request) {
  try {
    let state = toAnnualState(world);
    const e = world.contractEconomy, a = request?.action;
    const fields = { protection: ['type','proposalId','protectedPlayerIds'], cash: ['type','proposalId'], personnel: ['type','teamId','selections'], 'process-cpu': ['type'] };
    if (!request || Object.keys(request).length !== 4 || Object.keys(request).some(k => !['saveId','epoch','baseRevision','action'].includes(k))
      || !a || !fields[a.type] || Object.keys(a).length !== fields[a.type].length || Object.keys(a).some(k => !fields[a.type].includes(k))
      || request.saveId !== world.saveId || request.epoch !== e.epoch || request.baseRevision !== e.revision)
      fail('FA補償の操作・セーブ・世代・revisionを確認してください。');
    if (state.phase !== 'offseason' || e.clock.offseasonTurn !== 37 || e.decisions.some(d => d.status === 'pending'))
      fail('第37ターンの正式回答を完了してからFA補償を進めてください。');
    const base = state, blockers = [];
    const apply = (type, payload) => {
      const id = JSON.stringify(['annual-fa-compensation', world.saveId, e.epoch, e.revision, state.transactions.length, type]);
      const r = applyAnnualTransaction(state, { id, type, ...payload });
      if (!r.ok) fail(r.error);
      state = r.state;
      return r;
    };
    if (a.type === 'protection' || a.type === 'cash') {
      const c = faCompensationCases(state).find(c => c.proposalId === a.proposalId && c.pending);
      if (!c || (a.type === 'protection' ? c.teamId : c.originTeamId) !== world.myId) fail('自球団の未処理案件を選んでください。');
      if (a.type === 'protection') apply('submit-fa-protection', { proposalId: c.proposalId, teamId: world.myId, protectedPlayerIds: a.protectedPlayerIds });
      else apply('settle-fa-compensation', { proposalId: c.proposalId, teamId: world.myId, method: 'cash-only' });
    }
    // Protection is final per claim. Never submit the human's suggested list.
    for (const c of faCompensationCases(state).filter(c => c.pending && !c.protection.submitted && c.teamId !== world.myId))
      apply('submit-fa-protection', { proposalId: c.proposalId, teamId: c.teamId, protectedPlayerIds: suggestFaProtection(state, c.proposalId) });
    const groups = [...new Set(faCompensationCases(state).filter(c => c.pending).map(c => c.teamId))];
    let humanApplied = false;
    for (const teamId of groups) {
      // Each successful round removes at least one pending claim. A failed
      // official quote stops this group without switching anybody to cash.
      const limit = faCompensationCases(state).filter(c => c.pending && c.teamId === teamId).length;
      for (let round = 0; round < limit; round++) {
        let group = faCompensationCases(state).filter(c => c.pending && c.teamId === teamId);
        if (!group.length) break;
        const selections = [];
        for (const c of group) {
          if (c.originTeamId === world.myId) continue;
          if (!c.protection.submitted) continue;
          const best = faPersonnelCandidates(state, c.proposalId, selections.filter(s => s.teamId === c.originTeamId)).find(c => c.ok && c.score > 0 && c.value.reasons.length);
          if (best) selections.push({ proposalId: c.proposalId, teamId: c.originTeamId, playerId: best.player.id });
          else apply('settle-fa-compensation', { proposalId: c.proposalId, teamId: c.originTeamId, method: 'cash-only' });
        }
        group = faCompensationCases(state).filter(c => c.pending && c.teamId === teamId);
        if (!group.length) break;
        const human = group.filter(c => c.originTeamId === world.myId);
        if (human.length) {
          if (a.type !== 'personnel' || a.teamId !== teamId || humanApplied) break;
          if (!Array.isArray(a.selections) || a.selections.length !== human.length
            || human.some(c => !a.selections.some(s => s.proposalId === c.proposalId))
            || a.selections.some(s => s.teamId !== world.myId)) fail('同じ獲得球団の自球団案件をすべて指名してください。金銭のみは先に個別精算できます。');
          selections.push(...a.selections);
        }
        if (selections.length !== group.length) break;
        const command = { type: 'settle-fa-personnel', selections };
        // Use the exact group admission; individual candidate quotes never
        // promise that multiple simultaneous transfers will fit together.
        const r = applyAnnualTransaction(state, { ...command, id: JSON.stringify(['annual-fa-compensation', world.saveId, e.epoch, e.revision, state.transactions.length, command.type]) });
        if (!r.ok) {
          if (human.length) fail(`人的補償を精算できません。指名・契約・予算・順位根拠を確認してください。${r.error}`);
          blockers.push({ teamId, error: r.error }); break;
        }
        state = r.state;
        if (human.length) humanApplied = true;
      }
    }
    if (a.type === 'personnel' && !humanApplied) fail('保護名簿または他球団の判断待ちです。対象案件を確認してください。');
    if (state === base) return { ok: true, world, replayed: true, blockers };
    const next = fromAnnualState(world, state);
    return { ok: true, world: { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } }, replayed: false, blockers };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}
