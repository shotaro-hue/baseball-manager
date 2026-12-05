import { quoteFaPersonnelArbitration } from './faPersonnel';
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
  return accepted(state).filter(({proposal:p}) => ['domestic-fa','overseas-fa'].includes(p.marketEntry?.kind)
    || state.spending.faCompensations?.some(c => c.proposalId === p.id)).map(({ proposal: p }) => {
    const record = state.spending.faCompensations?.find(c => c.proposalId === p.id);
    const move = state.faPersonnelMoves?.find(m => m.proposalId === p.id);
    const acquisition = state.acquisitions?.find(a => a.proposalId === p.id);
    let protection = null, issue = null;
    if (record?.resolution === 'pending') {
      try { protection = faProtectionView(state, { proposalId: p.id }); }
      catch (error) { issue = error.message; }
    }
    const lost = state.transactions.some(t => t.faPersonnel?.lostProposalIds.includes(p.id));
    const status = !record ? 'exempt' : record.resolution !== 'pending'
      ? (!acquisition?.joinedDate || move && !move.joinedDate ? 'awaiting-spring' : 'settled')
      : lost ? 'renomination' : !protection?.submitted ? 'awaiting-protection' : 'awaiting-selection';
    return { proposalId: p.id, proposal: p, issue, season: p.contract.startSeason, teamId: p.teamId, originTeamId: p.marketEntry?.originTeamId,
      record, protection, status, pending: record?.resolution === 'pending',
      cashManYen: record ? faCashCompensationManYen(p) : 0,
      personnelCashManYen: record ? faCashCompensationManYen(p, 'player-and-cash') : 0 };
  });
}
export function faCompensationProgress(state) {
  const cases = faCompensationCases(state);
  // All formal obligations, including unmatched/old abnormal records, close the
  // gate. Display scope must never decide whether spring may proceed.
  const pending = (state.spending.faCompensations ?? []).filter(c => c.resolution === 'pending')
    .map(record => cases.find(c => c.proposalId === record.proposalId) ?? { proposalId: record.proposalId, record, pending: true, issue: '補償の受諾根拠を確認できません。' });
  return { cases, pending, complete: pending.length === 0,
    issue: pending.length ? `FA補償が${pending.length}件未精算です。契約画面の「FA補償」で保護名簿・補償方法・人的指名を確認してください。` : null };
}

// Current contract-start cohort is primary in both winter and spring. Old
// unresolved evidence stays prominent; settled history is a separate disclosure.
export function faCompensationDisplay(state) {
  const { cases } = faCompensationProgress(state);
  const season = state.season + Number(state.phase === 'offseason');
  return { currentCases: cases.filter(c => c.pending || c.season === season),
    historicalCases: cases.filter(c => !c.pending && c.season !== season) };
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
  if (!c?.protection?.submitted) return [];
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
    const base = state, blockers = [], reconsiderations = [];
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
    for (const c of faCompensationCases(state).filter(c => c.pending && !c.protection?.submitted && c.teamId !== world.myId))
      apply('submit-fa-protection', { proposalId: c.proposalId, teamId: c.teamId, protectedPlayerIds: suggestFaProtection(state, c.proposalId) });
    const groups = [...new Set(faCompensationCases(state).filter(c => c.pending).map(c => c.teamId))];
    let humanApplied = false;
    for (const teamId of groups) {
      const limit = faCompensationCases(state).filter(c => c.pending && c.teamId === teamId).length;
      for (let round = 0; round < limit; round++) {
        const source = state, group = faCompensationCases(source).filter(c => c.pending && c.teamId === teamId);
        if (!group.length) break;
        const human = group.filter(c => c.originTeamId === world.myId);
        const activeHuman = human.length && a.type === 'personnel' && a.teamId === teamId && !humanApplied;
        if (activeHuman && (!Array.isArray(a.selections) || a.selections.length !== human.length
          || human.some(c => !a.selections.some(s => s.proposalId === c.proposalId))
          || a.selections.some(s => s.teamId !== world.myId)))
          fail('同じ獲得球団の自球団案件をすべて指名してください。金銭のみは先に個別精算できます。');
        const cpu = group.filter(c => c.originTeamId !== world.myId && c.protection?.submitted);
        const options = new Map(cpu.map(c => [c.proposalId, faPersonnelCandidates(source, c.proposalId)]));
        const preview = cpu.length ? createFaPersonnelPreview(source) : null;
        const excluded = new Set();
        // Every failed trial withdraws at least one CPU-selected player. No
        // combinations, random retries, ID-based winner or repeated failed plan.
        const searchLimit = new Set([...options.values()].flatMap(xs => xs.map(c => c.player.id))).size + 1;
        let finished = false;
        for (let attempt = 0; attempt < searchLimit; attempt++) {
          const selections = activeHuman ? [...a.selections] : [];
          let candidate = source, error = null, personnel = false, quoteSource = source, activePreview = preview;
          const transact = (type,payload) => {
            const id = JSON.stringify(['annual-fa-compensation',world.saveId,e.epoch,e.revision,candidate.transactions.length,type]);
            const r = applyAnnualTransaction(candidate,{id,type,...payload});
            if (r.ok) candidate=r.state; else error=r.error;
          };
          for (const c of cpu) {
            const prior = selections.filter(s => s.teamId === c.originTeamId);
            if (candidate !== quoteSource) { activePreview=createFaPersonnelPreview(candidate); quoteSource=candidate; }
            const contextual = prior.length || candidate !== source;
            const ranked = contextual ? [...options.get(c.proposalId)].sort((a,b) => b.score-a.score || order(a.player.id,b.player.id)) : options.get(c.proposalId);
            const best = ranked.find(p => p.score > 0 && p.value.reasons.length
              && !excluded.has(p.player.id) && !prior.some(s => s.playerId === p.player.id)
              && (contextual ? activePreview.quote({proposalId:c.proposalId,teamId:c.originTeamId,playerId:p.player.id},prior).ok : p.ok));
            if (best) selections.push({proposalId:c.proposalId,teamId:c.originTeamId,playerId:best.player.id});
            else {
              // A cash choice is official in this private candidate. Re-quote
              // later choices against its income, never the stale base budget.
              transact('settle-fa-compensation',{proposalId:c.proposalId,teamId:c.originTeamId,method:'cash-only'});
              if (error) break;
            }
          }
          // A rejected batch discards its complete private candidate, including
          // cash choices; only a successful or human-waiting result is adopted.
          const waiting = group.some(c => !c.protection?.submitted) || human.length && !activeHuman;
          const arbitration = selections.length ? quoteFaPersonnelArbitration(candidate,selections) : {ok:true};
          if (!error && !waiting && selections.length) {
            // Cheap rejection uses the formal priority functions. Admission,
            // money, moves and receipts still require the complete transaction.
            if (!arbitration.ok) error=arbitration.error;
            else { transact('settle-fa-personnel',{selections}); personnel=!error; }
          }
          if (!error) {
            state=candidate; finished=true;
            if (personnel && activeHuman) humanApplied=true;
            break;
          }
          if (arbitration.ok && activeHuman) {
            // Normal competition may remove income that funded the human's
            // draft. Return that actual winning set to its GM, rather than
            // changing a valid CPU priority nomination to subsidise it.
            const winners = selections.filter(s => s.teamId === world.myId && arbitration.winnerProposalIds?.includes(s.proposalId));
            if (winners.length) {
              const quote = createFaPersonnelPreview(candidate).quoteSelections(winners);
              if (!quote.ok) fail(`競合裁定後の自球団の指名を精算できません。指名変更または金銭補償を選んでください。${quote.error}`);
            }
          }
          const duplicateIds = new Set(selections.filter((s,i) => selections.some((other,j) => i!==j && other.playerId===s.playerId)).map(s=>s.playerId));
          const withdrawals = selections.filter(s => s.teamId !== world.myId && !excluded.has(s.playerId)
            && (arbitration.ok || duplicateIds.has(s.playerId)));
          if (!withdrawals.length) {
            if (activeHuman) fail(`人的補償を精算できません。指名・契約・予算・順位根拠を確認してください。${error}`);
            blockers.push({teamId,error}); break;
          }
          // All CPU parties withdraw the unadjudicable contested player, not
          // just the first club. Known standings still arbitrate normally above.
          // Aggregate-admission failures withdraw the rejected CPU nominations.
          reconsiderations.push({teamId,reason:arbitration.ok ? 'group-admission' : 'priority-unavailable',playerIds:[...new Set(withdrawals.map(s=>s.playerId))]});
          for (const choice of withdrawals) excluded.add(choice.playerId);
        }
        if (!finished || state === source || human.length && (!activeHuman || humanApplied)) break;
      }
    }
    if (a.type === 'personnel' && !humanApplied) fail('保護名簿または他球団の判断待ちです。対象案件を確認してください。');
    if (state === base) return { ok: true, world, replayed: true, blockers, reconsiderations };
    const next = fromAnnualState(world, state);
    return { ok: true, world: { ...next, contractEconomy: { ...next.contractEconomy, revision: e.revision + 1 } }, replayed: false, blockers, reconsiderations };
  } catch (error) { return { ok: false, world, replayed: false, error: error.message }; }
}
