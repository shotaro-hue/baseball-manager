import {it,expect} from 'vitest';
import {createAnnualAcquisitionPreview,quoteAnnualTransaction,applyAnnualTransaction} from '../annualTransactions';
import {fixture,free,json,freeze,report} from './fixtures/cpuReinforcement';
const command=p=>({id:JSON.stringify(['quote',p.id]),type:'offer-fa',proposal:p});
it('shares common acquisition admission for independent and combined quotes and keeps captured sources private',()=>{
 const source=fixture([], [free('a'),free('b')]),candidates=report(source).candidates;
 source.spending.authorizations.filter(a=>a.teamId===1).forEach(a=>a.approvedManYen=1700);
 const before=JSON.stringify(source),preview=createAnnualAcquisitionPreview(freeze(source));
 for(const c of candidates)expect(preview.quote(c.proposal)).toEqual(quoteAnnualTransaction(source,command(c.proposal)));
 const [a,b]=candidates.map(c=>c.proposal),applied=applyAnnualTransaction(source,command(a));expect(applied.ok).toBe(true);
 expect(preview.quote(b,[a])).toEqual(quoteAnnualTransaction(applied.state,command(b)));expect(preview.quote(b,[a]).ok).toBe(false);expect(JSON.stringify(source)).toBe(before);
 const mutable=json(source),captured=createAnnualAcquisitionPreview(mutable);mutable.spending.authorizations.forEach(a=>a.approvedManYen=0);
 const q=captured.quote(a);expect(q.ok).toBe(true);q.rows[0].remainingManYen=12345;expect(captured.quote(a)).not.toEqual(q);
});
it('rejects invalid state before capturing and matches missing-year, registration and market refusals',()=>{
 const source=fixture([], [free('young','先発',85,{age:25})]),p=report(source).candidates[0].proposal;
 expect(p.contract.termYears).toBe(2);
 for(const mutate of [s=>s.spending.authorizations.splice(s.spending.authorizations.findIndex(a=>a.teamId===1&&a.season===2028),1),
  s=>s.faPool[0].marketEntry.id='changed',s=>s.teams[1].farm.push(s.teams[1].players[0])]){
  const s=json(source);mutate(s);const expected=quoteAnnualTransaction(s,command(p));expect(expected.ok).toBe(false);
  try{expect(createAnnualAcquisitionPreview(s).quote(p)).toEqual(expected);}catch(e){expect(e.message).toBe(expected.error);}
 }
});
