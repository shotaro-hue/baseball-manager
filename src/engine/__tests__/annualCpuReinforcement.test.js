import { describe, it, expect } from 'vitest';
import { evaluateCpuReinforcements } from '../annualCpuReinforcement';
import { createSeasonContract } from '../seasonContract';
import { applyAnnualTransaction as apply } from '../annualTransactions';

import { json, freeze, player, free, success, report, fixture } from './fixtures/cpuReinforcement';
const squad=(except)=>['先発','中継ぎ','抑え','捕手','遊撃手','二塁手','三塁手','一塁手','左翼手','中堅手','右翼手']
 .flatMap((role,ri)=>Array.from({length:role===except?0:role==='先発'?12:role==='中継ぎ'?6:role==='捕手'?6:2},(_,i)=>player(`${ri}-${i}`,role,70)));

describe('annual CPU next roster and reinforcement',()=>{
 it('uses future employment, separates unsigned/negotiating and development, excludes human, never mutates',()=>{
  const s=fixture([player('ongoing'),player('expiry'),player('dev','捕手',60,{育成:true})]);
  s.spending.ledger.records.find(r=>r.contract.playerId==='expiry').contract={...s.spending.ledger.records.find(r=>r.contract.playerId==='expiry').contract,termYears:1,endSeason:2026};
  const before=JSON.stringify(s),r=report(freeze(s));
  expect(r.roster.playerIds).toEqual(['dev','ongoing']);expect(r.roster.controlledCount).toBe(1);expect(r.roster.developmentCount).toBe(1);
  expect(r.roster.uncertainPlayerIds).toContain('expiry');expect(evaluateCpuReinforcements(s,{humanTeamId:0}).teams.map(t=>t.teamId)).toEqual([1]);expect(JSON.stringify(s)).toBe(before);
 });
 it('includes signed rookie and FA only once, leaves unsigned rookie uncertain',()=>{
  let s=fixture();const rookie=player('rookie','捕手');s.draftContext={draftPool:[rookie],drafted:{rookie:1},confirmedPicks:{}};
  const proposal={id:'rookie-bid',type:'sign',teamId:1,effectiveDate:'2027-02-01',contract:createSeasonContract({contractId:'new-rookie',playerId:'rookie',signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:600,registrationType:'controlled',guaranteed:true})};
  expect(report(s).roster.playerIds).not.toContain('rookie');
  s=success(apply(s,{id:'reserve',type:'reserve-rookie',proposal}));
  const c=report(s).candidates.find(c=>c.playerId==='starter');
  s=success(apply(s,{id:'offer',type:'offer-fa',proposal:c.proposal}));s=success(apply(s,{id:'accept-fa',type:'accept-fa',proposalId:c.proposal.id}));
  expect(report(s).roster.playerIds.filter(id=>id==='rookie')).toHaveLength(1);expect(report(s).roster.playerIds).toContain('starter');
 });
 it('changes ranking for starter and outfield shortage; permits large upgrades when full',()=>{
  const pool=[free('sp','先発',78),free('of','左翼手',85)];
  expect(report(fixture(squad('先発'),pool)).candidates[0].playerId).toBe('sp');
  expect(report(fixture(squad('左翼手'),pool)).candidates[0].playerId).toBe('of');
  expect(report(fixture(squad(),[free('star','先発',95)])).candidates[0].status).toBe('available');
 });
 it('stops catcher shortage at six, distinguishes depth and ability, does not force filling to 67',()=>{
  const s=fixture(squad(),[free('ordinary','捕手',65)]),r=report(s);
  expect(r.needs.find(n=>n.role==='捕手').countShortage).toBe(0);expect(r.candidates[0].status).toBe('skip');expect(r.plan.playerIds).toEqual([]);
  expect(report(fixture([],[])).plan.playerIds).toEqual([]);
 });
 it('rejects current and future budget excess, uses single-year fallback, and respects 70 slots',()=>{
  const s=fixture();s.spending.authorizations.filter(a=>a.teamId===1).forEach(a=>a.approvedManYen=1000);
  expect(report(s).candidates.every(c=>c.status==='constrained')).toBe(true);
  const future=fixture([], [free('young','先発',85,{age:25})]);future.spending.authorizations.find(a=>a.teamId===1&&a.season===2028).approvedManYen=0;
  const c=report(future).candidates[0];expect(c.proposal.contract.termYears).toBe(1);expect(c.attempts[0].ok).toBe(false);
  const full=report(fixture(Array.from({length:70},(_,i)=>player(i))));expect(full.candidates.some(c=>c.status==='available')).toBe(false);expect(full.candidates.find(c=>c.playerId==='outfield').status).toBe('constrained');
 });
 it('compares A/B cash, repeat FA, no compensation and personnel risk without changing saved ranks',()=>{
  const fa=(id,rank,exercise='first')=>free(id,'先発',85,{daysOnActiveRoster:1200,entryType:'高卒',marketEntry:{id:`listing-${id}`,kind:'domestic-fa',enteredDate:'2026-12-01',originTeamId:0,compensationRank:rank,
   ...(rank==='C'?{}:{compensationBasis:{previousAnnualSalaryManYen:10000,exercise}})}});
  const s=fixture([], [fa('a','A'),fa('b','B'),fa('repeat','A','repeat'),fa('c','C')]),before=JSON.stringify(s),r=report(s);
  expect(r.candidates[0].playerId).toBe('c');
  for(const [id,amount]of [['a',8000],['b',6000],['repeat',4000],['c',0]])expect(r.candidates.find(c=>c.playerId===id).compensation.cashManYen).toBe(amount);
  expect(r.candidates.find(c=>c.playerId==='a').compensation.personnelRisk).toBe(true);expect(JSON.stringify(s)).toBe(before);
 });
 it('separates individually affordable candidates from a combined plan and keeps existing holds',()=>{
  let s=fixture([], [free('a'),free('b')]);s.spending.authorizations.filter(a=>a.teamId===1).forEach(a=>a.approvedManYen=1700);
  const r=report(s);expect(r.candidates.every(c=>c.status==='available')).toBe(true);expect(r.plan.playerIds).toHaveLength(1);
  s=success(apply(s,{id:'existing',type:'offer-fa',proposal:r.candidates[0].proposal}));
  expect(report(s).candidates.find(c=>c.playerId==='b').status).toBe('constrained');
 });
 it('is deterministic after JSON restore and pool/roster reversal; rejects duplicate ownership',()=>{
  const s=fixture(squad(),[free('b','先発',95),free('a','先発',95)]),r=report(freeze(s));
  expect(report(json(s))).toEqual(r);
  const reversed=json(s);reversed.faPool.reverse();reversed.teams[1].players.reverse();reversed.teams[1].farm.reverse();expect(report(reversed)).toEqual(r);
  const invalid=json(s);invalid.teams[1].farm.push(invalid.teams[1].players[0]);expect(evaluateCpuReinforcements(invalid,{humanTeamId:0}).ok).toBe(false);
 });
 it('uses only one best secondary role, and does not count development as operating depth',()=>{
  const s=fixture(squad('遊撃手'),[free('utility','左翼手',85,{positions:{遊撃手:90,二塁手:80}})]),r=report(s);
  expect(r.candidates[0].role).toBe('遊撃手');expect(r.roster.controlledCount).toBe(s.teams[1].players.length+s.teams[1].farm.length);
  const dev=report(fixture([player('dev','先発',90,{isIkusei:true})]));expect(dev.needs.find(n=>n.role==='先発').countShortage).toBe(12);
 });
 it('generates short senior/development contracts and values young future improvement',()=>{
  const s=fixture(squad(),[free('old','先発',95,{age:38}),free('young','先発',70,{age:22,potential:99}),free('dev','先発',80,{isIkusei:true})]);
  const r=report(s);expect(r.candidates.find(c=>c.playerId==='old').proposal.contract.termYears).toBe(1);
  expect(r.candidates.find(c=>c.playerId==='young').reasons).toContain('future-upgrade');expect(r.candidates.find(c=>c.playerId==='dev').proposal.contract.termYears).toBe(1);
 });
});
it('protects existing development prospects in future comparisons and stops a plan once catcher depth is covered',()=>{
 const s=fixture([player('prospect','先発',60,{age:21,potential:99,isIkusei:true})],[free('duplicate','先発',60,{age:22,potential:90,isIkusei:true})]);
 expect(report(s).candidates[0].status).toBe('skip');
 const five=Array.from({length:5},(_,i)=>player(i,'捕手',70));
 const r=report(fixture(five,[free('a','捕手',70),free('b','捕手',70)]));expect(r.candidates.every(c=>c.status==='available')).toBe(true);expect(r.plan.playerIds).toHaveLength(1);
});
it('reserves rookie slots and pending FA slots and liabilities at the common quote boundary',()=>{
 let s=fixture(Array.from({length:69},(_,i)=>player(i,'先発',70)),[free('star','先発',95)]);
 const rookie=player('rookie','捕手');s.draftContext={draftPool:[rookie],drafted:{rookie:1},confirmedPicks:{}};
 expect(report(s).candidates[0].status).toBe('constrained');
});
it('includes accepted renewals, keeps unanswered negotiations uncertain, and isolates returned proposals',()=>{
 let s=fixture([player('renew')],[free('star','先発',95)]);
 const old=s.spending.ledger.records.find(r=>r.contract.playerId==='renew');old.contract={...old.contract,termYears:1,endSeason:2026};
 const proposal={id:'renew-bid',type:'sign',teamId:1,effectiveDate:'2027-02-01',contract:createSeasonContract({contractId:'new-renew',playerId:'renew',signedSeason:2026,agreementPhase:'offseason',purpose:'renewal',termYears:2,annualSalaryManYen:1000,registrationType:'controlled',guaranteed:true})};
 s=success(apply(s,{id:'offer-renew',type:'offer-renewal',contractId:'old-renew',proposal}));expect(report(s).roster.uncertainPlayerIds).toContain('renew');expect(report(s).roster.playerIds).not.toContain('renew');
 s=success(apply(s,{id:'accept-renew',type:'accept-renewal',contractId:'old-renew',proposalId:proposal.id}));expect(report(s).roster.playerIds).toEqual(['renew']);
 const r=report(s),before=JSON.stringify(s);r.candidates[0].proposal.marketEntry.id='changed';r.plan.proposals[0].contract.annualSalaryManYen=99999;expect(JSON.stringify(s)).toBe(before);
 const changed=json(s);changed.spending.authorizations.filter(a=>a.teamId===1).forEach(a=>a.approvedManYen=0);expect(report(changed).candidates[0].status).toBe('constrained');
});
it('keeps a pending FA offer uncertain and avoids proposing it a second time',()=>{
 let s=fixture([], [free('a')]);const proposal=report(s).candidates[0].proposal;
 s=success(apply(s,{id:'already-pending',type:'offer-fa',proposal}));const r=report(s);
 expect(r.roster.playerIds).not.toContain('a');expect(r.roster.uncertainPlayerIds).toContain('a');expect(r.candidates[0].status).toBe('skip');expect(r.plan.playerIds).toEqual([]);
});
it('treats the real-data left-field primary convention as shared outfield depth rather than fictitious center/right vacancies',()=>{
 const s=fixture(Array.from({length:8},(_,i)=>player(i,'左翼手',80,{positions:{左翼手:100,中堅手:80,右翼手:80}})),[free('ordinary','右翼手',65),free('starter','先発',78)]),r=report(s);
 expect(r.needs.find(n=>n.role==='外野手')).toMatchObject({count:8,countShortage:0});expect(r.candidates[0].playerId).toBe('starter');expect(r.candidates.find(c=>c.playerId==='ordinary').status).toBe('skip');
});
it('ranks actionable candidates ahead of skipped high absolute scores',()=>{
 const r=report(fixture([], [free('skip','先発',90,{isIkusei:true,age:27}),free('usable','先発',75)]));
 expect(r.candidates[0].playerId).toBe('usable');expect(r.candidates.at(-1).status).toBe('skip');
});
it('keeps the last controlled slot available for an already pending offer without calling it confirmed strength',()=>{
 let s=fixture(Array.from({length:69},(_,i)=>player(i,'先発',70)),[free('a','先発',95),free('b','先発',95)]);
 const p=report(s).candidates.find(c=>c.playerId==='a').proposal;s=success(apply(s,{id:'pending-last-slot',type:'offer-fa',proposal:p}));
 const r=report(s);expect(r.roster.controlledCount).toBe(69);expect(r.candidates.find(c=>c.playerId==='b').status).toBe('constrained');expect(r.plan.playerIds).toEqual([]);
});
it('covers a secondary role once in the plan and preserves the final catcher vacancy',()=>{
 const r=report(fixture(squad('遊撃手'),['a','b','c'].map(id=>free(`utility-${id}`,'左翼手',70,{positions:{遊撃手:100}}))));
 expect(r.plan.proposals.filter(p=>p.contract.playerId.startsWith('utility'))).toHaveLength(2);
 const roster=Array.from({length:5},(_,i)=>player(`c-${i}`,'捕手',70));
 const full=[...Array.from({length:64},(_,i)=>player(i,'先発',70)),...roster];
 const f=report(fixture(full,[free('pitching-star','先発',95),free('catcher','捕手',70)]));
 expect(f.candidates.find(c=>c.playerId==='pitching-star').status).toBe('constrained');expect(f.plan.playerIds).toEqual(['catcher']);
});
it('recalculates the full compensation penalty after another acquisition covers the current upgrade',()=>{
 const s=fixture([player('old','遊撃手',70),player('young-peer','遊撃手',70,{age:22,potential:70})],[free('star','遊撃手',95,{age:29,salary:600}),
  free('compensated','遊撃手',85,{age:22,potential:80,daysOnActiveRoster:1200,entryType:'高卒',marketEntry:{id:'fa',kind:'domestic-fa',enteredDate:'2026-12-01',originTeamId:0,compensationRank:'A',compensationBasis:{previousAnnualSalaryManYen:600,exercise:'first'}}})]);
 const r=report(s);expect(r.candidates.every(c=>c.status==='available')).toBe(true);expect(r.plan.playerIds).toEqual(['star']);
});
it('shares the fourth foreign active place between planned additions, while preserving farm-only possibilities',()=>{
 const s=fixture([player('lf','左翼手',95,{isForeign:true}),player('first','一塁手',95,{isForeign:true}),player('sp','先発',95,{isForeign:true})],
  [free('ss','遊撃手',80,{age:29,isForeign:true}),free('second','二塁手',80,{age:29,isForeign:true})]);
 const r=report(s);expect(r.candidates.every(c=>c.status==='available')).toBe(true);expect(r.plan.playerIds).toHaveLength(1);
});
