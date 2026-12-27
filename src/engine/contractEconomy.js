import { inspectAnnualStaff } from './annualStaff';
import { projectCoachTeams } from './coachPolicy';
import { inspectStadiumInvestments } from './annualClubCosts';
import { inspectSpringReceipts } from './annualSpringEvidence';
import { annualDraftClassProof } from './annualDraftEvidence';
import { prepareAnnualDraftWorld } from './annualDraftPreparation';
import { assertCpuContractsCoverage, cpuContractsIssue } from './annualCpuContracts';
import { requiresYearEndGrowth, growthContextFor, inspectGrowthOpening, yearEndGrowthRenewalIssue } from './annualYearEndGrowth';
import { nativeFaExerciseOrigins } from './annualFaDeclarations';
import { inspectRetirementCalendar } from './annualRetirements';
import { assertYearEndRetirementCoverage, requiresYearEndRetirements } from './annualYearEndRetirements';
import { inspectAnnualBudgetCoverage } from './annualBudgetPolicy';
import { employmentContractId, projectEmploymentPlayer, validateAnnualEmploymentContract, normalizeEmploymentContract } from './seasonContract';
import { createSeasonContract } from './seasonContract';
import { createContractLedger, applyContractLedgerAction, contractEmploymentAt, validateContractLedger } from './contractLedger';
import { applyAnnualTransactionAsync, applyAnnualTransaction, projectAnnualState, createAnnualAcquisitionOfferBatch, createAnnualOffseasonReplyBatch } from './annualTransactions';
import { quoteAnnualSpendingPlan, snapshotAnnualSpendingProposals } from './annualSpending';
import { draftCapacityContext, isIkuseiPlayer } from './rosterCapacity';
import { economyClockFor, validateEconomyClock } from './economyCalendar';
import { inspectAnnualDepartureCalendar } from './annualDepartures';
import { postingBudgetSupplement } from './postingIncome';
import { inspectAnnualIncome, inspectAnnualIncomeCalendar } from './annualIncome';
import { inspectOpenOffseason } from './annualOpenOffseason';

// A1-1a is a pure, fixture-only boundary. Activation/persistence is A1-1d/4b.
export const ANNUAL_ECONOMY_RELEASE_ENABLED = false;
const fail = message => { throw new Error(message); };
const validId = id => (typeof id === 'string' && id.trim().length > 0) || (Number.isSafeInteger(id) && id >= 0);
const counter = n => Number.isSafeInteger(n) && n >= 0;
const engineArrays = ['transactions', 'rosterRequirements', 'acquisitions', 'faProtectionLists',
  'faPersonnelMoves', 'faCompensationStandings', 'offseasonDepartures'];
const evidenceArrays = ['contracts', 'marketEntries', 'staff', 'clauses'];
const identity = world => ({ saveId: world.saveId, epoch: world.contractEconomy.epoch, baseRevision: world.contractEconomy.revision });
const sameIdentity = (a, b) => a && b && a.saveId === b.saveId && a.epoch === b.epoch && a.baseRevision === b.baseRevision;
const recordedContracts = spending => [...spending.ledger.records.map(r => r.contract),
  ...[...spending.reservations, ...spending.resolvedReservations].flatMap(r =>
    [r.proposal?.contract, ...(r.acceptedProposal ? [r.acceptedProposal.contract] : [])])];

function typedIds(ids) {
  const seen = new Map();
  for (const id of ids) {
    if (!validId(id) || (seen.has(String(id)) && seen.get(String(id)) !== id)) fail('識別IDの欠損・型の衝突を確認してください。');
    seen.set(String(id), id);
  }
}

function inspectContractClaims(spending, proposal) {
  const proposals = [...spending.reservations, ...spending.resolvedReservations].flatMap(r =>
    [r.proposal, ...(r.acceptedProposal ? [r.acceptedProposal] : [])]);
  if (proposal) proposals.push(proposal);
  const claims = [...spending.ledger.records.map(r => ({ id: r.actionId, teamId: r.initialTeamId, contract: r.contract })), ...proposals];
  typedIds(claims.map(p => employmentContractId(p.contract)));
  const seen = new Map();
  for (const p of claims) {
    const key = employmentContractId(p.contract), value = JSON.stringify([p.id, p.teamId, normalizeEmploymentContract(p.contract)]);
    // Accepted proposals appear both in history and ledger. Cancellation must
    // not free their contract identity for a different player or promise.
    if (seen.has(key) && seen.get(key) !== value) fail('契約IDを別の提示・条件へ再利用できません。');
    seen.set(key, value);
  }
}

function inspectBudgetApprovals(authorizations, budgetPolicies, supplements = []) {
  // Validate supplied evidence only; generating/rolling annual budgets is A1-1c.
  // Include extra supplied years, not only the minimum season..season+7 range.
  const approvals = list => {
    const rows = new Map();
    if (!Array.isArray(list)) fail('年度予算のpolicy・許可が未記録です。');
    for (const row of list) {
      if (!validId(row?.teamId) || !Number.isInteger(row?.season) || row.season < 1 || row.season > 9999)
        fail('年度予算の球団・年度を確認してください。');
      if (row?.approvedManYen === undefined || row.approvedManYen === null) fail('年度予算の承認額が未記録です。');
      if (!counter(row.approvedManYen)) fail('年度予算の承認額が不正です。');
      const key = JSON.stringify([row.teamId, row.season]);
      if (rows.has(key)) fail('同一球団・年度の予算policy・許可が重複しています。');
      rows.set(key, row.approvedManYen);
    }
    return rows;
  };
  const authorized = approvals(authorizations), recorded = approvals(budgetPolicies);
  if (authorized.size !== recorded.size || [...authorized.keys()].some(key => !recorded.has(key)))
    fail('同一球団・年度の予算policy・許可が未記録です。');
  for (const [key, amount] of authorized) {
    const [teamId, season] = JSON.parse(key);
    if (BigInt(amount) !== BigInt(recorded.get(key)) + BigInt(postingBudgetSupplement(supplements, teamId, season)))
    fail('同一球団・年度の予算policyと許可の承認額が一致しません。');
  }
  for (const a of supplements) if (!authorized.has(JSON.stringify([a.teamId, a.season])))
    fail('追加枠の対象年度の予算policyと許可が未記録です。');
}

function inspectEnvelope(world) {
  const e = world.contractEconomy;
  if (!validId(world.saveId) || !validId(e.epoch) || !counter(e.revision)
    || e.randomRoot?.algorithmVersion !== 1 || typeof e.randomRoot.seed !== 'string' || !e.randomRoot.seed.trim()
    || !Array.isArray(world.teams) || !Array.isArray(world.faPool) || !Array.isArray(world.mailbox) || !Array.isArray(world.news)
    || !Object.hasOwn(world, 'offseasonPlan') || (world.offseasonPlan !== null && (typeof world.offseasonPlan !== 'object' || Array.isArray(world.offseasonPlan)))
    || !world.faYears || typeof world.faYears !== 'object' || Array.isArray(world.faYears)
    || !e.engine || e.engine.version !== 2 || engineArrays.some(k => !Array.isArray(e.engine[k]))
    || ['teams', 'faPool', 'draftContext', 'season', 'phase', 'date', 'gameDay', 'economyIdentity', 'faExerciseBirth', 'yearEndGrowthContext'].some(k => Object.hasOwn(e.engine, k))
    || ['budgetPolicies', 'staffContracts', 'incomeReceipts', 'decisions'].some(k => !Array.isArray(e[k]))
    || e.cycle?.season !== world.year || !['playing', 'postseason', 'offseason-open', 'planning', 'ready-for-spring', 'new-season'].includes(e.cycle.stage)
    || !Array.isArray(e.cycle.transitionReceipts) || e.migration?.version !== 1
    || !['pending', 'applied', 'deferred'].includes(e.migration.status) || !Array.isArray(e.migration.issues)
    || !e.legacyEvidence || evidenceArrays.some(k => !Array.isArray(e.legacyEvidence[k]))) fail('新契約worldの必須データ・versionを確認してください。');
  validateEconomyClock(world);
  inspectAnnualDepartureCalendar(world);
  inspectRetirementCalendar(world);
  inspectAnnualIncomeCalendar(world);
  const spending = e.engine.spending;
  if (!spending || !Array.isArray(spending.ledger?.records) || !Array.isArray(spending.reservations)
    || !Array.isArray(spending.resolvedReservations)) fail('契約台帳・正式留保が未記録です。');
  const supplements = inspectAnnualIncome({ ...e.engine, ...e.clock, yearEndGrowthContext: growthContextFor(world), gameDay: world.gameDay, incomeReceipts: e.incomeReceipts, economyIdentity: identity(world) });
  inspectBudgetApprovals(spending.authorizations, e.budgetPolicies, supplements);
  inspectAnnualBudgetCoverage(world);
  inspectOpenOffseason(world);
  inspectStadiumInvestments(world);
  inspectAnnualStaff(world);
  inspectSpringReceipts(world);
  if (Object.hasOwn(spending, 'staffContracts') || Object.hasOwn(spending, 'offseasonDepartures')) fail('スタッフ契約・退団記録の投影を支出正本へ重複保存できません。');
  // All NEW native terms are guaranteed; v1 fixtures remain independent.
  const contracts = recordedContracts(spending);
  contracts.forEach(validateAnnualEmploymentContract);
  typedIds(e.engine.transactions.map(r => r?.id));
  inspectContractClaims(spending);
  typedIds([...spending.reservations, ...spending.resolvedReservations].map(r => r.proposal?.id));
}

export function contractEconomyMode(world) {
  const e = world?.contractEconomy;
  if (e === undefined) return 'legacy';
  if (!e || e.schemaVersion !== 1 || !['legacy', 'annual'].includes(e.mode)) fail('未知の契約制度・schemaです。');
  if (e.mode === 'annual') inspectEnvelope(world);
  else if (e.engine !== undefined) fail('旧制度へ新契約台帳を部分的に混在できません。');
  return e.mode;
}

export function toAnnualState(world) {
  if (contractEconomyMode(world) !== 'annual') fail('新契約制度のworldが必要です。');
  const e = world.contractEconomy;
  const state = projectAnnualState({ ...e.engine, spending: { ...e.engine.spending, staffContracts: e.staffContracts }, ...e.clock, teams: world.teams, faPool: world.faPool,
    yearEndGrowthContext: growthContextFor(world), gameDay: world.gameDay, incomeReceipts: e.incomeReceipts, economyRandomRoot: e.randomRoot,
    economyIdentity: identity(world), faExerciseBirth: e.faExerciseBirth, draftContext: draftCapacityContext(world.offseasonPlan, world.year, world.teams) });
  assertYearEndRetirementCoverage(state);
  assertCpuContractsCoverage(state);
  inspectGrowthOpening(world);
  return state;
}

function projectDraftPlan(world, state) {
  const before = draftCapacityContext(world.offseasonPlan, world.year, world.teams), after = state.draftContext;
  if (before.draftPool === after.draftPool && before.drafted === after.drafted && before.confirmedPicks === after.confirmedPicks) return world.offseasonPlan;
  // No draft object is persisted under engine. Existing result/view ownership wins.
  if (!world.offseasonPlan || world.offseasonPlan.year !== world.year) {
    if (after.draftPool.length || Object.keys(after.drafted).length || Object.keys(after.confirmedPicks).length) fail('新人結果の正本となるオフ計画がありません。');
    return world.offseasonPlan;
  }
  const p = world.offseasonPlan;
  return { ...p,
    ...(p.draftResult ? { draftResult: { ...p.draftResult, pool: after.draftPool, drafted: after.drafted } }
      : { draftPool: after.draftPool }),
    draftViews: { ...p.draftViews, draft: { ...p.draftViews?.draft, drafted: after.drafted },
      lottery: { ...p.draftViews?.lottery, confirmedPicks: after.confirmedPicks } } };
}

export function fromAnnualState(world, input) {
  if (contractEconomyMode(world) !== 'annual' || !sameIdentity(input.economyIdentity, identity(world))
    || input.season !== world.year || input.phase !== world.contractEconomy.clock.phase || input.date !== world.contractEconomy.clock.date
    || input.gameDay !== world.gameDay)
    fail('取引結果のworld・年度・revisionが一致しません。');
  if (JSON.stringify(input.spending?.staffContracts) !== JSON.stringify(world.contractEconomy.staffContracts)) fail('スタッフ年度契約の投影が正本と一致しません。');
  if (JSON.stringify(input.faExerciseBirth) !== JSON.stringify(world.contractEconomy.faExerciseBirth)) fail('FA行使出生証跡の投影が正本と一致しません。');
  const next = projectAnnualWorld(world, input);
  toAnnualState(next);
  return next;
}

// Unpublished domain projection for the civil-day scheduler. Callers must
// validate the final canonical world before exposing it to persistence.
export function projectAnnualWorld(world, input) {
  return projectCheckedAnnualWorld(world, projectAnnualState(input));
}

function projectCheckedAnnualWorld(world, state) {
  const rows = quoteAnnualSpendingPlan(state.spending);
  const rosterDate = state.phase === 'offseason' ? `${String(state.season).padStart(4, '0')}-11-30` : state.date;
  const employed = new Map(contractEmploymentAt(state.spending.ledger, rosterDate).map(e => [e.contract.playerId, e]));
  const projectPlayer = p => {
    const employment = employed.get(p.id);
    if (!employment) fail('現在の名簿に対応する雇用がありません。');
    const development = employment.registrationType === 'development';
    return { ...projectEmploymentPlayer(p, employment, state.season),
      育成: development, isIkusei: development };
  };
  const teams = projectCoachTeams(state.teams, world.contractEconomy.staffContracts, world.year).map(t => {
    const row = rows.find(r => r.teamId === t.id && r.season === state.spending.budgetSeason);
    if (!row) fail('現在の予算年度の追加余力が未記録です。');
    return { ...t, players: t.players.map(projectPlayer), farm: t.farm.map(projectPlayer), budget: row.remainingManYen };
  });
  const engine = Object.fromEntries(['version', 'spending', ...engineArrays,
    ...['retirementReservations', 'faDeclarations', 'faExerciseOrigins', 'faDeclarationContexts', 'overseasDepartures', 'postingDepartures', 'postingApplications', 'postingQualifications', 'postingMarketResults'].filter(k => state[k] !== undefined)].map(k => [k, state[k]]));
  const { staffContracts, offseasonDepartures, ...persistedSpending } = engine.spending;
  engine.spending = persistedSpending;
  const next = { ...world, teams, faPool: state.faPool, offseasonPlan: projectDraftPlan(world, state),
    contractEconomy: { ...world.contractEconomy, engine, incomeReceipts: state.incomeReceipts ?? world.contractEconomy.incomeReceipts } };
  return next;
}

function runCommand(world, command, apply = applyAnnualTransaction, inspectedState) {
  const state = inspectedState ?? toAnnualState(world), current = identity(world);
  if (!command || Object.keys(command).some(k => !['saveId', 'epoch', 'baseRevision', 'transaction'].includes(k))
    || command.saveId !== current.saveId || command.epoch !== current.epoch || !counter(command.baseRevision)
    || command.baseRevision > current.baseRevision || !command.transaction) fail('取引のsaveId・epoch・revisionが古いか未記録です。');
  const c = command.transaction;
  if (['offer-renewal', 'replace-renewal'].includes(c.type) && c.proposal?.teamId === world.myId
    && !state.transactions.some(r => r.id === c.id)) {
    const growthIssue = yearEndGrowthRenewalIssue(world);
    if (growthIssue) fail(growthIssue);
  }
  if (c.type === 'prepare-year-end-growth' && !state.transactions.some(r => r.id === c.id)
    && (!requiresYearEndGrowth(world) || world.contractEconomy.decisions.some(d => d.kind === 'human-renewal' && d.status === 'pending')))
    fail('オフ開始と引退判断を保存し、回答待ちの更改を解決してから成長を確定してください。');
  if ((typeof c.type === 'string' && c.type.includes('posting') || c.type === 'end-contract' && c.reason === 'posting')
    && !state.transactions.some(r => r.id === c.id) && requiresYearEndGrowth(world))
    fail('先に期末の引退判断と年度末成長・要求年俸を保存してください。');
  if (['advance-posting-phase', 'prepare-offseason-posting', 'generate-posting-requests'].includes(c.type)
    && !state.transactions.some(r => r.id === c.id) && requiresYearEndRetirements(world))
    fail('先に期末の引退判断を保存してください。');
  if (['prepare-cpu-contracts', 'advance-posting-phase', 'prepare-offseason-posting', 'prepare-year-end-retirements'].includes(c.type) && c.humanTeamId !== world.myId) fail('自球団の判断をCPUへ委任できません。');
  // Require the same opening evidence as the human entry for NEW decisions.
  // Saved pre-guard operations remain readable/replayable without backfilling it.
  if (c.type === 'prepare-year-end-retirements' && !state.transactions.some(r => r.id === c.id)
    && !requiresYearEndRetirements(world)) fail('オフ開始を保存してから期末引退判断を確定してください。');
  if (c.type === 'prepare-year-end-retirements' && !state.transactions.some(r => r.id === c.id)
    && world.contractEconomy.decisions.some(d => d.kind === 'human-renewal' && d.status === 'pending'))
    fail('回答待ちの更改を解決してから期末引退判断を確定してください。');
  if (c.type === 'prepare-offseason-posting' && !state.transactions.some(r => r.id === c.id)
    && world.contractEconomy.decisions.some(d => d.kind === 'human-renewal' && d.status === 'pending'
      && (state.retirementReservations ?? []).some(r => !r.finalization && r.playerId === d.playerId)))
    fail('回答待ちの更改を解決してから引退予約を確定してください。');
  if (c.type === 'prepare-cpu-contracts' && !state.transactions.some(r => r.id === c.id) && cpuContractsIssue(world)) fail(cpuContractsIssue(world));
  typedIds([...state.transactions.map(r => r.id), c.id]);
  if (c.type === 'depart-overseas' && !state.transactions.some(r => r.id === c.id)
    && world.contractEconomy.decisions.some(d => d.kind === 'human-acquisition' && d.status === 'pending' && d.playerId === c.playerId))
    fail('回答待ちのNPB獲得を解決してから海外離脱してください。');
  if (['request-posting', 'enter-market', 'reserve-retirement', 'finalize-retirement', 'declare-fa', 'end-contract', 'complete-posting', 'resolve-posting', 'run-posting-market'].includes(c.type) && (state.phase === 'season' || ['request-posting', 'finalize-retirement', 'declare-fa', 'end-contract', 'complete-posting', 'resolve-posting', 'run-posting-market'].includes(c.type))
    && !state.transactions.some(r => r.id === c.id)
    && world.contractEconomy.decisions.some(d => d.kind === 'human-renewal' && d.status === 'pending' && d.playerId === (c.playerId ?? state.postingApplications?.find(r => r.kind === 'request' && r.id === c.requestId)?.playerId ?? state.retirementReservations?.find(r => r.id === c.reservationId)?.playerId)))
    fail('回答待ちの更改を解決してから退団してください。');
  if (c.proposal) {
    if (c.proposal.contract?.guaranteed !== true) fail('新しい契約の保証を外すことはできません。');
    typedIds([...state.spending.reservations, ...state.spending.resolvedReservations].map(r => r.proposal.id).concat(c.proposal.id));
    inspectContractClaims(state.spending, c.proposal);
  }
  const checkResult = result => {
    if (!result.ok) fail(result.error);
    if (command.baseRevision !== current.baseRevision && !result.replayed) fail('取引のrevisionが古くなっています。');
    if (!result.replayed && !counter(current.baseRevision + 1)) fail('契約revisionが安全な範囲を超えています。');
    return result;
  };
  let candidateState = state;
  if (c.type === 'offer-renewal' && c.proposal?.teamId === world.myId
    && command.baseRevision === current.baseRevision && !state.transactions.some(r => r.id === c.id)) {
    // Initial admission above remains cold/full. Reuse the existing immutable
    // ledger/terms only inside this one candidate; mutable budget/cost metadata
    // and every derived plan still pass the ordinary transaction inspections.
    const snapshot = snapshotAnnualSpendingProposals(state.spending);
    candidateState = { ...state, spending: { ...state.spending, ledger: snapshot.ledger,
      reservations: [...snapshot.reservations], resolvedReservations: [...snapshot.resolvedReservations] } };
  }
  const result = apply(candidateState, c);
  return result instanceof Promise ? result.then(checkResult) : checkResult(result);
}

function prepareCommandWorld(world, command) {
  if (command?.transaction?.type === 'prepare-cpu-contracts'
    && world.contractEconomy?.engine.transactions.some(t => t.yearEndGrowth?.season === world.year)
    && !world.contractEconomy.engine.transactions.some(t => t.id === command.transaction.id))
    return prepareAnnualDraftWorld(world);
  return world;
}

export function quoteEconomyCommand(world, command) {
  try {
    const result = runCommand(prepareCommandWorld(world, command), command);
    return { ok: true, rows: result.rows, replayed: result.replayed,
      effects: { transactionId: command.transaction.id, nextRevision: world.contractEconomy.revision + Number(!result.replayed) } };
  } catch (error) { return { ok: false, error: error.message }; }
}

function reducedWorld(world, result, project = fromAnnualState) {
  if (result.replayed) return { ok: true, world, replayed: true };
  let next = project(world, result.state);
  const cpu = result.state.transactions.find(t => t.cpuContracts?.season === world.year
    && !world.contractEconomy.engine.transactions.some(old => old.id === t.id));
  if(cpu && world.offseasonPlan?.draftEvaluation)next = { ...next, contractEconomy: { ...next.contractEconomy,
    engine: { ...next.contractEconomy.engine, transactions: next.contractEconomy.engine.transactions.map(t =>
      t.id === cpu.id ? { ...t, draftPreparation: annualDraftClassProof(next) } : t) } } };
  return { ok: true, world: { ...next, contractEconomy: { ...next.contractEconomy, revision: world.contractEconomy.revision + 1 } }, replayed: false };
}

// Used only by the synchronous CPU-offer round, which owns the isolated world
// and rolls back the whole candidate on failure. No caller-supplied validator
// or skip flag enters the public single-command paths.
export function createCpuAcquisitionEconomyBatch(world) {
  let state = toAnnualState(world), finished = false;
  const batch = createAnnualAcquisitionOfferBatch(state);
  return {
    apply(current, transaction) {
      if (finished || transaction.type !== 'offer-fa') fail('CPU市場一括提示の子取引が不正です。');
      state = { ...state, transactions: current.contractEconomy.engine.transactions,
        economyIdentity: identity(current) };
      const result = runCommand(current, { ...identity(current), transaction },
        (input, c) => batch.apply(c, input.transactions), state);
      const reduced = reducedWorld(current, result, projectCheckedAnnualWorld);
      state = result.state;
      return reduced;
    },
    finish(current) {
      if (finished) fail('CPU市場一括提示は確定済みです。');
      finished = true;
      return fromAnnualState(current, { ...batch.finish(current.contractEconomy.engine.transactions),
        economyIdentity: identity(current) });
    }
  };
}

// The reply controller owns this unpublished candidate. Failed acceptance must
// leave both layers untouched so its existing cancellation fallback can run.
export function createOffseasonReplyEconomyBatch(world) {
  let state = toAnnualState(world), finished = false;
  const batch = createAnnualOffseasonReplyBatch(state);
  return {
    apply(current, transaction) {
      try {
        if (finished) fail('回答一括処理は確定済みです。');
        const before = {...state,transactions:current.contractEconomy.engine.transactions,economyIdentity:identity(current)};
        const result = runCommand(current,{...identity(current),transaction},
          (input,c)=>batch.prepare(c,input.transactions),before);
        const reduced = reducedWorld(current,result,projectCheckedAnnualWorld);
        // checkResult and projection may fail after engine preparation. Commit
        // only after both succeed; a failed stage never consumes the reply ID.
        batch.commit(result); state = result.state;
        return reduced;
      } catch (error) { return {ok:false,world:current,replayed:false,error:error.message}; }
    },
    finish(current) {
      if (finished) fail('回答一括処理は確定済みです。');
      finished = true;
      return fromAnnualState(current,{...batch.finish(current.contractEconomy.engine.transactions),economyIdentity:identity(current)});
    }
  };
}

// Human offers share immutable evidence only while computing the candidate.
// Public callers retain the mutable world contract, including nested history.
function mutableHumanOfferResult(result, command) {
  if (result.replayed || command?.transaction?.type !== 'offer-renewal'
    || command.transaction.proposal?.teamId !== result.world.myId) return result;
  const world = result.world, e = world.contractEconomy, spending = e.engine.spending;
  const evidence = structuredClone({ ledger: spending.ledger, reservations: spending.reservations,
    resolvedReservations: spending.resolvedReservations });
  return { ...result, world: { ...world, contractEconomy: { ...e,
    engine: { ...e.engine, spending: { ...spending, ...evidence } } } } };
}
export function reduceEconomyCommand(world, command) {
  const original = world;
  try {
    world = prepareCommandWorld(world, command);
  } catch (error) { return { ok: false, world: original, replayed: false, error: error.message }; }
  try { return mutableHumanOfferResult(reducedWorld(world, runCommand(world, command)), command); }
  catch (error) { return { ok: false, world: original, replayed: false, error: error.message }; }
}
export async function reduceEconomyCommandAsync(world, command) {
  const original = world;
  try {
    world = prepareCommandWorld(world, command);
  } catch (error) { return { ok: false, world: original, replayed: false, error: error.message }; }
  try { return mutableHumanOfferResult(reducedWorld(world, await runCommand(world, command, applyAnnualTransactionAsync)), command); }
  catch (error) { return { ok: false, world: original, replayed: false, error: error.message }; }
}

export function createAnnualNewGameWorld({ teams, faPool, myId, saveId, season, policy, randomRoot }) {
  const clock = economyClockFor({ season, phase: 'preseason' });
  if (!Array.isArray(teams) || !teams.length || !teams.some(t => t.id === myId) || !Array.isArray(faPool)
    || !policy || ['authorizations', 'rosterRequirements', 'budgetPolicies'].some(k => !Array.isArray(policy[k])))
    fail('新規ゲームの名簿・明示した年度policyが必要です。');
  for (const t of teams) for (let y = season; y <= season + 7; y++) {
    const match = list => list.filter(r => r?.teamId === t.id && r.season === y);
    if (match(policy.authorizations).length !== 1 || match(policy.rosterRequirements).length !== 1 || match(policy.budgetPolicies).length !== 1)
      fail('新規ゲームの全審査年度にpolicy・許可・人数計画が必要です。');
  }
  inspectBudgetApprovals(policy.authorizations, policy.budgetPolicies);
  const ledger = createContractLedger();
  for (const team of teams) {
    if (!Array.isArray(team.players) || !Array.isArray(team.farm)) fail('初期名簿の一軍・二軍が未記録です。');
    for (const p of [...team.players, ...team.farm]) {
      const contract = createSeasonContract({ contractId: JSON.stringify(['initial-contract', saveId, p.id]), playerId: p.id,
        signedSeason: season, agreementPhase: 'preseason', purpose: 'acquisition', termYears: p.contractYearsLeft,
        annualSalaryManYen: p.salary, guaranteed: true, registrationType: isIkuseiPlayer(p) ? 'development' : 'controlled' });
      // Validate each independent initial sign, then reconcile the complete
      // ledger once; rebuilding the full 780-player ledger per sign is quadratic.
      const signed = applyContractLedgerAction(createContractLedger(), { id: JSON.stringify(['initial-sign', saveId, p.id]), type: 'sign',
        teamId: team.id, effectiveDate: clock.date, contract });
      ledger.records.push(signed.records[0]);
    }
  }
  validateContractLedger(ledger);
  const initialId = JSON.stringify(['new-game', saveId]);
  const world = { teams, faPool: faPool.map(p => {
    if (p.marketEntry !== undefined) fail('新規市場候補に過去の市場履歴を混在できません。');
    return { ...p, isFA: true, marketEntry: { id: JSON.stringify(['initial-market', saveId, p.id]), kind: 'released', enteredDate: clock.date } };
  }), myId, saveId, year: season, gameDay: 1, schedule: null, faYears: {}, offseasonPlan: null, mailbox: [], news: [],
  contractEconomy: { schemaVersion: 1, mode: 'annual', epoch: initialId, revision: 0, randomRoot: { ...randomRoot }, clock,
    cycle: { season, stage: 'new-season', transitionReceipts: [] },
    engine: { version: 2, spending: { version: 1, budgetSeason: season, ledger, authorizations: policy.authorizations,
      reservations: [], resolvedReservations: [], oneOffCosts: [] }, transactions: [], rosterRequirements: policy.rosterRequirements,
      acquisitions: [], faProtectionLists: [], faPersonnelMoves: [], faCompensationStandings: [], offseasonDepartures: [] },
    budgetPolicies: policy.budgetPolicies, staffContracts: [], incomeReceipts: [], decisions: [],
    migration: { version: 1, status: 'applied', migrationId: initialId, fromSaveId: saveId, observedSeason: season, earliestOffseason: season, issues: [] },
    legacyEvidence: { contracts: [], marketEntries: [], staff: [], clauses: [] } } };
  world.contractEconomy.faExerciseBirth = { version: 1, season, marketPlayerIds: faPool.map(p => p.id) };
  world.contractEconomy.engine.faExerciseOrigins = nativeFaExerciseOrigins(world);
  // This pure constructor is intentionally not called by normal new-game hooks.
  const next = fromAnnualState(world, toAnnualState(world));
  return structuredClone(next);
}
