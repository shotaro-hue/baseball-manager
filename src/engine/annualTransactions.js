import { isCpuContractsCommand, normalizeCpuContracts, createCpuContractsSteps, inspectCpuContracts } from './annualCpuContracts';
import { isYearEndGrowthCommand, normalizeYearEndGrowth, createYearEndGrowth, inspectYearEndGrowth } from './annualYearEndGrowth';
import { yieldToBrowser } from './yieldToBrowser';
import { isYearEndRetirementsCommand, normalizeYearEndRetirements, createYearEndRetirementsSteps, inspectYearEndRetirements } from './annualYearEndRetirements';
import { isOffseasonPostingCommand, normalizeOffseasonPosting, createOffseasonPostingSteps, inspectOffseasonPosting } from './annualOffseasonPosting';
import { isAnnualPostingPhaseCommand, normalizeAnnualPostingPhase, createAnnualPostingPhaseSteps, inspectAnnualPostingPhases } from './annualPostingPhase';
import { isGeneratedPostingRequestsCommand, normalizeGeneratedPostingRequests, createGeneratedPostingRequests, inspectGeneratedPostingRequests } from './generatedPostingRequests';
import { isGeneratedPostingMarketCommand, normalizeGeneratedPostingMarket, createGeneratedPostingMarket, inspectGeneratedPostingMarkets } from './generatedPostingMarket';
import { isPostingMarketResultCommand, normalizePostingMarketResult, createPostingMarketResult } from './annualPostingMarketResults';
import { isPostingApplicationCommand, normalizePostingApplication, inspectAnnualPostingApplications, createPostingApplication } from './annualPostingApplications';
import { isPostingQualificationCommand, normalizePostingQualificationCommand, inspectAnnualPostingQualifications, createPostingQualification } from './annualPostingQualifications';
import { isFaDeclarationCommand, normalizeFaDeclarationCommand, inspectAnnualFaDeclarations, createFaDeclaration } from './annualFaDeclarations';
import { isOverseasDepartureCommand, normalizeOverseasDeparture, createOverseasDeparture } from './annualOverseasDepartures';
import { isPostingDepartureCommand, normalizePostingDeparture, inspectAnnualPostingDepartures, createPostingDeparture } from './annualPostingDepartures';
import { isPostingCompletionCommand, normalizePostingCompletion, createPostingCompletion } from './postingIncome';
import { isExtraordinaryIncomeCommand, normalizeExtraordinaryIncome, createExtraordinaryIncome, inspectAnnualIncome } from './annualIncome';
import { isRetirementCommand, normalizeRetirementCommand, inspectAnnualRetirements, createAnnualRetirement, assertRetirementCommandCompatible } from './annualRetirements';
import { inspectAnnualDepartures, createWinterDeparture, isWinterDepartureCommand, normalizeWinterDeparture } from './annualDepartures';
import { activeRenewalPlans } from './renewalPlanning';
import { employmentContractId, projectEmploymentPlayer, validateAnnualEmploymentContract } from './seasonContract';
import { MIN_SALARY_SHIHAKA, MAX_SHIHAKA_TOTAL } from '../constants';
import { createSeasonContract, contractSeasonsRemaining } from './seasonContract';
import { contractEmploymentAt, contractEmploymentsAt, snapshotContractLedger, applyContractLedgerAction } from './contractLedger';
import { quoteAnnualSpendingPlan, assessAnnualSpendingChange, reserveContractProposal,
  commitContractReservation, snapshotAnnualSpendingProposals, snapshotAnnualProposal, cancelContractReservation } from './annualSpending';
import { parseContractDate, registrationDateAllowed } from './contractCalendar';
import { ownedPlayers, validContractTerms } from './renewalRules';
import { evaluateRosterCapacity, isIkuseiPlayer } from './rosterCapacity';
import { marketPlacement } from './marketRoster';
import { initializePlayerEligibility, completeFaRecontract } from './playerEligibility';
import { projectTradeRosters } from './tradeTransaction';
import { acquisitionOfferMetadata, normalizeMarketEntry } from './acquisitionMarket';
import { inspectAnnualAcquisitions, acquisitionRosterError, explicitAcquisitionCandidate } from './annualAcquisitions';
import { normalizeFaProtectedIds, inspectFaProtectionLists, createFaProtectionList, faProtectionView } from './faProtection';
import { normalizeFaPersonnelSelections, createFaPersonnelSettlement, inspectFaPersonnelMoves, joinFaPersonnel, faPersonnelCapacityContext } from './faPersonnel';

// GM-01C: explicit, opt-in engine state. Live hooks/save adoption remain gated.
const fail = message => { throw new Error(message); };
const validId = id => (typeof id === 'string' && id.trim()) || (Number.isSafeInteger(id) && id >= 0);
const key = (team, season) => JSON.stringify([team, season]);
const stable = value => JSON.stringify(value, (_, v) => v && !Array.isArray(v) && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const yearStart = year => `${String(year).padStart(4, '0')}-02-01`;
// Expiring players remain on the offseason roster; no current salary is paid
// after November. Inspect their existing employment without rolling the year.
const rosterDate = state => state.phase === 'offseason'
  ? [state.date, `${String(state.season).padStart(4, '0')}-11-30`].sort()[0] : state.date;

function futureEmployments(state) {
  const dates = new Map(), result = [];
  for (const record of state.spending.ledger.records) {
    if (record.effectiveDate <= state.date) continue;
    if (!dates.has(record.effectiveDate)) dates.set(record.effectiveDate, new Map(
      contractEmploymentAt(state.spending.ledger, record.effectiveDate).map(e => [employmentContractId(e.contract), e])));
    const employment = dates.get(record.effectiveDate).get(employmentContractId(record.contract));
    if (employment) result.push({ ...employment, effectiveDate: record.effectiveDate });
  }
  return result;
}
const kinds = {
  'offer-fa': ['proposal'], 'accept-fa': ['proposalId'], 'cancel-fa': ['proposalId'],
  'reject-fa': ['proposalId'], 'join-fa': ['proposalId'],
  'settle-fa-compensation': ['proposalId', 'teamId', 'method'],
  'submit-fa-protection': ['proposalId', 'teamId', 'protectedPlayerIds'],
  'settle-fa-personnel': ['selections'], 'join-fa-personnel': ['proposalId'],
  'offer-renewal': ['proposal', 'contractId'], 'replace-renewal': ['proposalId', 'proposal', 'contractId'],
  'accept-renewal': ['proposalId', 'contractId'], 'cancel-renewal': ['proposalId'], 'reject-renewal': ['proposalId'],
  'reserve-rookie': ['proposal'], 'decline-rookie': ['teamId', 'playerId'], 'join-rookie': ['proposalId'],
  trade: ['fromId', 'toId', 'outgoingIds', 'incomingIds', 'cashManYen', 'mode'],
  'convert-to-controlled': ['teamId', 'playerId', 'contractId', 'annualSalaryManYen'],
};
function commandFor(input) {
  if (isCpuContractsCommand(input)) return normalizeCpuContracts(input);
  if (isYearEndGrowthCommand(input)) return normalizeYearEndGrowth(input);
  if (isYearEndRetirementsCommand(input)) return normalizeYearEndRetirements(input);
  if (isOffseasonPostingCommand(input)) return normalizeOffseasonPosting(input);
  if (isAnnualPostingPhaseCommand(input)) return normalizeAnnualPostingPhase(input);
  if (isGeneratedPostingRequestsCommand(input)) return normalizeGeneratedPostingRequests(input);
  if (isGeneratedPostingMarketCommand(input)) return normalizeGeneratedPostingMarket(input);
  if (isPostingMarketResultCommand(input)) return normalizePostingMarketResult(input);
  if (isPostingQualificationCommand(input)) return normalizePostingQualificationCommand(input);
  if (isPostingApplicationCommand(input)) return normalizePostingApplication(input);
  if (isExtraordinaryIncomeCommand(input)) return normalizeExtraordinaryIncome(input);
  if (isPostingCompletionCommand(input)) return normalizePostingCompletion(input);
  if (isPostingDepartureCommand(input)) return normalizePostingDeparture(input);
  if (isOverseasDepartureCommand(input)) return normalizeOverseasDeparture(input);
  if (isFaDeclarationCommand(input)) return normalizeFaDeclarationCommand(input);
  if (isRetirementCommand(input)) return normalizeRetirementCommand(input);
  if (isWinterDepartureCommand(input)) return normalizeWinterDeparture(input);
  if (!input || !validId(input.id) || !Object.hasOwn(kinds, input.type)
    || Object.keys(input).some(k => !['id', 'type', ...kinds[input.type]].includes(k))) fail('取引の種類・ID・入力項目を確認してください。');
  const c = { id: input.id, type: input.type };
  for (const field of kinds[c.type]) {
    if (!Object.hasOwn(input, field)) fail('取引の条件が未記録です。');
    c[field] = input[field];
  }
  if (['offer-fa', 'offer-renewal', 'replace-renewal', 'reserve-rookie'].includes(c.type)) {
    const p = c.proposal;
    if (!p || p.type !== 'sign' || !validId(p.id) || !validId(p.teamId)) fail('契約オファーを確認してください。');
    c.proposal = { id: p.id, type: 'sign', teamId: p.teamId, effectiveDate: p.effectiveDate, contract: createSeasonContract(p.contract), ...acquisitionOfferMetadata(p) };
    if (c.type.endsWith('renewal') && !validId(c.contractId)) fail('更改対象の契約IDを確認してください。');
    if (c.type === 'replace-renewal' && !validId(c.proposalId)) fail('差し替える更改オファーを確認してください。');
  } else if (c.type === 'accept-renewal') {
    if (![c.proposalId, c.contractId].every(validId)) fail('受諾する更改と現在契約を確認してください。');
  } else if (c.type === 'settle-fa-compensation') {
    if (![c.proposalId, c.teamId].every(validId) || c.method !== 'cash-only') fail('FA補償の対象・旧球団・金銭方式を確認してください。');
  } else if (c.type === 'submit-fa-protection') {
    if (![c.proposalId, c.teamId].every(validId)) fail('FA保護名簿の対象・球団を確認してください。');
    c.protectedPlayerIds = normalizeFaProtectedIds(c.protectedPlayerIds);
  } else if (c.type === 'settle-fa-personnel') {
    c.selections = normalizeFaPersonnelSelections(c.selections);
  } else if (c.type === 'decline-rookie') {
    if (![c.teamId, c.playerId].every(validId)) fail('辞退する新人と受諾球団を確認してください。');
  } else if (c.type === 'convert-to-controlled') {
    if (![c.teamId, c.playerId, c.contractId].every(validId) || !Number.isSafeInteger(c.annualSalaryManYen)) fail('支配下転換の選手・契約・年俸を確認してください。');
  } else if (c.type === 'trade') {
    if (![c.fromId, c.toId].every(validId) || ![c.outgoingIds, c.incomingIds].every(Array.isArray)
      || !Number.isSafeInteger(c.cashManYen) || !['spend', 'cashless-trade'].includes(c.mode)) fail('移籍の条件を確認してください。');
    c.outgoingIds = [...c.outgoingIds]; c.incomingIds = [...c.incomingIds];
    if (![...c.outgoingIds, ...c.incomingIds].every(validId)) fail('移籍選手IDを確認してください。');
  } else if (!validId(c.proposalId)) fail('オファーIDを確認してください。');
  return c;
}

function checkedDraftCapacity(state, team, pendingAcquisitions, pendingPersonnel) {
  const capacity = evaluateRosterCapacity(team, { ...faPersonnelCapacityContext(state), teams: state.teams });
  const pendingCount = pendingAcquisitions.filter(h => h.proposal.teamId === team.id && !isIkuseiPlayer(h.player)).length
    + pendingPersonnel.filter(m => m.teamId === team.id).length;
  if (!capacity.ok || capacity.overBy || capacity.controlledCount + capacity.acceptedPickCount + pendingCount > MAX_SHIHAKA_TOTAL)
    fail('加入待ちを含む支配下登録枠を確認してください。');
  return {...capacity,pendingControlledCount:pendingCount,remainingSlots:Math.max(0,capacity.remainingSlots-pendingCount)};
}
export function annualDraftCapacity(state,teamId) {
  const team=state.teams.find(t=>t.id===teamId);if(!team)fail('球団名簿を確認してください。');
  return checkedDraftCapacity(state,team,inspectAnnualAcquisitions(state),inspectFaPersonnelMoves(state));
}
function inspect(state) {
  if (!state || ![1, 2].includes(state.version) || !Array.isArray(state.teams) || !Array.isArray(state.faPool)
    || !Array.isArray(state.transactions) || !Array.isArray(state.rosterRequirements)
    || !state.draftContext || !Array.isArray(state.draftContext.draftPool)) fail('新制度の取引状態が未確認です。');
  if (state.version === 2) {
    const identity = state.economyIdentity;
    if (!identity || !validId(identity.saveId) || !validId(identity.epoch)
      || !Number.isSafeInteger(identity.baseRevision) || identity.baseRevision < 0
      || ['acquisitions', 'faProtectionLists', 'faPersonnelMoves', 'faCompensationStandings', 'offseasonDepartures']
        .some(k => !Array.isArray(state[k]))) fail('v2取引のworld識別情報・必須データを確認してください。');
    const spending = state.spending;
    if (!Array.isArray(spending?.ledger?.records) || !Array.isArray(spending.reservations)
      || !Array.isArray(spending.resolvedReservations)) fail('v2契約台帳・留保が未記録です。');
    const contracts = [...spending.ledger.records.map(r => r.contract),
      ...[...spending.reservations, ...spending.resolvedReservations].flatMap(r =>
        [r.proposal?.contract, ...(r.acceptedProposal ? [r.acceptedProposal.contract] : [])])];
    contracts.forEach(validateAnnualEmploymentContract);
  }
  const date = parseContractDate(state.date);
  if (date.year !== state.season || state.spending?.budgetSeason !== state.season + Number(state.phase === 'offseason')
    || !['preseason', 'season', 'offseason'].includes(state.phase)) fail('取引年度・フェーズを確認してください。');
  const departures = [...inspectAnnualDepartures(state), ...inspectAnnualRetirements(state), ...inspectAnnualPostingDepartures(state), ...inspectAnnualFaDeclarations(state)];
  inspectAnnualIncome(state);
  inspectAnnualPostingApplications(state);
  inspectAnnualPostingQualifications(state);
  inspectGeneratedPostingMarkets(state);
  inspectGeneratedPostingRequests(state);
  inspectAnnualPostingPhases(state);
  inspectOffseasonPosting(state);
  inspectYearEndRetirements(state);
  inspectYearEndGrowth(state);
  inspectCpuContracts(state);
  // One employment can end by only one route. Individually valid records from
  // incompatible branches must not jointly exempt the same source contract.
  if (new Set(departures.map(d => d.sourceContractId)).size !== departures.length) fail('同じ元契約の退団経路が重複しています。');
  // Project only the records validated above. Share this snapshot with floors;
  // neither a caller-supplied projection nor a second inspection is needed.
  const { offseasonDepartures: previousProjection, ...spending } = state.spending;
  state = { ...state, spending: { ...spending, ...(departures.length ? { offseasonDepartures: departures } : {}) } };
  const pendingAcquisitions = inspectAnnualAcquisitions(state);
  const pendingPersonnel = inspectFaPersonnelMoves(state);
  const teams = new Map(), players = new Map(), owners = new Map(), receipts = new Set(), acceptedRookies = new Map();
  const teamKeys = new Set(), playerKeys = new Set();
  for (const team of state.teams) {
    if (!validId(team.id) || teamKeys.has(String(team.id)) || !Array.isArray(team.players) || !Array.isArray(team.farm)) fail('球団名簿を確認してください。');
    teamKeys.add(String(team.id)); teams.set(team.id, team);
    for (const p of ownedPlayers(team)) {
      if (!validId(p?.id) || playerKeys.has(String(p.id))) fail('選手の所属が重複または無効です。');
      playerKeys.add(String(p.id)); players.set(p.id, p); owners.set(p.id, team.id);
    }
    const capacity = checkedDraftCapacity(state, team, pendingAcquisitions, pendingPersonnel);
    for (const p of [...capacity.acceptedPicks, ...capacity.acceptedDevelopmentPicks]) {
      if (acceptedRookies.has(p.id)) fail('同じ新人が複数球団で受諾済みになっています。');
      acceptedRookies.set(p.id, { player: p, teamId: team.id });
    }
  }
  for (const p of state.faPool) {
    if (p?.marketEntry !== undefined) normalizeMarketEntry(p.marketEntry);
    if (!validId(p?.id) || playerKeys.has(String(p.id))) fail('市場選手の所属が重複または無効です。');
    playerKeys.add(String(p.id)); players.set(p.id, p);
  }
  for (const { player: p } of [...pendingAcquisitions, ...pendingPersonnel]) {
    if (!validId(p.id) || playerKeys.has(String(p.id))) fail('加入待ち選手のID・所属が重複しています。');
    playerKeys.add(String(p.id)); players.set(p.id, p);
  }
  for (const p of state.draftContext.draftPool) {
    if (!validId(p?.id)) fail('新人選手IDを確認してください。');
    if (!players.has(p.id)) {
      if (playerKeys.has(String(p.id))) fail('新人選手IDの型が衝突しています。');
      // Use the assignment-validated duplicate, not a stale first pool record.
      // Current owned/market metadata above remains authoritative.
      playerKeys.add(String(p.id)); players.set(p.id, acceptedRookies.get(p.id)?.player ?? p);
    }
  }
  const employed = contractEmploymentAt(state.spending.ledger, rosterDate(state)).filter(e =>
    !(state.phase === 'offseason' && departures.some(d => d.season === state.season && d.sourceContractId === employmentContractId(e.contract)))
    && !pendingAcquisitions.some(h => h.proposal.contract.contractId === employmentContractId(e.contract))
    && !pendingPersonnel.some(m => m.player.id === e.contract.playerId));
  if (employed.length !== owners.size || employed.some(e => owners.get(e.contract.playerId) !== e.teamId)) fail('名簿と有効な契約の所属が一致しません。');
  if (employed.some(e => e.registrationType !== undefined
    && (e.registrationType === 'development') !== isIkuseiPlayer(players.get(e.contract.playerId)))) fail('名簿と有効な契約の支配下・育成区分が一致しません。');
  const conflictsWithControlled = (playerId, registrationType) => registrationType === 'development'
    && owners.has(playerId) && !isIkuseiPlayer(players.get(playerId));
  // Capacity reserves the assignment-validated draft class. A recorded rookie
  // hold must use that same club/class, otherwise funding could claim a controlled
  // place that capacity still treats as development. Future renewal class
  // changes are independent of these accepted-but-unowned rookie assignments.
  for (const hold of state.spending.reservations) {
    const proposal = hold?.proposal, contract = proposal?.contract, rookie = acceptedRookies.get(contract?.playerId);
    if (hold?.kind !== 'rookie' || !rookie) continue;
    if (proposal.teamId !== rookie.teamId) fail('受諾済み新人と契約留保の球団が一致しません。');
    if (contract.registrationType !== undefined
      && (contract.registrationType === 'development') !== isIkuseiPlayer(rookie.player)) fail('受諾済み新人と契約留保の支配下・育成区分が一致しません。');
  }
  for (const hold of state.spending.reservations) if (hold?.kind === 'renewal') {
    const terms = hold.proposal?.contract;
    if (owners.get(terms?.playerId) !== hold.proposal?.teamId) fail('更改留保と現在の所属球団が一致しません。');
    if (conflictsWithControlled(terms?.playerId, terms?.registrationType))
      fail('未回答の育成更改オファーを取り消してから支配下転換してください。');
  }
  const personnelTransfers = (state.faPersonnelMoves ?? []).flatMap(m => m.transfers);
  for (const record of state.spending.ledger.records) if (record.effectiveDate <= state.date
    && record.changes.some(c => c.effectiveDate > state.date && !personnelTransfers.some(a => stable(a) === stable(c)) && !departures.some(d => stable(d.endAction) === stable(c))))
    fail('未来の取引を現在の名簿へ反映できません。');
  for (const future of futureEmployments(state)) {
    if (future.contract.purpose === 'acquisition' && !owners.has(future.contract.playerId)
      && !pendingAcquisitions.some(h => h.proposal.contract.contractId === employmentContractId(future.contract))
      && !pendingPersonnel.some(m => m.player.id === future.contract.playerId && m.teamId === future.teamId))
      fail('将来の獲得契約に加入待ち選手の情報がありません。');
    if (future.contract.purpose === 'renewal'
      && owners.get(future.contract.playerId) !== future.teamId
      && !pendingPersonnel.some(m => m.player.id === future.contract.playerId && m.teamId === future.teamId)) fail('更改済み将来契約と現在の所属球団が一致しません。');
    if (conflictsWithControlled(future.contract.playerId, future.registrationType))
      fail('受諾済みの将来育成契約があるため、支配下転換できません。');
  }
  for (const receipt of state.transactions) {
    if (!validId(receipt?.id) || typeof receipt.signature !== 'string' || receipts.has(receipt.id)) fail('取引の確定履歴を確認してください。');
    receipts.add(receipt.id);
    let recorded;
    try { recorded = JSON.parse(receipt.signature); } catch { /* Preserve legacy opaque receipts. */ }
    if (recorded?.type === 'offer-fa' && recorded.proposal?.marketEntry) {
      const command = commandFor(recorded), original = [...state.spending.reservations, ...state.spending.resolvedReservations]
        .find(h => h.kind === 'offer' && h.proposal.id === command.proposal.id)?.proposal;
      if (command.id !== receipt.id || stable(command) !== receipt.signature || !original
        || stable(commandFor({ ...recorded, proposal: original }).proposal) !== stable(command.proposal))
        fail('FAの原提示履歴と保存された条件が一致しません。');
    }
    if (recorded?.type === 'settle-fa-compensation') {
      const command = commandFor(recorded), compensation = state.spending.faCompensations?.find(h => h.proposalId === command.proposalId);
      if (command.id !== receipt.id || stable(command) !== receipt.signature
        || compensation?.resolution !== 'cash-only' || compensation.teamId !== command.teamId)
        fail('FA補償の精算履歴と旧球団の選択が一致しません。');
    }
  }
  inspectFaProtectionLists(state);
  quoteAnnualSpendingPlan(state.spending);
  return { state, teams, players, employed };
}

// Planner counts belong to the trusted snapshot, never the incoming command.
// An unowned accepted rookie still needs funding; a funded hold counts once.
function withFloors(state) {
  const { state: checked, teams, players } = inspect(state);
  return withRosterFloors(checked, teams, players);
}

// Internal projection for inspected input and native, unpublished departures.
// A hypothetical departure has no market receipt and is never a save candidate.
function withRosterFloors(state, teams, players, capacities = new Map()) {
  const requirements = new Map();
  for (const r of state.rosterRequirements) {
    const k = key(r.teamId, r.season);
    if (!teams.has(r.teamId) || !Number.isInteger(r.season) || !Number.isInteger(r.requiredControlledCount)
      || r.requiredControlledCount < 0 || r.requiredControlledCount > MAX_SHIHAKA_TOTAL || requirements.has(k)) fail('年度別の必要人数を確認してください。');
    requirements.set(k, r.requiredControlledCount);
  }
  const budgetDate = a => a.season === state.season ? state.date : yearStart(a.season);
  const employmentByDate = contractEmploymentsAt(state.spending.ledger, state.spending.authorizations
    .filter(a => a.season >= state.spending.budgetSeason).map(budgetDate));
  const employmentByClub = new Map([...employmentByDate].map(([date, rows]) => {
    const clubs = new Map();
    for (const row of rows) {
      const teamId = row.teamId, list = clubs.get(teamId) ?? [];
      list.push(row); clubs.set(teamId, list);
    }
    return [date, clubs];
  }));
  const plans = activeRenewalPlans(state.spending);
  const authorizations = state.spending.authorizations.map(a => {
    if (a.season < state.spending.budgetSeason) return a;
    const required = requirements.get(key(a.teamId, a.season));
    if (required === undefined || !teams.has(a.teamId)) fail('全対象年度に球団の必要人数が必要です。');
    const date = budgetDate(a);
    const funded = new Set();
    const count = (playerId, registrationType, reservation = false) => {
      const p = players.get(playerId);
      if (!p && (!reservation || registrationType === undefined)) fail('契約対象選手の名簿情報がありません。');
      // Recorded terms/boundaries are authoritative for their own date. Only
      // untyped C-1 inputs use current metadata; do not invent ledger history.
      if (registrationType === 'controlled' || (registrationType === undefined && !isIkuseiPlayer(p))) funded.add(playerId);
    };
    for (const e of employmentByClub.get(date).get(a.teamId) ?? []) count(e.contract.playerId, e.registrationType);
    for (const h of state.spending.reservations) {
      const p = h.proposal;
      if (p.teamId === a.teamId && p.contract.startSeason <= a.season && p.contract.endSeason >= a.season) count(p.contract.playerId, p.contract.registrationType, true);
    }
    for (const p of plans) if (p.teamId === a.teamId && p.season === a.season) count(p.playerId, p.registrationType);
    if (!capacities.has(a.teamId)) capacities.set(a.teamId,
      evaluateRosterCapacity(teams.get(a.teamId), { ...faPersonnelCapacityContext(state), teams: state.teams }));
    const capacity = capacities.get(a.teamId);
    const unfundedPicks = a.season === state.spending.budgetSeason ? capacity.acceptedPicks.filter(p => !funded.has(p.id)).length : 0;
    return { ...a, minimumRosterReserveManYen: Math.max(unfundedPicks, required - funded.size, 0) * MIN_SALARY_SHIHAKA };
  });
  const sameFloors=authorizations.every((a,i)=>a.minimumRosterReserveManYen===state.spending.authorizations[i].minimumRosterReserveManYen);
  return sameFloors ? state : { ...state, spending: { ...state.spending, authorizations } };
}

function assessTransactionSpending(before, after, mode, checkDepartureHeadroom, { beforeRows, includeRows = true } = {}) {
  // A derived floor restored by a losing/cancelled bid is not new spending.
  // Use final floors for admission; independently check actual headroom changes.
  const comparison = mode === 'cashless-trade' ? before.spending
    : { ...before.spending, authorizations: after.spending.authorizations };
  const assessment = assessAnnualSpendingChange(comparison, after.spending, { mode });
  if (!assessment.ok) return { ok: false, error: '対象年度の追加余力が不足または悪化しています。' };
  const oldRows = new Map((beforeRows ?? quoteAnnualSpendingPlan(before.spending)).map(r => [key(r.teamId, r.season), r]));
  const rows = assessment.rows;
  // Cancellation/losing bids create no obligation; departures create vacancies.
  if (checkDepartureHeadroom && rows.some(r => r.remainingManYen < 0
    && r.remainingManYen < oldRows.get(key(r.teamId, r.season)).remainingManYen))
    return { ok: false, error: '赤字年度の追加余力を悪化させる取引です。' };
  return { ok: true, ...(includeRows ? { rows: quoteAnnualSpendingPlan(after.spending) } : {}) };
}

function prepareCpuPostingBudgetAdmission(state, approvedRequests) {
  const { state: checked, teams, players } = inspect(state);
  const beforeRows = quoteAnnualSpendingPlan(checked.spending);
  let projected = checked;
  const depart = request => {
    const command = { id: JSON.stringify(['cpu-posting-budget', request.id]), type: 'end-contract', reason: 'posting',
      teamId: request.teamId, playerId: request.playerId, contractId: request.sourceContractId, settlement: 'retain' };
    const next = createPostingDeparture(projected, command, stable(command));
    const spending = { ...next.spending, offseasonDepartures: [
      ...(projected.spending.offseasonDepartures ?? []), next.postingDepartures.at(-1),
    ] };
    return withRosterFloors({ ...next, spending }, teams, players);
  };
  // Previously fixed approvals are obligations, never new policy decisions.
  for (const request of approvedRequests) projected = depart(request);
  return request => {
    const next = depart(request);
    const assessment = assessTransactionSpending(checked, next, 'spend', true, { beforeRows, includeRows: false });
    if (assessment.ok) projected = next;
    return assessment.ok;
  };
}

// A proposal replaces vacancies with its actual liability before admission.
// Share this projection for FA and renewals; the spending module owns histories.
function reserveAnnualProposal(state, kind, proposal, replaceId, project = withFloors, snapshot = value => value) {
  const projected = project({ ...state, spending: { ...state.spending,
    reservations: [...state.spending.reservations.filter(h => h.proposal.id !== replaceId), { kind, proposal }] } });
  const baseline = projected.spending.authorizations === state.spending.authorizations ? state.spending : { ...state.spending, authorizations: projected.spending.authorizations };
  return reserveContractProposal(snapshot(baseline),
    { kind, proposal, ...(replaceId !== undefined ? { replaceId } : {}) });
}

function faCandidate(state, c, project = withFloors, snapshot = value => value) {
  const proposal = c.proposal ?? state.spending.reservations.find(h => h.kind === 'offer' && h.proposal.id === c.proposalId)?.proposal;
  const marketPlayer = state.faPool.find(p => p.id === proposal?.contract.playerId);
  if (['join-fa', 'settle-fa-compensation'].includes(c.type) || proposal?.marketEntry || marketPlayer?.marketEntry || state.phase === 'offseason')
    return explicitAcquisitionCandidate(state, c, (state, kind, proposal) => reserveAnnualProposal(state, kind, proposal, undefined, project, snapshot));
  const proposing = c.type === 'offer-fa';
  let p = c.proposal;
  if (!proposing) p = state.spending.reservations.find(h => h.proposal.id === c.proposalId && h.kind === 'offer')?.proposal;
  if (!p) fail('有効なFAオファーが見つかりません。');
  if (c.type === 'cancel-fa' || c.type === 'reject-fa') return { ...state, spending: cancelContractReservation(state.spending, p.id,
    { resolution: c.type === 'reject-fa' ? 'rejected' : 'cancelled' }) };
  if (state.spending.resolvedReservations.some(h => h.proposal.id === p.id)) fail('解決済みのFAオファーです。');
  if (c.type === 'offer-fa' && state.spending.reservations.some(h => h.proposal.id === p.id)) fail('提示済みのオファーIDです。');
  const team = state.teams.find(t => t.id === p.teamId), player = state.faPool.find(x => x.id === p.contract.playerId);
  if (!team || !player || isIkuseiPlayer(player) || p.contract.registrationType === 'development' || player.isRetired || player._retireNow) fail('FA市場の対象選手を確認してください。');
  const phaseAllowed = p.contract.agreementPhase === state.phase
    || (!proposing && p.contract.agreementPhase === 'preseason' && state.phase === 'season');
  if ((proposing ? p.effectiveDate !== state.date : p.effectiveDate > state.date)
    || p.contract.signedSeason !== state.season || !phaseAllowed
    || p.contract.purpose !== 'acquisition' || p.contract.termYears > 3 || p.contract.annualSalaryManYen < MIN_SALARY_SHIHAKA
    || !registrationDateAllowed(state.season, state.date)) fail('FAの効力日・年俸・契約期間・登録期限を確認してください。');
  const error = acquisitionRosterError(state, team, player); if (error) fail(error);
  if (c.type === 'offer-fa') {
    return { ...state, spending: reserveAnnualProposal(state, 'offer', p) };
  }
  const spending = commitContractReservation(state.spending, p, { effectiveDate: state.date });
  const acquired = { ...completeFaRecontract(player, p.contract.signedSeason), isFA: false, salary: p.contract.annualSalaryManYen, contractId: p.contract.contractId,
    contractYears: p.contract.termYears, contractYearsLeft: contractSeasonsRemaining(p.contract, state.season), contractSignedYear: p.contract.signedSeason };
  const farm = acquired.injuryDaysLeft > 0 || acquired.registrationCooldownDays > 0 || marketPlacement(team, acquired).farm;
  const nextTeam = { ...team, players: [...team.players, ...(!farm ? [acquired] : [])], farm: [...team.farm, ...(farm ? [acquired] : [])] };
  return { ...state, spending, faPool: state.faPool.filter(x => x.id !== player.id), teams: state.teams.map(t => t.id === team.id ? nextTeam : t) };
}

function renewalCandidate(state, c, project = withFloors, snapshot = value => value, currentEmployments) {
  const proposing = ['offer-renewal', 'replace-renewal'].includes(c.type);
  const previous = c.type !== 'offer-renewal'
    ? state.spending.reservations.find(h => h.kind === 'renewal' && h.proposal.id === c.proposalId) : null;
  const p = proposing ? c.proposal : previous?.proposal;
  if (!p || (c.type === 'replace-renewal' && (!previous || previous.proposal.id === p.id
    || previous.proposal.teamId !== p.teamId || previous.proposal.contract.playerId !== p.contract.playerId))) fail('有効な更改オファーが見つかりません。');
  if (['cancel-renewal', 'reject-renewal'].includes(c.type)) return { ...state,
    spending: cancelContractReservation(state.spending, p.id, { resolution: c.type === 'reject-renewal' ? 'rejected' : 'cancelled' }) };
  if (!['season', 'offseason'].includes(state.phase)) fail('翌年度更改のフェーズを確認してください。');
  const team = state.teams.find(t => t.id === p.teamId), terms = p.contract;
  const player = team && ownedPlayers(team).find(p => p.id === terms.playerId);
  const current = currentEmployments ? currentEmployments.get(c.contractId) : contractEmploymentAt(state.spending.ledger, rosterDate(state))
    .find(e => e.teamId === p.teamId && e.contract.playerId === terms.playerId && employmentContractId(e.contract) === c.contractId);
  if (!player || player.isRetired || player._retireNow || !current || current.teamId !== p.teamId
    || current.contract.playerId !== terms.playerId || employmentContractId(current.contract) !== c.contractId || current.contract.endSeason !== state.season)
    fail('更改対象の現在契約・所属・満了年度を確認してください。');
  const registrationType = isIkuseiPlayer(player) ? 'development' : 'controlled';
  if (terms.purpose !== 'renewal' || terms.signedSeason !== state.season || terms.startSeason !== state.season + 1
    || p.effectiveDate !== yearStart(state.season + 1) || !['season', 'offseason'].includes(terms.agreementPhase)
    || terms.registrationType !== registrationType || !validContractTerms(player, terms.annualSalaryManYen, terms.termYears))
    fail('翌年度更改の区分・年俸・期間・効力日を確認してください。');
  if (proposing ? terms.agreementPhase !== state.phase
    : terms.agreementPhase === 'offseason' && state.phase !== 'offseason') fail('更改の合意フェーズが現在状態と一致しません。');
  if (proposing) {
    if (state.spending.resolvedReservations.some(h => h.proposal.id === p.id)
      || state.spending.reservations.some(h => h.proposal.id === p.id)
      || state.spending.reservations.some(h => h.kind === 'renewal' && h.proposal.contract.playerId === terms.playerId
        && h.proposal.id !== previous?.proposal.id)) fail('更改オファーは既存の留保を明示して差し替えてください。');
    return { ...state, spending: reserveAnnualProposal(state, 'renewal', p, previous?.proposal.id, project, snapshot) };
  }
  // Future employment goes into the ledger. Current roster salary/term/placement
  // stay unchanged until the separately implemented annual rollover.
  return { ...state, spending: commitContractReservation(state.spending, p) };
}

// Compare everything a rookie carries into the roster, including nested/future
// player fields. Only assignment history and values replaced at join are exempt.
const rookieJoinReplacedFields = new Set(['_drafted', '_r1winner', 'salary', 'contractId',
  'contractYears', 'contractYearsLeft', 'contractSignedYear', '育成', 'isIkusei', 'ikuseiYears', 'isFA']);
const rookieAttributes = player => stable(Object.fromEntries(Object.entries(player)
  .filter(([field]) => !rookieJoinReplacedFields.has(field))));

function acceptedRookie(state, teamId, playerId) {
  const team = state.teams.find(t => t.id === teamId);
  const capacity = team && evaluateRosterCapacity(team, { ...state.draftContext, teams: state.teams });
  const player = capacity?.ok && [...capacity.acceptedPicks, ...capacity.acceptedDevelopmentPicks].find(p => p.id === playerId);
  if (!player || player.isRetired || player._retireNow || state.faPool.some(p => p.id === playerId))
    fail('受諾済み未加入の新人と獲得球団を確認してください。');
  const attributes = rookieAttributes(player);
  for (const duplicate of state.draftContext.draftPool.filter(p => p.id === playerId && p !== player)) {
    // Reuse capacity's exact per-record assignment rules: a conflicting-owner
    // record or stale lottery snapshot must not veto the legitimate final pick.
    const single = evaluateRosterCapacity(team, { ...state.draftContext, teams: state.teams, draftPool: [duplicate] });
    const accepted = single.ok && [...single.acceptedPicks, ...single.acceptedDevelopmentPicks].length > 0;
    if (accepted && rookieAttributes(duplicate) !== attributes)
      fail('受諾済み新人の重複候補で選手属性が一致しません。');
  }
  return { team, player };
}

function validateRookieReservationSubject(state,p) {
  const terms=p.contract;
  const { player } = acceptedRookie(state, p.teamId, terms.playerId);
  const registrationType = isIkuseiPlayer(player) ? 'development' : 'controlled';
  if (state.phase !== 'offseason' || terms.purpose !== 'acquisition' || terms.agreementPhase !== 'offseason'
    || terms.signedSeason !== state.season || terms.startSeason !== state.season + 1
    || p.effectiveDate !== yearStart(terms.startSeason) || terms.termYears !== 1
    || terms.registrationType !== registrationType || !validContractTerms(player, terms.annualSalaryManYen, terms.termYears))
    fail('新人の翌年度契約・区分・年俸・効力日を確認してください。');
  return player;
}

function rookieCandidate(state, c, project = withFloors, snapshot = value => value) {
  if (c.type === 'join-rookie') {
    const p = state.spending.reservations.find(h => h.kind === 'rookie' && h.proposal.id === c.proposalId)?.proposal;
    if (!p) fail('入団する新人の有効な契約留保が見つかりません。');
    const terms = p.contract, { team, player } = acceptedRookie(state, p.teamId, terms.playerId);
    if (state.phase !== 'preseason' || terms.purpose !== 'acquisition' || terms.agreementPhase !== 'offseason'
      || terms.signedSeason !== state.season - 1 || terms.startSeason !== state.season
      || p.effectiveDate !== yearStart(state.season) || state.date < p.effectiveDate || terms.termYears !== 1
      || terms.registrationType !== (isIkuseiPlayer(player) ? 'development' : 'controlled')
      || !validContractTerms(player, terms.annualSalaryManYen, terms.termYears))
      fail('新人の入団年度・区分・年俸・合意済み効力日を確認してください。');
    const spending = commitContractReservation(state.spending, p);
    const acquired = initializePlayerEligibility({ ...player, entryType: player.prospectType ?? player.entryType,
      draftYear: terms.signedSeason, salary: terms.annualSalaryManYen, contractId: terms.contractId,
      contractYears: terms.termYears, contractYearsLeft: contractSeasonsRemaining(terms, state.season),
      contractSignedYear: terms.signedSeason, 育成: terms.registrationType === 'development',
      isIkusei: terms.registrationType === 'development', ikuseiYears: 0, isFA: false }, { year: state.season, firstContractYear: terms.signedSeason });
    return { ...state, spending, teams: state.teams.map(t => t.id === team.id ? { ...t, farm: [...t.farm, acquired] } : t) };
  }
  if (c.type === 'reserve-rookie') {
    const p = c.proposal, terms = p.contract;
    validateRookieReservationSubject(state,p);
    if (state.spending.resolvedReservations.some(h => h.proposal.id === p.id)
      || state.spending.reservations.some(h => h.proposal.id === p.id || h.proposal.contract.playerId === terms.playerId))
      fail('提示済みまたは解決済みの新人契約を重複留保できません。');
    return { ...state, spending: reserveAnnualProposal(state, 'rookie', p, undefined, project, snapshot) };
  }
  if (!['offseason', 'preseason'].includes(state.phase)) fail('新人の辞退はオフまたは開幕前に確定してください。');
  const { player } = acceptedRookie(state, c.teamId, c.playerId);
  const holds = state.spending.reservations.filter(h => h.proposal.contract.playerId === c.playerId);
  let spending = state.spending;
  for (const hold of holds) {
    if (hold.kind !== 'rookie' || hold.proposal.teamId !== c.teamId
      || hold.proposal.contract.registrationType !== (isIkuseiPlayer(player) ? 'development' : 'controlled'))
      fail('新人の受諾球団・区分と契約留保が一致しません。');
    spending = cancelContractReservation(spending, hold.proposal.id);
  }
  return { ...state, spending, draftContext: { ...state.draftContext,
    drafted: { ...state.draftContext.drafted, [c.playerId]: 'refused' } } };
}

function tradeCandidate(state, c) {
  if (!registrationDateAllowed(state.season, state.date) || (c.mode === 'cashless-trade' && c.cashManYen !== 0)) fail('移籍期限または無金銭例外の条件を確認してください。');
  const projected = projectTradeRosters(state.teams, { fromId: c.fromId, toId: c.toId,
    outgoing: c.outgoingIds.map(id => ({ id })), incoming: c.incomingIds.map(id => ({ id })) }, faPersonnelCapacityContext(state));
  if (!projected.ok) fail(projected.error);
  const employment = contractEmploymentAt(state.spending.ledger, state.date), future = futureEmployments(state);
  const transferred = new Set([...c.outgoingIds, ...c.incomingIds]);
  const pending = state.spending.reservations.filter(h => h.kind === 'renewal' && transferred.has(h.proposal.contract.playerId));
  if (c.mode === 'cashless-trade' && pending.length) fail('無金銭例外の前に未回答の更改オファーを取り消してください。');
  let spending = state.spending;
  for (const hold of pending) spending = cancelContractReservation(spending, hold.proposal.id);
  let ledger = spending.ledger;
  for (const [ids, from, to] of [[c.outgoingIds, c.fromId, c.toId], [c.incomingIds, c.toId, c.fromId]]) for (const playerId of ids) {
    const e = employment.find(e => e.contract.playerId === playerId && e.teamId === from);
    if (!e) fail('移籍する選手の有効な契約が見つかりません。');
    ledger = applyContractLedgerAction(ledger, { id: key(c.id, ['transfer', playerId]), type: 'transfer', contractId: employmentContractId(e.contract),
      teamId: from, toTeamId: to, effectiveDate: state.date });
    for (const upcoming of future.filter(e => e.contract.playerId === playerId)) {
      if (upcoming.teamId !== from) fail('移籍する選手の将来契約の所属が一致しません。');
      ledger = applyContractLedgerAction(ledger, { id: key(c.id, ['future-transfer', playerId, employmentContractId(upcoming.contract)]),
        type: 'transfer', contractId: employmentContractId(upcoming.contract), teamId: from, toTeamId: to, effectiveDate: upcoming.effectiveDate });
    }
  }
  const costs = c.cashManYen === 0 ? [] : [[c.fromId, c.cashManYen], [c.toId, -c.cashManYen]].map(([teamId, amountManYen]) => ({
    id: key(c.id, ['cash', teamId]), transactionId: c.id, teamId, season: state.season, kind: 'trade', amountManYen,
  }));
  const current = new Map(contractEmploymentAt(ledger, state.date).map(e => [e.contract.playerId, e]));
  const project = player => {
    if (!transferred.has(player.id)) return player;
    const e = current.get(player.id);
    return projectEmploymentPlayer(player, e, state.season);
  };
  const teams = projected.teams.map(t => t.id === c.fromId || t.id === c.toId
    ? { ...t, players: t.players.map(project), farm: t.farm.map(project) } : t);
  return { ...state, teams, spending: { ...spending, ledger, oneOffCosts: [...spending.oneOffCosts, ...costs] } };
}

function conversionCandidate(state, c) {
  const team = state.teams.find(t => t.id === c.teamId);
  const player = team?.farm.find(p => p.id === c.playerId);
  const employment = contractEmploymentAt(state.spending.ledger, state.date)
    .find(e => e.contract.playerId === c.playerId && e.teamId === c.teamId && employmentContractId(e.contract) === c.contractId);
  if (!player || !isIkuseiPlayer(player) || player.isRetired || player._retireNow
    || employment?.registrationType !== 'development') fail('現在の所属と育成契約を確認してください。');
  const ledger = applyContractLedgerAction(state.spending.ledger, { id: key(c.id, ['conversion', c.playerId]),
    type: 'convert-to-controlled', teamId: c.teamId, contractId: c.contractId,
    effectiveDate: state.date, annualSalaryManYen: c.annualSalaryManYen });
  const converted = { ...projectEmploymentPlayer(player, { ...employment, annualSalaryManYen: c.annualSalaryManYen }, state.season),
    育成: false, isIkusei: false, ikuseiYears: 0 };
  // Classification changes; placement stays farm. Shared inspection checks
  // accepted rookies against the 70-place cap and rejects conflicting future
  // terms before commit, without rewriting their contracts or reservations.
  const teams = state.teams.map(t => t.id === c.teamId ? { ...t, farm: t.farm.map(p => p.id === c.playerId ? converted : p) } : t);
  return { ...state, teams, spending: { ...state.spending, ledger } };
}

// Private batch path for native CPU children. Entry and final candidate are
// fully inspected; within the unpublished batch, reuse canonical creation,
// roster-floor and spending-admission functions without replaying all history.
function cpuContractChildren(source) {
  const { players } = inspect(source);
  // This private batch only signs next-February renewals and records December
  // departures. November employment is fixed; live roster ownership is still
  // checked for every child. Public renewal operations always inspect afresh.
  const currentEmployments = new Map(contractEmploymentAt(source.spending.ledger, rosterDate(source))
    .map(e => [employmentContractId(e.contract), e]));
  let capacityInput, capacities;
  const project = state => {
    // Only this unpublished native batch shares capacity results. Renewals
    // change liabilities, not ownership or draft assignments. A departure
    // replaces teams and must inspect the entire league again.
    if (!capacityInput || capacityInput.teams !== state.teams
      || capacityInput.draftContext !== state.draftContext || capacityInput.faPersonnelMoves !== state.faPersonnelMoves) {
      capacityInput = state; capacities = new Map();
    }
    return withRosterFloors(state, new Map(state.teams.map(t => [t.id, t])), players, capacities);
  };
  return function* (input, command) {
    yield;
    const c = commandFor(command), signature = stable(c);
    const before = input;
    let next, departure;
    if (isWinterDepartureCommand(c)) {
      next = createWinterDeparture(before, c, signature);
      departure = next.offseasonDepartures.at(-1);
    } else if (isFaDeclarationCommand(c)) {
      next = createFaDeclaration(before, c, signature);
      departure = next.faDeclarations.at(-1);
    } else {
      if (!['offer-renewal', 'accept-renewal', 'reject-renewal'].includes(c.type)) fail('CPU契約整理の子取引が不正です。');
      next = renewalCandidate(before, c, project, snapshotAnnualSpendingProposals, currentEmployments);
      next = { ...next, transactions: [...next.transactions, { id: c.id, signature }] };
    }
    if (departure) next = { ...next, spending: { ...next.spending,
      offseasonDepartures: [...(before.spending.offseasonDepartures ?? []), departure] } };
    const projected = departure ? project(next) : next;
    const after = { ...projected, spending: snapshotAnnualSpendingProposals(projected.spending) };
    // reserveAnnualProposal already applies final floors and admission;
    // commitContractReservation rechecks the same held liability. Renewals
    // preserve ownership, and acceptance replaces the funded hold one-for-one.
    const assessment = departure ? assessTransactionSpending(before, after, 'spend', true)
      : { ok: true, rows: quoteAnnualSpendingPlan(after.spending) };
    if (!assessment.ok) fail(assessment.error);
    return { state: after,
      rows: assessment.rows, replayed: false };
  };
}

function* candidateSteps(input, command) {
  yield;
  const c = commandFor(command), before = withFloors(input), signature = stable(c);
  const receipt = input.transactions.find(r => r.id === c.id);
  if (receipt) {
    if (receipt.signature !== signature) fail('同じ取引IDの条件が変わっています。');
    return { state: input, rows: quoteAnnualSpendingPlan(before.spending), replayed: true,
      ...(receipt.faPersonnel ? { personnel: { winnerProposalIds: [...receipt.faPersonnel.winnerProposalIds], lostProposalIds: [...receipt.faPersonnel.lostProposalIds] } } : {}) };
  }
  assertRetirementCommandCompatible(before, c);
  if (isCpuContractsCommand(c)) {
    const result = yield* createCpuContractsSteps({ ...before, spending: snapshotAnnualSpendingProposals({ ...before.spending, ledger: snapshotContractLedger(before.spending.ledger) }) }, c, signature, cpuContractChildren(before));
    return { ...result, state: withFloors(result.state) };
  }
  if (isYearEndGrowthCommand(c)) {
    const state = withFloors(createYearEndGrowth(before, c, signature));
    return { state, rows: quoteAnnualSpendingPlan(state.spending), replayed: false };
  }
  if (isYearEndRetirementsCommand(c)) {
    const result = yield* createYearEndRetirementsSteps(before, c, signature, candidateSteps);
    return { ...result, state: withFloors(result.state) };
  }
  if (isOffseasonPostingCommand(c)) {
    const result = yield* createOffseasonPostingSteps(before, c, signature, candidateSteps);
    return { ...result, state: withFloors(result.state) };
  }
  if (input.phase === 'offseason' && !isAnnualPostingPhaseCommand(c) && !isGeneratedPostingRequestsCommand(c) && !isGeneratedPostingMarketCommand(c) && !isPostingMarketResultCommand(c) && !isPostingQualificationCommand(c) && !isPostingApplicationCommand(c) && !isPostingCompletionCommand(c) && !isPostingDepartureCommand(c) && !isOverseasDepartureCommand(c) && !isRetirementCommand(c) && !isWinterDepartureCommand(c) && !c.type.endsWith('renewal') && !c.type.endsWith('rookie') && !c.type.endsWith('fa') && !['settle-fa-compensation', 'submit-fa-protection', 'settle-fa-personnel', 'join-fa-personnel'].includes(c.type)) fail('オフの新制度取引は翌年度契約だけが接続済みです。');
  // Snapshot and receipt enter validation together; no unaudited intermediate state.
  let protectedState = isAnnualPostingPhaseCommand(c) ? yield* createAnnualPostingPhaseSteps(before, c, signature, prepareCpuPostingBudgetAdmission)
    : isGeneratedPostingRequestsCommand(c) ? createGeneratedPostingRequests(before, c, signature)
    : isGeneratedPostingMarketCommand(c) ? createGeneratedPostingMarket(before, c, signature)
    : isPostingMarketResultCommand(c) ? createPostingMarketResult(before, c, signature)
    : isPostingQualificationCommand(c) ? createPostingQualification(before, c, signature)
    : isPostingApplicationCommand(c) ? createPostingApplication(before, c, signature)
    : isExtraordinaryIncomeCommand(c) ? createExtraordinaryIncome(before, c, signature)
    : isPostingCompletionCommand(c) ? createPostingCompletion(before, c, signature)
    : isPostingDepartureCommand(c) ? createPostingDeparture(before, c, signature)
    : isOverseasDepartureCommand(c) ? createOverseasDeparture(before, c, signature)
    : isFaDeclarationCommand(c) ? createFaDeclaration(before, c, signature)
    : isRetirementCommand(c) ? createAnnualRetirement(before, c, signature)
    : isWinterDepartureCommand(c) ? createWinterDeparture(before, c, signature) : undefined;
  if (c.type === 'submit-fa-protection') {
    const record = createFaProtectionList(before, c);
    protectedState = { ...before, faProtectionLists: [...(before.faProtectionLists ?? []), record],
      transactions: [...before.transactions, { id: c.id, signature, faProtection: JSON.parse(JSON.stringify(record)) }] };
  }
  let personnel;
  if (c.type === 'settle-fa-personnel') {
    const result = createFaPersonnelSettlement(before, c, signature);
    protectedState = result.state; personnel = result.personnel;
  } else if (c.type === 'join-fa-personnel') protectedState = joinFaPersonnel(before, c, signature);
  const after = withFloors(protectedState ?? (c.type === 'trade' ? tradeCandidate(before, c)
    : c.type === 'convert-to-controlled' ? conversionCandidate(before, c)
    : c.type.endsWith('renewal') ? renewalCandidate(before, c)
    : c.type.endsWith('rookie') ? rookieCandidate(before, c) : faCandidate(before, c)));
  const mode = c.type === 'finalize-retirement' ? 'retirement' : c.type === 'trade' ? c.mode : 'spend';
  const assessment = assessTransactionSpending(before, after, mode,
    ['advance-posting-phase', 'trade', 'settle-fa-personnel', 'enter-market', 'declare-fa', 'end-contract', 'complete-posting', 'resolve-posting', 'run-posting-market'].includes(c.type));
  if (!assessment.ok) fail(assessment.error);
  const rows = assessment.rows;
  return { state: { ...after, transactions: protectedState ? after.transactions : [...after.transactions, { id: c.id, signature }] }, rows, replayed: false,
    ...(personnel ? { personnel } : {}) };
}

function candidate(input, command) {
  const steps = candidateSteps(input, command);
  let step; do { step = steps.next(); } while (!step.done);
  return step.value;
}

// Same native steps and admission rules, with scheduling boundaries only.
export async function applyAnnualTransactionAsync(state, command) {
  try {
    const steps = candidateSteps(state, command);
    let step, lastYield = -Infinity;
    while (!(step = steps.next()).done) {
      // CPU batches have thousands of small scheduling points. Coalesce only
      // those within one frame, rather than waiting a whole frame per child.
      // The first yield still paints the pending UI before any CPU work.
      const now = performance.now();
      if (!isCpuContractsCommand(command) || now - lastYield >= 16) {
        await yieldToBrowser(); lastYield = performance.now();
      }
    }
    return { ok: true, ...step.value };
  } catch (error) { return { ok: false, state, error: error.message }; }
}

// The world adapter shares this exact validation/floor projection with v1.
export function projectAnnualState(state) { return withFloors(state); }

export function quoteFaProtectionList(state, selector) {
  try { return { ok: true, protection: faProtectionView(withFloors(state), selector) }; }
  catch (error) { return { ok: false, error: error.message }; }
}

// Isolated read-only batch preview. The same market validator, reservation,
// roster floors and spending admission as quoteAnnualTransaction run for each
// proposal; only the unchanged source inspection is shared. Never return a
// candidate state, and never trust later mutations to the caller's source.
export function createAnnualAcquisitionPreview(input) {
  const isolated = structuredClone(input);
  const { state: checked, teams, players } = inspect({ ...isolated,
    spending: snapshotAnnualSpendingProposals(isolated.spending) });
  const capacities = new Map();
  const project = state => withRosterFloors(state, teams, players, capacities);
  const source = project(checked);
  return { quote(proposal, priorProposals = []) {
    try {
      let state = source;
      for (const p of [...priorProposals, proposal]) {
        const c = commandFor({ id: JSON.stringify(['quote', p.id]), type: 'offer-fa', proposal: p });
        if (state.transactions.some(t => t.id === c.id)) fail('提示済みの取引IDです。');
        const after = faCandidate(state, c, project, snapshotAnnualSpendingProposals);
        const assessment = assessTransactionSpending(state, after, 'spend', false);
        if (!assessment.ok) fail(assessment.error);
        state = after;
      }
      return { ok: true, rows: structuredClone(quoteAnnualSpendingPlan(state.spending)), replayed: false };
    } catch (error) { return { ok: false, error: error.message }; }
  } };
}

// Native offer-only batch. Offers do not alter employment, market ownership or
// historical provenance. Recheck those in full at both boundaries, and retain
// the same subject, capacity, floor and all-year spending admission per child.
export function createAnnualAcquisitionOfferBatch(input) {
  const isolated = structuredClone(input);
  const { state: checked, teams, players } = inspect(isolated);
  if (checked.phase !== 'offseason') fail('CPU市場一括提示はオフに処理してください。');
  const capacities = new Map(), project = s => withRosterFloors(s, teams, players, capacities);
  let state = project(checked), finished = false;
  return {
    apply(command, transactions) {
      try {
        if (finished) fail('CPU市場一括提示は確定済みです。');
        const c = commandFor(command);
        if (c.type !== 'offer-fa') fail('CPU市場一括提示の子取引が不正です。');
        const before = { ...state, transactions };
        if (before.transactions.some(t => t.id === c.id)) fail('市場提示の子取引IDが重複しています。');
        assertRetirementCommandCompatible(before, c);
        const after = project(faCandidate(before, c, project, snapshotAnnualSpendingProposals));
        const q = assessTransactionSpending(before, after, 'spend', false);
        if (!q.ok) fail(q.error);
        const snapshot = snapshotAnnualSpendingProposals(after.spending);
        state = { ...after, spending: { ...before.spending, ...after.spending, ledger: snapshot.ledger,
          reservations: [...snapshot.reservations], resolvedReservations: [...snapshot.resolvedReservations] },
        transactions: [...after.transactions, { id: c.id, signature: stable(c) }] };
        return { ok: true, state, rows: q.rows, replayed: false };
      } catch (error) { return { ok: false, error: error.message }; }
    },
    finish(transactions) {
      if (finished) fail('CPU市場一括提示は確定済みです。');
      finished = true;
      // Only ledger/holds remain immutable outside this private batch. Budget,
      // cost and other metadata must retain the ordinary caller mutability.
      const spending = Object.fromEntries(Object.entries(state.spending).map(([k,v]) =>
        [k, k === 'ledger' ? v : ['reservations','resolvedReservations'].includes(k) ? [...v] : structuredClone(v)]));
      return withFloors({ ...state, spending, transactions });
    }
  };
}

// Winter replies keep current ownership unchanged. Recompute the affected
// future intake/capacity/floors for every child; inspect all provenance at both
// ends. A prepared candidate is adopted only after the world adapter succeeds.
export function createAnnualOffseasonReplyBatch(input) {
  const isolated = structuredClone(input), checked = inspect(isolated);
  if (checked.state.phase !== 'offseason') fail('オフの回答一括処理が必要です。');
  const players = checked.players;
  const project = s => {
    const acquisitions = inspectAnnualAcquisitions(s), personnel = inspectFaPersonnelMoves(s);
    const capacities = new Map(s.teams.map(t => [t.id, checkedDraftCapacity(s,t,acquisitions,personnel)]));
    return withRosterFloors(s,new Map(s.teams.map(t=>[t.id,t])),players,capacities);
  };
  let state = project(checked.state), prepared, finished = false;
  return {
    prepare(command, transactions) {
      prepared = undefined;
      try {
        if (finished) fail('回答一括処理は確定済みです。');
        const c = commandFor(command);
        if (!['accept-renewal','reject-renewal','cancel-renewal','accept-fa','reject-fa','cancel-fa'].includes(c.type))
          fail('回答一括処理の子取引が不正です。');
        const before = project({ ...state, transactions });
        if (before.transactions.some(t=>t.id===c.id)) fail('回答の子取引IDが重複しています。');
        assertRetirementCommandCompatible(before,c);
        const candidate = c.type.endsWith('renewal') ? renewalCandidate(before,c,project,snapshotAnnualSpendingProposals)
          : faCandidate(before,c,project,snapshotAnnualSpendingProposals);
        const after = project(candidate), q = assessTransactionSpending(before,after,'spend',false);
        if (!q.ok) fail(q.error);
        const snapshot = snapshotAnnualSpendingProposals(after.spending);
        const next = { ...after, spending: { ...before.spending, ...after.spending, ledger: snapshot.ledger,
          reservations: [...snapshot.reservations], resolvedReservations: [...snapshot.resolvedReservations] },
        transactions: [...after.transactions,{id:c.id,signature:stable(c)}] };
        prepared = {ok:true,state:next,rows:q.rows,replayed:false};
        return prepared;
      } catch (error) { return {ok:false,error:error.message}; }
    },
    commit(result) {
      if (finished || !prepared || result !== prepared) fail('回答候補の確定順序を確認してください。');
      state = prepared.state; prepared = undefined;
    },
    finish(transactions) {
      if (finished || prepared) fail('未確定または確定済みの回答一括処理です。');
      finished = true;
      const spending = Object.fromEntries(Object.entries(state.spending).map(([k,v]) =>
        [k,k==='ledger'?v:['reservations','resolvedReservations'].includes(k)?[...v]:structuredClone(v)]));
      return withFloors({...state,spending,transactions});
    }
  };
}

// Read-only draft batch: inspect the unchanged official world once. Native
// reservation, roster-floor and aggregate spending admission remain shared.
export function createAnnualRookiePreview(input) {
  const isolated=structuredClone(input),{state:checked,teams,players}=inspect({...isolated,spending:snapshotAnnualSpendingProposals(isolated.spending)});
  const pendingAcquisitions=inspectAnnualAcquisitions(checked),pendingPersonnel=inspectFaPersonnelMoves(checked);
  const proposalCache=new Map();
  function evaluate(draftContext,proposals,spending=checked.spending) {
    try {
      const capacities=new Map(),project=s=>withRosterFloors(s,teams,players,capacities);
      const updated={...checked,spending,draftContext},seen=new Set();
      for(const team of updated.teams) {
        const capacity=checkedDraftCapacity(updated,team,pendingAcquisitions,pendingPersonnel);
        capacities.set(team.id,capacity);
        for(const p of [...capacity.acceptedPicks,...capacity.acceptedDevelopmentPicks]) {
          if(seen.has(p.id))fail('同じ新人が複数球団で受諾済みになっています。');seen.add(p.id);
        }
      }
      const before=project(updated);let after=before;
      for(const proposal of proposals) {
        const c=commandFor({id:JSON.stringify(['rookie-quote',proposal.id]),type:'reserve-rookie',proposal});
        const key=stable(c.proposal);
        if(!proposalCache.has(key)) {
          if(proposalCache.size>=256)proposalCache.delete(proposalCache.keys().next().value);
          proposalCache.set(key,snapshotAnnualProposal(c.proposal));
        }
        after=rookieCandidate(after,{...c,proposal:proposalCache.get(key)},project,snapshotAnnualSpendingProposals);
      }
      after=project(after);
      const q=assessTransactionSpending(before,after,'spend',false);
      if(!q.ok)fail(q.error);return {ok:true,rows:q.rows,spending:snapshotAnnualSpendingProposals(after.spending)};
    } catch(error){return {ok:false,error:error.message};}
  }


  // Operation-local candidates only. A later nomination adds one liability to
  // the last admitted immutable candidate instead of replaying the entire class.
  // Full pool/assignment identity is in the key; source ledger/policy is isolated.
  const candidates=new Map(),sourceHolds=new Set(checked.spending.reservations.map(h=>h.proposal.id));
  const contextKey=c=>stable({pool:c.draftPool,drafted:c.drafted,confirmedPicks:c.confirmedPicks});
  const remember=(key,spending)=>{if(candidates.size>=64)candidates.delete(candidates.keys().next().value);candidates.set(key,spending);};
  const result=q=>q.ok?{ok:true,rows:structuredClone(q.rows)}:{ok:false,error:q.error};
  return {quote(draftContext,proposals){return result(evaluate(draftContext,proposals));},
    quoteIncremental(previous,next,proposals) {
      try {
      if(new Set(proposals.map(p=>p.id)).size!==proposals.length || proposals.some(p=>sourceHolds.has(p.id)))
        return result(evaluate(next,proposals));
      const previousKey=contextKey(previous),nextKey=contextKey(next);
      const currentTerms=new Map(proposals.map(p=>[p.id,stable(p)]));
      let spending=candidates.get(previousKey);
      if(!spending) {
        try {
        const acceptedIds=new Set();
        for(const team of checked.teams) {
          const c=checkedDraftCapacity({...checked,draftContext:previous},team,pendingAcquisitions,pendingPersonnel);
          for(const p of [...c.acceptedPicks,...c.acceptedDevelopmentPicks])acceptedIds.add(p.id);
        }
        const q=evaluate(previous,proposals.filter(p=>acceptedIds.has(p.contract.playerId)));
        if(!q.ok)return result(evaluate(next,proposals));spending=q.spending;remember(previousKey,spending);
        }catch{return result(evaluate(next,proposals));}
      }
      // Removal, corrected terms or a changed assignment must start again from
      // the formal source; no stale hypothetical hold survives a changed input.
      const compatible=spending.reservations.every(h=>{
        if(sourceHolds.has(h.proposal.id))return true;
        if(currentTerms.get(h.proposal.id)!==stable(h.proposal))return false;
        try{validateRookieReservationSubject({...checked,draftContext:next},h.proposal);return true;}catch{return false;}
      });
      const ids=new Set(spending.reservations.map(h=>h.proposal.id));
      const q=compatible?evaluate(next,proposals.filter(p=>!ids.has(p.id)),spending):evaluate(next,proposals);
      if(q.ok)remember(nextKey,q.spending);return result(q);
      }catch(error){return {ok:false,error:error.message};}
    }};
}

// Native rookie-only batch. No world/revision is published by this helper.
// Same domain/floor/spending admission per child; full inspection at both ends.
export function createAnnualRookieBatch(input) {
  const isolated=structuredClone(input), inspected=inspect({...isolated,spending:snapshotAnnualSpendingProposals(isolated.spending)});
  const {players}=inspected;
  const pendingAcquisitions=inspectAnnualAcquisitions(inspected.state),pendingPersonnel=inspectFaPersonnelMoves(inspected.state);
  let state=inspected.state,capacityContext,capacities;
  const project=s=>{
    if(capacityContext!==s.draftContext) {
      capacityContext=s.draftContext;capacities=new Map();const seen=new Set();
      for(const team of s.teams) {
        const c=checkedDraftCapacity(s,team,pendingAcquisitions,pendingPersonnel);capacities.set(team.id,c);
        for(const p of [...c.acceptedPicks,...c.acceptedDevelopmentPicks]){if(seen.has(p.id))fail('同じ新人が複数球団で受諾済みになっています。');seen.add(p.id);}
      }
    }
    return withRosterFloors(s,new Map(s.teams.map(t=>[t.id,t])),players,capacities);
  };
  state=project(state);
  return { apply(command,draftContext=state.draftContext) {
    try {
      const c=commandFor(command);if(!['reserve-rookie','decline-rookie'].includes(c.type))fail('新人一括処理の子取引が不正です。');
      if(state.transactions.some(t=>t.id===c.id))fail('新人の子取引IDが重複しています。');
      const before=project({...state,draftContext});
      const after=project(rookieCandidate(before,c,project,snapshotAnnualSpendingProposals));
      const q=assessTransactionSpending(before,after,'spend',false);if(!q.ok)fail(q.error);
      state={...after,spending:snapshotAnnualSpendingProposals(after.spending),transactions:[...after.transactions,{id:c.id,signature:stable(c)}]};
      return {ok:true,state};
    }catch(error){return {ok:false,state,error:error.message};}
  }, finish() {return withFloors(state);} };
}

// An isolated spring batch: immutable spending proofs are shared, while each
// child uses the same join, capacity, floor and all-year spending admission.
// Historical provenance is inspected in full at both boundaries; joins cannot
// modify it. No intermediate state or unchecked projection escapes the batch.
export function createAnnualSpringJoinBatch(input) {
  const isolated=structuredClone(input);
  const checked=inspect({...isolated,spending:snapshotAnnualSpendingProposals(isolated.spending)});
  if(checked.state.phase!=='preseason')fail('春の正式加入は開幕前に処理してください。');
  const players=checked.players;
  let state=checked.state,finished=false;
  const project=s=>{
    const acquisitions=inspectAnnualAcquisitions(s),personnel=inspectFaPersonnelMoves(s);
    const capacities=new Map(s.teams.map(t=>[t.id,checkedDraftCapacity(s,t,acquisitions,personnel)]));
    return withRosterFloors(s,new Map(s.teams.map(t=>[t.id,t])),players,capacities);
  };
  state=project(state);
  return {
    apply(command) {
      try {
        if(finished)fail('加入一括処理は確定済みです。');
        const c=commandFor(command),signature=stable(c);
        if(!['join-rookie','join-fa','join-fa-personnel'].includes(c.type))fail('春の加入一括処理の子取引が不正です。');
        if(state.transactions.some(t=>t.id===c.id))fail('加入の子取引IDが重複しています。');
        const before=state;
        assertRetirementCommandCompatible(before,c);
        const candidate=c.type==='join-rookie'?rookieCandidate(before,c):c.type==='join-fa'?faCandidate(before,c):joinFaPersonnel(before,c,signature);
        const after=project(candidate),q=assessTransactionSpending(before,after,'spend',false);
        if(!q.ok)fail(q.error);
        state={...after,spending:snapshotAnnualSpendingProposals(after.spending),
          transactions:c.type==='join-fa-personnel'?after.transactions:[...after.transactions,{id:c.id,signature}]};
        return {ok:true};
      }catch(error){return {ok:false,error:error.message};}
    },
    finish() {
      if(finished)fail('加入一括処理は確定済みです。');
      finished=true;return withFloors(state);
    }
  };
}

export function quoteAnnualTransaction(state, command) {
  try { const r = candidate(state, command); return { ok: true, rows: r.rows, replayed: r.replayed, ...(r.personnel ? { personnel: r.personnel } : {}) }; }
  catch (error) { return { ok: false, error: error.message }; }
}
export function applyAnnualTransaction(state, command) {
  try { return { ok: true, ...candidate(state, command) }; }
  catch (error) { return { ok: false, state, error: error.message }; }
}

// A single hypothetical nomination uses the same transfer, floors and admission
// as the official group. This is read-only; formal groups must still be complete.
export function createFaPersonnelPreview(input) {
  const isolated = structuredClone(input);
  const before = withFloors({ ...isolated, spending: snapshotAnnualSpendingProposals(isolated.spending) });
  const cache = new Map();
  const quoteSelections = selections => {
    try {
      const c = commandFor({ id: JSON.stringify(['personnel-preview', selections]), type: 'settle-fa-personnel', selections });
      const signature = stable(c);
      if (!cache.has(signature)) {
        const after = withFloors(createFaPersonnelSettlement(before, c, signature, { preview: true }).state);
        const assessment = assessTransactionSpending(before, after, 'spend', true);
        if (!assessment.ok) fail(assessment.error);
        // A long editing session must not retain every possible combination.
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(signature, { ok: true, rows: assessment.rows });
      }
      return structuredClone(cache.get(signature));
    } catch (error) { return { ok: false, error: error.message }; }
  };
  return { quoteSelections, quote: (selection, priorSelections = []) => quoteSelections([...priorSelections, selection]) };
}
export function quoteFaPersonnelCandidate(input, selection) {
  try { return createFaPersonnelPreview(input).quote(selection); }
  catch (error) { return { ok: false, error: error.message }; }
}
