import { expect, it } from 'vitest';
import { marketActivity } from './report';

// Synthetic reporting inputs exercise aggregation only; real played-seed
// observations are produced exclusively by validate-annual-played.mjs.
it('counts formal offers, cross-club competition and every outcome from saved decisions and canonical contracts', () => {
  const proposal = (id, playerId, teamId, salary, years) => ({ id, teamId, marketEntry: { id: `entry-${playerId}`, kind: 'released' },
    contract: { contractId: `contract-${id}`, playerId, annualSalaryManYen: salary, termYears: years } });
  const proposals = [proposal('a', 'p', 1, 1000, 2), proposal('b', 'p', 2, 900, 1), proposal('c', 'q', 1, 700, 1),
    proposal('d', 'r', 1, 800, 1), proposal('e', 's', 1, 900, 1), proposal('f', 't', 1, 1000, 1)];
  const statuses = ['accepted', 'lost', 'rejected', 'expired', 'invalidated', 'pending'];
  const decisions = proposals.map((p, i) => ({ kind: 'cpu-acquisition', proposalId: p.id, teamId: p.teamId,
    playerId: p.contract.playerId, status: statuses[i], offeredClock: { offseasonTurn: 1 }, dueTurn: 3 }));
  decisions.push({ kind: 'human-renewal', teamId: 1, proposalId: 'unrelated', status: 'accepted' });
  const state = { teams: [{ id: 0 }, { id: 1 }, { id: 2 }], faPool: [{ id: 'q', marketEntry: { kind: 'released' } }],
    transactions: [{ id: 'cpu-contracts', cpuContracts: { rows: [{ teamId: 2, playerId: 'p', outcome: 'expiry' },
      { teamId: 1, playerId: 'q', outcome: 'domestic-fa' }, { teamId: 1, playerId: 'u', outcome: 'renewed' }] } }],
    spending: { reservations: [{ kind: 'offer', proposal: proposals[5] }],
      resolvedReservations: proposals.slice(0, 5).map(proposal => ({ kind: 'offer', proposal })),
      ledger: { records: [{ actionId: 'a', initialTeamId: 1, contract: proposals[0].contract, effectiveDate: '2027-02-01', changes: [] }] },
      faCompensations: [{ proposalId: 'a', resolution: 'pending' }] } };
  const before = structuredClone({ state, decisions }), report = marketActivity(state, decisions);
  expect(report.formalOffers).toBe(6); expect(report.competedPlayerIds).toEqual(['p']);
  expect(report.outcomes).toMatchObject({ accepted: 1, lost: 1, rejected: 1, expired: 1, invalidated: 1, pending: 1 });
  expect(report.teams.find(t => t.teamId === 1)).toMatchObject({ formalOffers: 5, competedPlayerIds: ['p'],
    contracts: [{ proposalId: 'a', contractId: 'contract-a', playerId: 'p', annualSalaryManYen: 1000, termYears: 2 }],
    offerTerms: { count: 5, minimumManYen: 700, medianManYen: 900, maximumManYen: 1000, totalAnnualManYen: 4400, termYears: { 1: 4, 2: 1 } },
    acceptedTerms: { count: 1, totalAnnualManYen: 1000, termYears: { 2: 1 } } });
  expect(report.teams.find(t => t.teamId === 2)).toMatchObject({ formalOffers: 1, outcomes: { lost: 1 }, contracts: [] });
  expect(report.teams.find(t => t.teamId === 0)).toMatchObject({ formalOffers: 0, outcomes: { accepted: 0, lost: 0 } });
  expect(report.supply).toMatchObject({ remaining: 1, remainingKinds: { released: 1 },
    cpuContractOutcomes: { expiry: 1, 'domestic-fa': 1, renewed: 1 } });
  expect(report.offers[0]).toMatchObject({ proposalId: 'a', status: 'accepted', proposal: proposals[0] });
  expect({ state, decisions }).toEqual(before);
});

it('reports a measured empty market with no formal bids and preserves its CPU supply causes', () => {
  const report = marketActivity({ teams: [{ id: 1 }], faPool: [],
    transactions: [{ cpuContracts: { rows: [{ teamId: 1, outcome: 'renewed' }, { teamId: 1, outcome: 'continuing' }] } }],
    spending: { reservations: [], resolvedReservations: [], ledger: { records: [] } } });
  expect(report).toMatchObject({ formalOffers: 0, outcomes: { accepted: 0, lost: 0, pending: 0 },
    supply: { remaining: 0, cpuContractOutcomes: { renewed: 1, continuing: 1 }, cpuDepartures: [] },
    teams: [{ formalOffers: 0, offerTerms: { count: 0, medianManYen: null }, contracts: [] }] });
});
