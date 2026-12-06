import { expect, it } from 'vitest';
import { createSeasonContract } from '../seasonContract';
import { createContractLedger, applyContractLedgerAction, snapshotContractLedger } from '../contractLedger';
import { quoteAnnualSpendingPlan, snapshotAnnualSpendingProposals, reserveContractProposal } from '../annualSpending';
const proposal=(id='rookie',playerId='new')=>({id,type:'sign',teamId:0,effectiveDate:'2027-02-01',contract:createSeasonContract({contractId:`contract-${id}`,playerId,signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:420,registrationType:'controlled',guaranteed:true})});
const plan=()=>({version:1,budgetSeason:2027,ledger:createContractLedger(),reservations:[],resolvedReservations:[],oneOffCosts:[],authorizations:[{teamId:0,season:2027,approvedManYen:10000,minimumRosterReserveManYen:0}]});
it('rechecks a changed immutable ledger for an overlapping employment',()=>{
  const held=snapshotAnnualSpendingProposals(reserveContractProposal(plan(),{kind:'rookie',proposal:proposal()}));
  expect(quoteAnnualSpendingPlan(held)[0].reservedManYen).toBe(420);
  const competing=proposal('other-contract','new');
  const ledger=applyContractLedgerAction(held.ledger,competing);
  expect(()=>quoteAnnualSpendingPlan({...held,ledger})).toThrow();
  expect(quoteAnnualSpendingPlan(held)[0].reservedManYen).toBe(420);
});
it('never trusts subsequent edits to a mutable ledger or proposal',()=>{
  const base=plan(),p=proposal(),held={...base,reservations:[{kind:'rookie',proposal:p}]};
  expect(quoteAnnualSpendingPlan(held)[0].reservedManYen).toBe(420);
  const signed=applyContractLedgerAction(createContractLedger(),proposal('conflict','new'));
  base.ledger.records.push(signed.records[0]);
  expect(()=>quoteAnnualSpendingPlan(held)).toThrow();
  const raw={...plan(),reservations:[{kind:'rookie',proposal:p}]};
  expect(quoteAnnualSpendingPlan(raw)[0].reservedManYen).toBe(420);
  p.contract.annualSalaryManYen=419;
  expect(()=>quoteAnnualSpendingPlan(raw)).toThrow();
});
it('still rejects duplicate holds and aggregate budget excess after a repeated snapshot quote',()=>{
  const base=plan();base.authorizations[0].approvedManYen=420;
  const held=snapshotAnnualSpendingProposals(reserveContractProposal(base,{kind:'rookie',proposal:proposal()}));
  expect(quoteAnnualSpendingPlan(held)[0].remainingManYen).toBe(0);
  expect(()=>reserveContractProposal(held,{kind:'rookie',proposal:proposal('second','other')})).toThrow();
  expect(()=>quoteAnnualSpendingPlan({...held,reservations:[...held.reservations,...held.reservations]})).toThrow();
});
it('a new closed-year snapshot cannot reuse an earlier valid admission',()=>{
  const held=snapshotAnnualSpendingProposals(reserveContractProposal(plan(),{kind:'rookie',proposal:proposal()}));
  quoteAnnualSpendingPlan(held);
  const ledger=snapshotContractLedger({...held.ledger,closedThroughSeason:2027});
  expect(()=>quoteAnnualSpendingPlan({...held,ledger})).toThrow();
});
