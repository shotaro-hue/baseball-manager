import { expect, it } from 'vitest';
import { createContractLedger, applyContractLedgerAction } from '../contractLedger';
import { createSeasonContract } from '../seasonContract';
import { quoteAnnualSpendingPlan as quote, snapshotAnnualSpendingProposals as snapshot,
  assessAnnualSpendingChange as assess, reserveContractProposal, commitContractReservation } from '../annualSpending';
import { competingCompensationWorld } from './fixtures/faCompensationWorld';
import { reduceEconomyCommand } from '../contractEconomy';

const proposal = (id, salary = 1000) => ({ id, type: 'sign', teamId: 0, effectiveDate: '2027-02-01',
  contract: createSeasonContract({ contractId: id, playerId: id, signedSeason: 2026, agreementPhase: 'offseason',
    purpose: 'renewal', termYears: 1, annualSalaryManYen: salary, guaranteed: true, registrationType: 'controlled' }) });
const plan = () => ({ version: 1, budgetSeason: 2027, ledger: createContractLedger(), reservations: [], resolvedReservations: [],
  oneOffCosts: [], authorizations: [{ teamId: 0, season: 2027, approvedManYen: 50000, minimumRosterReserveManYen: 420 }] });

it('keeps cold quotes equal to full evidence for liabilities, guarantees, holds, staff and costs', () => {
  const p = proposal('accepted');
  let source = commitContractReservation(reserveContractProposal(plan(), { kind: 'renewal', proposal: p }), p);
  source.ledger = applyContractLedgerAction(source.ledger, { id: 'release', type: 'end', contractId: 'accepted',
    teamId: 0, effectiveDate: '2027-07-01', reason: 'release', settlement: 'retain' });
  source = reserveContractProposal(source, { kind: 'renewal', proposal: proposal('pending') });
  source.staffContracts = [{ id: 'coach', teamId: 0, season: 2027, role: 'batting', annualSalaryManYen: 800 }];
  source.oneOffCosts = [{ id: 'stadium', teamId: 0, season: 2027, kind: 'stadium', amountManYen: 1000 }];
  const rows = quote(structuredClone(source));
  expect(rows).toEqual(quote(snapshot(structuredClone(source))));
  expect(rows[0]).toMatchObject({ salaryManYen: 500, guaranteeManYen: 500, reservedManYen: 1000, staffManYen: 800, oneOffManYen: 1000 });
  // A quote must not install an incomplete certificate or trust a later edit.
  source.resolvedReservations[0].proposal.contract.annualSalaryManYen++;
  expect(() => quote(source)).toThrow();
});

it('validates nonempty FA compensation identically and rejects missing payment evidence', () => {
  let world = competingCompensationWorld();
  for (const proposalId of ['bid0', 'bid1']) {
    const result = reduceEconomyCommand(world, { saveId: world.saveId, epoch: world.contractEconomy.epoch,
      baseRevision: world.contractEconomy.revision, transaction: { id: `pay-${proposalId}`, type: 'settle-fa-compensation',
        proposalId, teamId: world.contractEconomy.engine.spending.resolvedReservations.find(r => r.proposal.id === proposalId).proposal.marketEntry.originTeamId,
        method: 'cash-only' } });
    expect(result.ok, result.error).toBe(true);
    world = result.world;
  }
  const source = world.contractEconomy.engine.spending;
  expect(quote(structuredClone(source))).toEqual(quote(snapshot(structuredClone(source))));
  const broken = structuredClone(source);
  expect(broken.oneOffCosts.length).toBeGreaterThan(0);
  broken.oneOffCosts.pop();
  expect(() => quote(broken)).toThrow();
});

it('retains complete admission evidence after a quote for mutable and immutable plans', () => {
  const held = reserveContractProposal(plan(), { kind: 'renewal', proposal: proposal('held') });
  for (const before of [structuredClone(held), snapshot(structuredClone(held))]) {
    quote(before);
    expect(assess(before, before).ok).toBe(true);
    const erased = { ...before, reservations: [] };
    quote(erased); // Valid standalone state, invalid history extension.
    expect(() => assess(before, erased)).toThrow();
    const reapproved = { ...before, authorizations: before.authorizations.map(a => ({ ...a, approvedManYen: a.approvedManYen + 1 })) };
    quote(reapproved);
    expect(() => assess(before, reapproved)).toThrow();
  }
});

it('does not hide duplicates, missing authorizations or unsafe totals in a read-only quote', () => {
  const held = reserveContractProposal(plan(), { kind: 'renewal', proposal: proposal('held') });
  for (const source of [held, structuredClone(snapshot(held))]) {
    expect(() => quote({ ...source, reservations: [...source.reservations, ...source.reservations] })).toThrow();
    expect(() => quote({ ...source, authorizations: [] })).toThrow();
  }
  const source = plan();
  source.oneOffCosts = [0, 1].map(id => ({ id, teamId: 0, season: 2027, kind: 'stadium', amountManYen: Number.MAX_SAFE_INTEGER }));
  expect(() => quote(source)).toThrow('金額の合計が安全な範囲を超えています。');
});
