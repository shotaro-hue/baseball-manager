import { expect, it } from 'vitest';
import { competingCompensationWorld, compensationWorld, offerAndAnswer, preparedHumanCompensationWorld } from './fixtures/faCompensationWorld';
import { toAnnualState, fromAnnualState, reduceEconomyCommand } from '../contractEconomy';
import { compensationRequest, reduceCompensationRequest, faCompensationCases, faCompensationProgress, faCompensationDisplay } from '../annualFaCompensation';
import { applyAnnualTransaction, createFaPersonnelPreview } from '../annualTransactions';
const cold=x=>JSON.parse(JSON.stringify(x));
it.each(['tie','missing'])('recovers CPU nominations with %s priority without arbitrary winners or repeating a dead end', standings=>{
 const w=competingCompensationWorld({standings}), before=JSON.stringify(w);
 const first=reduceCompensationRequest(w,compensationRequest(w));expect(first.ok,first.error).toBe(true);
 expect(faCompensationProgress(toAnnualState(first.world)).complete).toBe(true);expect(first.blockers).toEqual([]);
 expect(JSON.stringify(w)).toBe(before);
 const next=cold(first.world), again=reduceCompensationRequest(next,compensationRequest(next));
 expect(again).toMatchObject({ok:true,replayed:true});expect(again.world).toBe(next);
 expect(next.contractEconomy.engine.faCompensationStandings).toEqual(w.contractEconomy.engine.faCompensationStandings);
});
it('quotes the selected human group together and rejects duplicates before confirmation',()=>{
 const w=competingCompensationWorld({humanTeamId:2,recipientCount:69,sameRecipient:true,standings:'valid'});
 const prepared=reduceCompensationRequest(w,compensationRequest(w));expect(prepared.ok,prepared.error).toBe(true);
 const state=toAnnualState(prepared.world), preview=createFaPersonnelPreview(state), ids=state.faProtectionLists[0].eligiblePlayerIds.filter(id=>!state.faProtectionLists[0].protectedPlayerIds.includes(id));
 const one={proposalId:'bid0',teamId:2,playerId:ids[0]}, two={proposalId:'bid1',teamId:2,playerId:ids[1]};
 expect(preview.quote(one).ok).toBe(true);expect(preview.quote(two).ok).toBe(true);
 expect(preview.quoteSelections([one,two]).ok).toBe(false);
 expect(preview.quoteSelections([one,{...two,playerId:one.playerId}]).ok).toBe(false);
 expect(preview.quoteSelections([two]).ok).toBe(true);
});
it('excludes released acquisitions from FA display while keeping all obligation checks independent',()=>{
 let w=compensationWorld({rank:'C'});w.faPool[0].marketEntry={id:'released',kind:'released',enteredDate:'2026-12-01'};
 w=offerAndAnswer(w);const s=toAnnualState(w);
 expect(faCompensationCases(s)).toEqual([]);expect(faCompensationProgress(s).complete).toBe(true);
 expect(faCompensationDisplay(s)).toMatchObject({currentCases:[],historicalCases:[]});
});
it('separates past settled FA from current FA, and never filters out an overdue obligation',()=>{
 const s=toAnnualState(offerAndAnswer(compensationWorld({rank:'C'})));
 const past=cold(s.spending.resolvedReservations[0]);past.proposal.id='past-fa';past.proposal.contract.signedSeason=2025;past.proposal.contract.startSeason=2026;
 s.spending.resolvedReservations.push(past);
 expect(faCompensationDisplay(s).currentCases.map(c=>c.proposalId)).toHaveLength(1);
 expect(faCompensationDisplay(s).historicalCases.map(c=>c.proposalId)).toEqual(['past-fa']);
 // Deliberately anomalous raw query input, not a legal save candidate. Missing
 // protection/old year must still close the global progress gate.
 s.spending.faCompensations=[{proposalId:'past-fa',resolution:'pending'}];
 expect(faCompensationProgress(s).complete).toBe(false);
 expect(faCompensationDisplay(s).currentCases.some(c=>c.proposalId==='past-fa')).toBe(true);
});

it.each(['capacity','budget','normal','profit'])('human group admission and formal settlement agree (%s)',kind=>{
 const w=preparedHumanCompensationWorld(kind),s=toAnnualState(w),preview=createFaPersonnelPreview(s);
 const selections=[{proposalId:'bid0',teamId:2,playerId:'1-28'},{proposalId:'bid1',teamId:2,playerId:'1-29'}];
 const q=preview.quoteSelections(selections);
 if(kind==='capacity'||kind==='budget'){
  expect(preview.quote(selections[0]).ok).toBe(true);expect(preview.quote(selections[1]).ok).toBe(true);expect(q.ok).toBe(false);
  expect(preview.quoteSelections([selections[1]]).ok).toBe(true);
 }else{
  if(kind==='profit')expect(preview.quote(selections[1]).ok).toBe(false);
  expect(q.ok,q.error).toBe(true);
 }
 const snapshot=JSON.stringify(w),r=reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:1,selections}));
 expect(r.ok,r.error).toBe(q.ok);expect(JSON.stringify(w)).toBe(snapshot);
 if(r.ok){expect(faCompensationProgress(toAnnualState(cold(r.world))).complete).toBe(true);expect(r.world.contractEconomy.engine.faPersonnelMoves).toHaveLength(2);}
 else expect(r.world).toBe(w);
});
it('rejects duplicate human nomination in both group preview and formal confirmation without changing a claim',()=>{
 const w=preparedHumanCompensationWorld(),s=toAnnualState(w),selections=[{proposalId:'bid0',teamId:2,playerId:'1-28'},{proposalId:'bid1',teamId:2,playerId:'1-28'}];
 expect(createFaPersonnelPreview(s).quoteSelections(selections)).toMatchObject({ok:false,error:expect.stringContaining('重複指名')});
 const r=reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:1,selections}));expect(r.ok).toBe(false);expect(r.world).toBe(w);
});
function protectExplicit(w) {
 const ids=w.teams.find(t=>t.id===1).farm.slice(0,28).map(p=>p.id);
 for(const c of w.contractEconomy.engine.spending.faCompensations){
  const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,
   transaction:{id:`explicit-${c.proposalId}`,type:'submit-fa-protection',proposalId:c.proposalId,teamId:1,protectedPlayerIds:ids}});
  expect(r.ok,r.error).toBe(true);w=r.world;
 }return w;
}
it.each(['missing','tie'])('CPU uses a genuine alternative with %s standings instead of silently assigning a disputed winner',standings=>{
 let w=competingCompensationWorld({standings});
 for(const p of w.teams.find(t=>t.id===3).farm){p.potential=80;for(const k of Object.keys(p.batting))p.batting[k]=80;}
 for(const [i,v] of [[28,99],[29,80],[30,70]]){const p=w.teams.find(t=>t.id===1).farm[i];p.potential=v;for(const k of Object.keys(p.batting))p.batting[k]=v;}
 w=protectExplicit(w);const r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);
 expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
 expect(r.world.contractEconomy.engine.faPersonnelMoves.map(m=>m.player.id)).toEqual(['1-29']);
 expect(r.reconsiderations).toContainEqual({teamId:1,reason:'priority-unavailable',playerIds:['1-28']});
 expect(r.world.contractEconomy.engine.faCompensationStandings).toEqual(w.contractEconomy.engine.faCompensationStandings);
});
it('CPU with no alternative chooses cash symmetrically; multiple clubs finish within the candidate bound',()=>{
 for(const options of [{sourceCount:29},{clubs:5,origins:[2,3,4]}]){
  const w=protectExplicit(competingCompensationWorld(options)),r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);
  expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
  expect(r.reconsiderations.length).toBeLessThanOrEqual(w.teams[1].farm.length-28);
  expect(r.world.contractEconomy.engine.spending.faCompensations.every(c=>c.resolution==='cash-only')).toBe(true);
 }
});
it('preserves a human nomination when the opposing CPU must reconsider an unadjudicable conflict',()=>{
 let w=protectExplicit(competingCompensationWorld({humanTeamId:2,standings:'tie'}));
 const selections=[{proposalId:'bid0',teamId:2,playerId:'1-28'}];
 const r=reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:1,selections}));expect(r.ok,r.error).toBe(true);
 expect(r.world.contractEconomy.engine.faPersonnelMoves.find(m=>m.proposalId==='bid0').player.id).toBe('1-28');
 expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
});
it('leaves corrupt contract evidence untouched rather than treating it as an ordinary priority tie',()=>{
 const w=competingCompensationWorld();w.contractEconomy.engine.spending.ledger.records[0].contract.annualSalaryManYen=-1;
 const snapshot=JSON.stringify(w),r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok).toBe(false);expect(r.world).toBe(w);expect(JSON.stringify(w)).toBe(snapshot);
});
it('reads a legal mixed-year save without removing or rewriting old receipts or unrelated acquisitions',async()=>{
 const {historicalCompensationWorld}=await import('./fixtures/faCompensationWorld');
 const {validateEconomySave}=await import('../economyPersistence');
 const w=historicalCompensationWorld(),before=JSON.stringify(w),s=toAnnualState(cold(w));
 expect(validateEconomySave(cold(w))).toBe('annual');
 expect(faCompensationDisplay(s).currentCases.map(c=>c.proposal.contract.playerId)).toEqual(['current-domestic-fa']);
 expect(faCompensationDisplay(s).historicalCases.map(c=>c.record.resolution)).toEqual(['cash-only']);
 expect(faCompensationProgress(s).complete).toBe(true);
 expect(s.spending.resolvedReservations.filter(r=>r.kind==='offer'&&r.resolution==='accepted')).toHaveLength(3);
 expect(JSON.stringify(w)).toBe(before);
});
it('reconsiders a group rejected when losing a beneficial nomination removes the funding assumed by an earlier quote',()=>{
 let w=competingCompensationWorld({origins:[2,3,2],standings:'valid'});
 for(const [i,salary] of [[28,420],[29,650]])w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId===`1-${i}`).contract.annualSalaryManYen=salary;
 for(const rows of [w.contractEconomy.engine.spending.authorizations,w.contractEconomy.budgetPolicies])rows.find(r=>r.teamId===2&&r.season===2027).approvedManYen=40100;
 w=protectExplicit(fromAnnualState(w,toAnnualState(w)));
 const p=createFaPersonnelPreview(toAnnualState(w)),selections=[{proposalId:'bid0',teamId:2,playerId:'1-28'},{proposalId:'bid1',teamId:3,playerId:'1-28'},{proposalId:'bid2',teamId:2,playerId:'1-29'}];
 expect(p.quoteSelections([selections[0],selections[2]]).ok).toBe(true);expect(p.quoteSelections(selections).ok).toBe(false);
 const r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);
 expect(r.reconsiderations.some(d=>d.reason==='group-admission')).toBe(true);expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
});
it('returns an unaffordable actual human winner set without withdrawing a CPU nomination with valid priority',()=>{
 let w=competingCompensationWorld({humanTeamId:2,origins:[2,3,2],standings:'valid'});
 for(const [i,salary] of [[28,420],[29,650]])w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId===`1-${i}`).contract.annualSalaryManYen=salary;
 for(const rows of [w.contractEconomy.engine.spending.authorizations,w.contractEconomy.budgetPolicies])rows.find(r=>r.teamId===2&&r.season===2027).approvedManYen=40100;
 w=protectExplicit(fromAnnualState(w,toAnnualState(w)));
 const selections=[{proposalId:'bid0',teamId:2,playerId:'1-28'},{proposalId:'bid2',teamId:2,playerId:'1-29'}],before=JSON.stringify(w);
 const preview=createFaPersonnelPreview(toAnnualState(w));
 expect(preview.quoteSelections(selections).ok).toBe(true);expect(preview.quoteSelections([selections[1]]).ok).toBe(false);
 const r=reduceCompensationRequest(w,compensationRequest(w,{type:'personnel',teamId:1,selections}));
 expect(r.ok).toBe(false);expect(r.error).toContain('競合裁定後の自球団の指名');
 expect(r.world).toBe(w);expect(JSON.stringify(w)).toBe(before);expect(faCompensationProgress(toAnnualState(r.world)).pending).toHaveLength(3);
 // Removing the unaffordable choice is an explicit human cash decision. The
 // normally prioritised CPU nomination then wins without an automatic gift.
 const cash=reduceCompensationRequest(w,compensationRequest(w,{type:'cash',proposalId:'bid2'}));expect(cash.ok,cash.error).toBe(true);
 const retry=reduceCompensationRequest(cash.world,compensationRequest(cash.world,{type:'personnel',teamId:1,selections:[selections[0]]}));expect(retry.ok,retry.error).toBe(true);
 expect(retry.world.contractEconomy.engine.faPersonnelMoves).toEqual(expect.arrayContaining([expect.objectContaining({proposalId:'bid1',teamId:3,player:expect.objectContaining({id:'1-28'})})]));
 expect(w.contractEconomy.engine.faPersonnelMoves).toHaveLength(0);
});
it('includes an already accepted FA arrival in the human combined 70-player quote',async()=>{
 const {createSeasonContract}=await import('../seasonContract');
 let w=competingCompensationWorld({humanTeamId:2,recipientCount:68,sameRecipient:true});
 const p={...structuredClone(w.teams[2].farm[0]),id:'pending-released',name:'加入待ち',isFA:true,marketEntry:{id:'pending-market',kind:'released',enteredDate:'2026-12-01'}};w.faPool.push(p);
 const proposal={id:'pending-offer',type:'sign',teamId:2,offeredDate:'2026-12-01',effectiveDate:'2027-02-01',marketEntry:p.marketEntry,
  contract:createSeasonContract({contractId:'pending-contract',playerId:p.id,signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:1000,guaranteed:true,registrationType:'controlled'})};
 for(const transaction of [{id:'pending-submit',type:'offer-fa',proposal},{id:'pending-accept',type:'accept-fa',proposalId:proposal.id}]){
  const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction});expect(r.ok,r.error).toBe(true);w=r.world;
 }
 w=protectExplicit(w);const q=createFaPersonnelPreview(toAnnualState(w)),one={proposalId:'bid0',teamId:2,playerId:'1-28'},two={proposalId:'bid1',teamId:2,playerId:'1-29'};
 expect(q.quote(one).ok).toBe(true);expect(q.quoteSelections([one,two]).ok).toBe(false);
});
it('CPU prior nominations can fund an otherwise single-ineligible teammate through legitimate compensation income',()=>{
 let w=competingCompensationWorld({sourceCount:30,sameRecipient:true});
 for(const [i,salary] of [[28,420],[29,650]])w.contractEconomy.engine.spending.ledger.records.find(r=>r.contract.playerId===`1-${i}`).contract.annualSalaryManYen=salary;
 for(const rows of [w.contractEconomy.engine.spending.authorizations,w.contractEconomy.budgetPolicies])rows.find(r=>r.teamId===2&&r.season===2027).approvedManYen=40100;
 w=protectExplicit(fromAnnualState(w,toAnnualState(w)));
 expect(createFaPersonnelPreview(toAnnualState(w)).quote({proposalId:'bid1',teamId:2,playerId:'1-29'}).ok).toBe(false);
 const r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);
 expect(r.world.contractEconomy.engine.faPersonnelMoves).toHaveLength(2);expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
});
it('keeps repeated group quotes isolated from caller edits without mutating canonical state',()=>{
 const s=toAnnualState(preparedHumanCompensationWorld()),before=JSON.stringify(s),preview=createFaPersonnelPreview(s),selection={proposalId:'bid0',teamId:2,playerId:'1-28'};
 const quoted=preview.quoteSelections([selection]);expect(quoted.ok,quoted.error).toBe(true);const expected=quoted.rows[0].remainingManYen;
 quoted.rows[0].remainingManYen=-999999;
 expect(preview.quoteSelections([selection]).rows[0].remainingManYen).toBe(expected);expect(JSON.stringify(s)).toBe(before);
});
