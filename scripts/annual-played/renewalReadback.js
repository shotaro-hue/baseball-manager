// The same native-save contract is used before publishing a normal offer and
// before recovering a timed-out offer. No game state is changed here.
const countKeys = ['contracts', 'reservations', 'resolutions', 'transactions',
  'postingApplications', 'transitionReceipts', 'authorizations', 'oneOffCosts', 'teamHistory'];
const requireValue = (ok, message) => { if (!ok) throw Error(message); };

export function renewalOfferProofForWorld(world, expected) {
  const e = world.contractEconomy;
  const decisions = e.decisions.filter(d => d.kind === 'human-renewal'
    && d.playerId === expected.playerId && d.teamId === world.myId && d.season === world.year);
  const d = decisions[0], a = d?.request?.action;
  const holds = e.engine.spending.reservations.filter(r => r.kind === 'renewal' && r.proposal?.id === d?.proposalId);
  const p = holds[0]?.proposal, c = p?.contract;
  requireValue(world.saveId === expected.saveId && world.year === expected.year
    && world.gameDay === expected.day && e.clock.phase === 'offseason'
    && world.myId === expected.teamId && e.revision === expected.revision + 1
    && decisions.length === 1 && d?.status === 'pending'
    && d.request.saveId === world.saveId && d.request.epoch === e.epoch
    && d.request.baseRevision === expected.revision && a?.type === 'offer'
    && a.playerId === expected.playerId && a.salary === expected.salary && a.years === expected.years
    && holds.length === 1 && p?.teamId === world.myId && c?.playerId === expected.playerId
    && c.signedSeason === world.year && c.startSeason === world.year + 1
    && c.annualSalaryManYen === expected.salary && c.termYears === expected.years && c.guaranteed === true,
  'Renewal offer did not publish the requested native proposal');
  return { proposalId: d.proposalId, playerId: d.playerId, teamId: d.teamId, season: d.season,
    status: d.status, baseRevision: d.request.baseRevision, revision: e.revision,
    salary: a.salary, years: a.years, startSeason: c.startSeason, guaranteed: c.guaranteed };
}

// Ignore only projections permitted to change for this new pending offer.
// Every existing ledger/transaction/decision/reservation and every other club
// remains part of the comparison, including all budget approvals.
export function renewalInvariantValue(world, expected, published = false) {
  const e = world.contractEconomy;
  const proposalId = published ? renewalOfferProofForWorld(world, expected).proposalId : null;
  const transactionId = JSON.stringify(['human-renewal', 'offer', proposalId]);
  const spending = e.engine.spending;
  if (published) requireValue(e.decisions.filter(d => d.proposalId === proposalId).length === 1
    && e.engine.transactions.filter(t => t.id === transactionId).length === 1
    && spending.reservations.filter(h => h.proposal?.id === proposalId).length === 1,
    'Renewal append identity is missing or duplicated');
  return {
    teams: world.teams.map(t => t.id === expected.teamId ? {...t, budget: null} : t),
    economy: {...e, revision: expected.revision,
      decisions: e.decisions.filter(d => !published || d.proposalId !== proposalId),
      engine: {...e.engine,
        transactions: e.engine.transactions.filter(t => !published || t.id !== transactionId),
        spending: {...spending,
          reservations: spending.reservations.filter(h => !published || h.proposal?.id !== proposalId),
          authorizations: spending.authorizations.map(a => a.teamId === expected.teamId
            && a.season >= expected.year + 1 && a.season <= expected.year + expected.years
            ? {...a, minimumRosterReserveManYen: null} : a)}}}
  };
}

export function assertRenewalReadback(expected, data) {
  requireValue(expected && typeof expected.saveId === 'string' && expected.saveId.length > 0,
    'Missing renewal save identity');
  requireValue(Number.isSafeInteger(expected.teamId) && expected.teamId >= 0 && expected.teamId < 12
    && Number.isSafeInteger(expected.salary) && expected.salary > 0
    && Number.isSafeInteger(expected.years) && expected.years >= 1 && expected.years <= 7,
  'Invalid requested renewal terms');
  requireValue(data?.saveId === expected.saveId && data.load?.source === 'primary'
    && data.load.status === 'primary', 'Renewal requires a healthy primary of the same save');
  requireValue(['complete', 'legacy_unverified'].includes(data.archive?.status),
    'Renewal archive receipt is missing or incomplete');
  requireValue(data.year === expected.year && data.day === expected.day && data.phase === 'offseason'
    && data.myId === expected.teamId && Number.isSafeInteger(expected.revision)
    && data.revision === expected.revision + 1, 'Renewal save position/revision differs');
  requireValue(typeof expected.invariantHash === 'string' && /^[a-f0-9]{64}$/.test(expected.invariantHash)
    && data.renewalInvariantHash === expected.invariantHash, 'Renewal changed existing economy history or clubs');
  const p = data.renewalOfferProof;
  requireValue(p && typeof p.proposalId === 'string' && p.proposalId.length > 0
    && p.playerId === expected.playerId && p.teamId === expected.teamId && p.season === expected.year
    && p.status === 'pending' && p.baseRevision === expected.revision && p.revision === data.revision
    && p.salary === expected.salary && p.years === expected.years
    && p.startSeason === expected.year + 1 && p.guaranteed === true,
  'Renewal proposal identity or terms differ');
  requireValue(expected.counts && data.counts
    && Object.keys(expected.counts).sort().join() === Object.keys(data.counts).sort().join()
    && countKeys.every(k => Object.hasOwn(expected.counts, k))
    && Object.keys(expected.counts).every(k => Number.isSafeInteger(expected.counts[k]) && expected.counts[k] >= 0
    && Number.isSafeInteger(data.counts?.[k])
    && data.counts[k] === expected.counts[k] + Number(k === 'transactions' || k === 'reservations')),
  'Renewal changed transaction/reservation or other counts');
  requireValue(Array.isArray(expected.hashes) && expected.hashes.length === 13
    && Array.isArray(data.hashes) && data.hashes.length === 13
    && expected.hashes.every(h => typeof h === 'string' && h.length > 0)
    && data.hashes.every(h => typeof h === 'string' && h.length > 0)
    && data.hashes.every((h, i) => i < 2 || h === expected.hashes[i]),
  'Renewal changed past or official data');
  return p;
}
