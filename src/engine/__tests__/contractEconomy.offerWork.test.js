import { expect, it, vi } from 'vitest';
import * as terms from '../seasonContract';
import { renewalFixture } from './fixtures/renewalWorld';
import { renewalRequest, reduceRenewalRequest } from '../renewalDecisions';
import { economyFixture, renewalEnvelope } from './fixtures/economyWorld';
import { quoteEconomyCommand, reduceEconomyCommand, reduceEconomyCommandAsync } from '../contractEconomy';
import { validateEconomySave } from '../economyPersistence';
import { quoteAnnualSpendingPlan } from '../annualSpending';

it('bounds unchanged contract normalization during one human offer', () => {
  const world = structuredClone(renewalFixture());
  const id = world.contractEconomy.engine.spending.ledger.records[0].contract.contractId;
  const spy = vi.spyOn(terms, 'createSeasonContract');
  let result, count;
  try {
    result = reduceRenewalRequest(world, renewalRequest(world, {type:'offer',playerId:0,salary:12000,years:3}));
    count = spy.mock.calls.filter(([contract]) => contract.contractId === id).length;
  } finally { spy.mockRestore(); }
  expect(result.ok, result.error).toBe(true);
  // Leave headroom for the distinct admission/final checks, but prevent the
  // old 54 normalizations of an unchanged prior record in this tiny fixture.
  expect(count).toBeLessThan(40);
});


it('keeps raw legacy fields and quote/sync/async results without freezing caller metadata', async () => {
  const world = structuredClone(economyFixture());
  const spending = world.contractEconomy.engine.spending;
  spending.ledger.records[0].legacyObservation = { text: 'preserve raw order' };
  spending.ledger.records[0].contract.legacyTerms = ['unknown', 1];
  const before = structuredClone(world), recordJson = JSON.stringify(spending.ledger.records[0]);
  const command = renewalEnvelope(world);
  const quote = quoteEconomyCommand(world, command);
  const sync = reduceEconomyCommand(world, command);
  const asyncResult = await reduceEconomyCommandAsync(structuredClone(world), structuredClone(command));
  expect(quote.ok, quote.error).toBe(true);
  expect(sync.ok, sync.error).toBe(true);
  expect(asyncResult).toEqual(sync);
  expect(JSON.stringify(sync.world.contractEconomy.engine.spending.ledger.records[0])).toBe(recordJson);
  expect(world).toEqual(before);
  expect(Object.isFrozen(spending.ledger.records[0])).toBe(false);
  for (const returned of [sync.world, asyncResult.world]) {
    const ledger = returned.contractEconomy.engine.spending.ledger, record = ledger.records[0];
    expect(() => { record.contract.legacyTerms.push('caller edit'); record.contract.legacyTerms.pop();
      ledger.records.push(null); ledger.records.pop(); record.changes.push(null); record.changes.pop(); }).not.toThrow();
    expect(JSON.stringify(record)).toBe(recordJson);
  }
  validateEconomySave(sync.world);
  const replay = reduceEconomyCommand(sync.world, command);
  expect(replay).toMatchObject({ok:true,replayed:true});
  expect(replay.world).toBe(sync.world);
  for (const field of ['authorizations','oneOffCosts','reservations','resolvedReservations']) {
    const array = sync.world.contractEconomy.engine.spending[field], size = array.length;
    expect(() => { array.push(null); array.pop(); }).not.toThrow();
    expect(array).toHaveLength(size);
  }
});

it('rechecks changed budget metadata and cold ledger terms after the offer', () => {
  const world = structuredClone(economyFixture()), result = reduceEconomyCommand(world, renewalEnvelope(world));
  expect(result.ok, result.error).toBe(true);
  const cold = JSON.parse(JSON.stringify(result.world));
  cold.contractEconomy.engine.spending.ledger.records[0].contract.annualSalaryManYen++;
  expect(() => validateEconomySave(cold)).toThrow();
  const budget = result.world.contractEconomy.engine.spending.authorizations.find(r => r.teamId === 0 && r.season === 2027);
  const plan = result.world.contractEconomy.engine.spending;
  const oldApproved = budget.approvedManYen;
  const before = quoteAnnualSpendingPlan(plan).find(r => r.teamId === 0 && r.season === 2027);
  expect(() => { budget.approvedManYen = 0; }).not.toThrow();
  // Quotes disclose deficits; admission/load rejects them. The derived plan
  // must recompute the changed metadata rather than reuse an old quote.
  const after = quoteAnnualSpendingPlan(plan).find(r => r.teamId === 0 && r.season === 2027);
  expect(after.remainingManYen).toBe(before.remainingManYen - oldApproved);
  expect(after.remainingManYen).toBeLessThan(0);
  expect(() => validateEconomySave(result.world)).toThrow();
});

it('returns the exact unchanged original on a rejected new offer', () => {
  const world = structuredClone(economyFixture()), before = structuredClone(world);
  const result = reduceEconomyCommand(world, renewalEnvelope(world, {salary:100000000}));
  expect(result.ok).toBe(false);
  expect(result.world).toBe(world);
  expect(world).toEqual(before);
  expect(Object.isFrozen(world.contractEconomy.engine.spending.ledger.records[0])).toBe(false);
});
