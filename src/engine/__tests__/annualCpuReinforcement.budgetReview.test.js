import {it,expect} from 'vitest';
import {fixture,free,player,report,freeze,json,success} from './fixtures/cpuReinforcement';
import {applyAnnualTransaction,quoteAnnualTransaction,projectAnnualState} from '../annualTransactions';
import {quoteAnnualSpendingPlan} from '../annualSpending';
import {createSeasonContract} from '../seasonContract';
const command=p=>({id:JSON.stringify(['quote',p.id]),type:'offer-fa',proposal:p});
const rows=s=>quoteAnnualSpendingPlan(projectAnnualState(s).spending).filter(r=>r.teamId===1);
function budgets(s,amounts){
 for(const a of s.spending.authorizations)if(a.teamId===1)a.approvedManYen=amounts[a.season]??10000;
 return s;
}
// Contract state/holds are the real shared engine, not a mocked CPU wallet.
function sequential(s,plan){
 let shadow=s;
 for(const p of plan.proposals){expect(quoteAnnualTransaction(shadow,command(p)).ok).toBe(true);shadow=success(applyAnnualTransaction(shadow,command(p)));}
 return shadow;
}
const two=()=>budgets(fixture([], [free('ace','先発',95,{age:25}),free('catcher','捕手',75,{age:25})]),{2027:4000,2028:1700});
it('allows an unchanged deficit outside a one-year contract, while keeping original state and JSON evaluation stable',()=>{
 const s=budgets(fixture([player('existing')],[free('ace','先発',95,{age:33})]),{2027:11000,2028:0,2029:8000});
 expect(rows(s).find(r=>r.season===2028).remainingManYen).toBe(-1000);
 const before=JSON.stringify(s),r=report(freeze(s)),c=r.candidates[0];expect(c.status).toBe('available');expect(c.proposal.contract.termYears).toBe(1);
 expect(quoteAnnualTransaction(s,command(c.proposal)).ok).toBe(true);expect(r.plan.playerIds).toEqual(['ace']);
 const held=sequential(s,r.plan);expect(rows(held).find(r=>r.season===2028)).toEqual(rows(s).find(r=>r.season===2028));
 expect(report(json(s))).toEqual(r);expect(JSON.stringify(s)).toBe(before);
});
it('rejects a new deficit and preserves the 15 percent contingency in affected years',()=>{
 const impossible=report(budgets(fixture([], [free('ace','先発',95,{age:33})]),{2027:900}));expect(impossible.candidates[0].status).toBe('constrained');expect(impossible.plan.playerIds).toEqual([]);
 const reserve=report(budgets(fixture([], [free('ace','先発',95,{age:33})]),{2027:1100}));expect(reserve.candidates[0].status).toBe('available');expect(reserve.plan.playerIds).toEqual([]);expect(reserve.plan.skipped[0].reason).toBe('reinforcement-contingency');
});
it('retries a two-year candidate as one year after an earlier addition uses future headroom',()=>{
 const s=two(),r=report(s);expect(r.candidates.every(c=>c.proposal.contract.termYears===2&&c.status==='available')).toBe(true);
 expect(r.plan.proposals.map(p=>[p.contract.playerId,p.contract.termYears])).toEqual([['ace',2],['catcher',1]]);
 const held=sequential(s,r.plan);expect(rows(held).find(r=>r.season===2028).remainingManYen).toBe(700);
 expect(r.plan.selections[1].score).toBeGreaterThan(r.candidates.find(c=>c.playerId==='catcher').score);
});
it('also retries a one-year alternative when only the contingency rejects the combined multi-year contract',()=>{
 const s=two();s.spending.authorizations.find(a=>a.teamId===1&&a.season===2028).approvedManYen=2200;
 const r=report(s);expect(r.plan.proposals.map(p=>p.contract.termYears)).toEqual([2,1]);sequential(s,r.plan);
});
it('passes when the affected year has exactly fifteen percent left, and skips when even one year is unaffordable',()=>{
 const exact=report(budgets(fixture([], [free('ace','先発',95,{age:33,salary:850})]),{2027:1000}));expect(exact.plan.playerIds).toEqual(['ace']);
 const s=two();s.spending.authorizations.find(a=>a.teamId===1&&a.season===2027).approvedManYen=1700;
 const r=report(s);expect(r.plan.playerIds).toEqual(['ace']);expect(r.plan.skipped.find(c=>c.playerId==='catcher')).toBeDefined();
});
it('includes FA cash compensation and the shared minimum-roster reserve in the one-year fallback',()=>{
 const s=two();s.faPool[1]=free('catcher','捕手',85,{age:25,daysOnActiveRoster:1200,entryType:'高卒',marketEntry:{id:'compensated',kind:'domestic-fa',originTeamId:0,enteredDate:'2026-12-01',compensationRank:'A',compensationBasis:{previousAnnualSalaryManYen:1000,exercise:'first'}}});
 const r=report(s);expect(r.plan.proposals.map(p=>p.contract.termYears)).toEqual([2,1]);
 const held=sequential(s,r.plan);expect(rows(held).find(r=>r.season===2027).reservedManYen).toBe(2800);
 s.spending.authorizations.find(a=>a.teamId===1&&a.season===2027).approvedManYen=3000;
 expect(report(s).plan.playerIds).toEqual(['ace']);
 const floor=budgets(fixture([], [free('cheap','先発',95,{age:33,salary:420})]),{2027:2000});floor.rosterRequirements.filter(r=>r.teamId===1&&r.season===2027).forEach(r=>r.requiredControlledCount=4);
 const before=rows(floor).find(r=>r.season===2027);expect(before.minimumRosterReserveManYen).toBe(1680);
 const f=report(floor);expect(f.plan.playerIds).toEqual(['cheap']);const after=rows(sequential(floor,f.plan)).find(r=>r.season===2027);
 expect(after.minimumRosterReserveManYen).toBe(1260);expect(after.remainingManYen).toBe(before.remainingManYen);
});
it('does not bypass a full controlled roster by shortening the contract',()=>{
 const roster=[...Array.from({length:64},(_,i)=>player(i,'先発',70)),...Array.from({length:6},(_,i)=>player(`c-${i}`,'捕手',70))];
 const r=report(fixture(roster,[free('ace','先発',95,{age:25})]));expect(r.candidates[0].status).toBe('constrained');expect(r.plan.playerIds).toEqual([]);
});
it('keeps pending FA and rookie reservations charged throughout sequential planning',()=>{
 let s=two();const existing=report(s).candidates.find(c=>c.playerId==='catcher').proposal;
 s=success(applyAnnualTransaction(s,{id:'pending',type:'offer-fa',proposal:existing}));
 const rookie=player('rookie','捕手');s.draftContext={draftPool:[rookie],drafted:{rookie:1},confirmedPicks:{}};
 const proposal={id:'rookie-bid',type:'sign',teamId:1,effectiveDate:'2027-02-01',contract:createSeasonContract({contractId:'rookie-contract',playerId:'rookie',signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:600,registrationType:'controlled',guaranteed:true})};
 s=success(applyAnnualTransaction(s,{id:'rookie',type:'reserve-rookie',proposal}));
 const before=JSON.stringify(s),r=report(freeze(s));expect(r.plan.proposals[0].contract.termYears).toBe(1);
 const shadow=sequential(s,r.plan);expect(shadow.spending.reservations.slice(0,2)).toEqual(s.spending.reservations);expect(JSON.stringify(s)).toBe(before);expect(report(json(s))).toEqual(r);
});
