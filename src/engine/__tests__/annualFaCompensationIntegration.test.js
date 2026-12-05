import { expect, it } from 'vitest';
import { compensationWorld, offerAndAnswer } from './fixtures/faCompensationWorld';
import { compensationRequest, reduceCompensationRequest, faCompensationProgress, faPersonnelCandidates, suggestFaProtection } from '../annualFaCompensation';
import { toAnnualState, reduceEconomyCommand } from '../contractEconomy';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';
const run = (w,a) => {const r=reduceCompensationRequest(w,compensationRequest(w,a)); expect(r.ok,r.error).toBe(true); return r.world;};
const json = x=>JSON.parse(JSON.stringify(x));
it('runs official offer/replies → human protection → CPU settlement → pending spring, cold-audited',()=>{
 const w=offerAndAnswer(compensationWorld()), before=JSON.stringify(w), state=toAnnualState(w), c=faCompensationProgress(state).pending[0];
 expect(c.status).toBe('awaiting-protection');
 const suggestion=suggestFaProtection(state,c.proposalId);expect(suggestion).toHaveLength(28);expect(JSON.stringify(w)).toBe(before);
 const waiting=run(w,{type:'process-cpu'});expect(waiting).toBe(w); // never CPU-submit human protection
 const next=run(w,{type:'protection',proposalId:c.proposalId,protectedPlayerIds:suggestion});
 expect(faCompensationProgress(toAnnualState(next)).complete).toBe(true); expect(next.teams[1].farm.length).toBe(w.teams[1].farm.length);
 expect(next.contractEconomy.engine.faProtectionLists[0].protectedPlayerIds).toHaveLength(28);
 expect(validateEconomySave(json(next))).toBe('annual');expect(economyOverwriteIssue(w,next)).toBe(null);
 expect(run(json(next),{type:'process-cpu'})).toEqual(json(next));
});
it.each(['A','B','C'])('allows the human old club to explicitly choose cash (%s)',rank=>{
 let w=offerAndAnswer(compensationWorld({humanTeamId:1,rank}));
 const c=faCompensationProgress(toAnnualState(w)).cases[0];
 if(rank==='C'){expect(c.status).toBe('exempt');return;}
 w=run(w,{type:'process-cpu'});expect(faCompensationProgress(toAnnualState(w)).pending[0].protection.submitted).toBe(true);
 const result=run(w,{type:'cash',proposalId:c.proposalId});expect(result.contractEconomy.engine.spending.faCompensations[0].resolution).toBe('cash-only');
 expect(validateEconomySave(json(result))).toBe('annual');
});
it('uses official individual and group admission for human personnel and preserves history/contracts',()=>{
 let w=run(offerAndAnswer(compensationWorld({humanTeamId:1})),{type:'process-cpu'});
 const c=faCompensationProgress(toAnnualState(w)).pending[0], candidates=faPersonnelCandidates(toAnnualState(w),c.proposalId), chosen=candidates.find(c=>c.ok);
 expect(chosen).toBeTruthy();const oldLedger=json(w.contractEconomy.engine.spending.ledger);
 w=run(w,{type:'personnel',teamId:0,selections:[{proposalId:c.proposalId,teamId:1,playerId:chosen.player.id}]});
 expect(w.contractEconomy.engine.faPersonnelMoves[0].player.id).toBe(chosen.player.id);
 expect(w.teams.flatMap(t=>[...t.players,...t.farm]).some(p=>p.id===chosen.player.id)).toBe(false);
 expect(w.contractEconomy.engine.spending.ledger.records.map(r=>r.contract)).toEqual(oldLedger.records.map(r=>r.contract));
 expect(validateEconomySave(json(w))).toBe('annual');
});
it('rejects early, foreign identity, stale revision, bad protected IDs and join before settlement unchanged',()=>{
 const early=compensationWorld();expect(reduceCompensationRequest(early,compensationRequest(early)).ok).toBe(false);
 const w=offerAndAnswer(early), c=faCompensationProgress(toAnnualState(w)).pending[0], snapshot=JSON.stringify(w);
 for(const patch of [{saveId:'other'},{epoch:'other'},{baseRevision:w.contractEconomy.revision-1}]){
  const r=reduceCompensationRequest(w,{...compensationRequest(w),...patch});expect(r.ok).toBe(false);expect(r.world).toBe(w);
 }
 const r=reduceCompensationRequest(w,compensationRequest(w,{type:'protection',proposalId:c.proposalId,protectedPlayerIds:['missing']}));expect(r.ok).toBe(false);expect(JSON.stringify(w)).toBe(snapshot);
 expect(reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,transaction:{id:'early-join',type:'join-fa',proposalId:c.proposalId}}).ok).toBe(false);
});
it.each(['first','repeat'])('CPU can explicitly prefer cash to a poor personnel upgrade (%s FA)',exercise=>{
 const w=offerAndAnswer(compensationWorld({humanTeamId:2,exercise}));
 const next=run(w,{type:'process-cpu'});
 expect(faCompensationProgress(toAnnualState(next)).complete).toBe(true);
 expect(next.contractEconomy.engine.spending.faCompensations[0].resolution).toBe('cash-only');
});
it('CPU values a genuine young upgrade and leaves it awaiting spring',()=>{
 let w=compensationWorld();
 Object.assign(w.teams[0].farm[0],{age:20,potential:100,batting:{contact:99,power:99,eye:99,speed:99,defense:99,catching:99,arm:99}});
 w=offerAndAnswer(w);
 const c=faCompensationProgress(toAnnualState(w)).pending[0];
 w=run(w,{type:'protection',proposalId:c.proposalId,protectedPlayerIds:[]});
 expect(w.contractEconomy.engine.spending.faCompensations[0].resolution).toBe('player-and-cash');
 expect(w.contractEconomy.engine.faPersonnelMoves).toHaveLength(1);
});
it('binds standings at native closing, preserves old row order and refuses rewriting evidence',async()=>{
 const {closedPostseasonWorld}=await import('./fixtures/openOffseason');
 const {openOffseasonRequest,reduceOpenOffseasonRequest}=await import('../annualOpenOffseason');
 const w=closedPostseasonWorld(), original={season:w.year,teams:w.teams.map(t=>({teamId:t.id,league:t.league,wins:t.wins,losses:t.losses})).reverse()};
 w.contractEconomy.engine.faCompensationStandings=[original];
 const r=reduceOpenOffseasonRequest(w,openOffseasonRequest(w));expect(r.ok,r.error).toBe(true);
 expect(r.world.contractEconomy.engine.faCompensationStandings[0]).toEqual(original);
 const bad=json(r.world);bad.contractEconomy.engine.faCompensationStandings[0].teams[0].wins++;
 expect(()=>toAnnualState(bad)).toThrow();
 const overwritten=json(r.world);overwritten.contractEconomy.revision++;overwritten.contractEconomy.engine.faCompensationStandings[0].teams.reverse();
 expect(economyOverwriteIssue(r.world,overwritten)).toBe('economy_history_conflict');
});
it('CPU multiple admissions include prior nominations at the 70-player boundary',async()=>{
 const {competingCompensationWorld}=await import('./fixtures/faCompensationWorld');
 const w=competingCompensationWorld({recipientCount:69,sameRecipient:true});
 const r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);expect(r.blockers).toEqual([]);
 expect(r.world.contractEconomy.engine.spending.faCompensations.map(c=>c.resolution).sort()).toEqual(['cash-only','player-and-cash']);
 expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
});
it.each(['missing','tie'])('formal %s priority remains rejected, while CPU reconsideration safely completes',async standings=>{
 const {competingCompensationWorld}=await import('./fixtures/faCompensationWorld');
 let w=competingCompensationWorld({standings});
 // Preserve the old safety condition at the formal boundary: no winner
 // may be manufactured from the very same colliding selections.
 const {reduceEconomyCommand}=await import('../contractEconomy');
 for (const proposalId of ['bid0','bid1']) {
   const r=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,
     transaction:{id:`explicit-protect-${proposalId}`,type:'submit-fa-protection',proposalId,teamId:1,protectedPlayerIds:[]}});
   expect(r.ok,r.error).toBe(true);w=r.world;
 }
 const original=JSON.stringify(w), common=reduceEconomyCommand(w,{saveId:w.saveId,epoch:w.contractEconomy.epoch,baseRevision:w.contractEconomy.revision,
   transaction:{id:'unresolvable',type:'settle-fa-personnel',selections:[{proposalId:'bid0',teamId:2,playerId:'1-0'},{proposalId:'bid1',teamId:3,playerId:'1-0'}]}});
 expect(common.ok).toBe(false);expect(common.world).toBe(w);expect(JSON.stringify(w)).toBe(original);
 const r=reduceCompensationRequest(w,compensationRequest(w));expect(r.ok,r.error).toBe(true);expect(r.blockers).toEqual([]);
 expect(faCompensationProgress(toAnnualState(r.world)).complete).toBe(true);
 const reloaded=json(r.world), again=reduceCompensationRequest(reloaded,compensationRequest(reloaded));expect(again).toMatchObject({ok:true,replayed:true});expect(again.world).toBe(reloaded);
});
it('human conflict loser cold-restores and nominates a remaining player without rerunning the winner',async()=>{
 const {competingCompensationWorld}=await import('./fixtures/faCompensationWorld');
 let w=run(competingCompensationWorld({humanTeamId:2,standings:'valid'}),{type:'process-cpu'});
 const candidate=faPersonnelCandidates(toAnnualState(w),'bid0').find(c=>c.ok);
 w=run(w,{type:'personnel',teamId:1,selections:[{proposalId:'bid0',teamId:2,playerId:candidate.player.id}]});
 expect(faCompensationProgress(toAnnualState(w)).pending.map(c=>c.status)).toEqual(['renomination']);
 w=json(w);const next=faPersonnelCandidates(toAnnualState(w),'bid0').find(c=>c.ok);
 expect(next.player.id).not.toBe(candidate.player.id);
 w=run(w,{type:'personnel',teamId:1,selections:[{proposalId:'bid0',teamId:2,playerId:next.player.id}]});
 expect(w.contractEconomy.engine.faPersonnelMoves).toHaveLength(2);expect(validateEconomySave(json(w))).toBe('annual');
});

it('distinguishes missing legacy abilities from recorded zero in protection displays',async()=>{
 const {recordedOwnedDraftCurrent,ownedDraftCurrent}=await import('../draftReports');
 const {economyFixture}=await import('./fixtures/economyWorld');
 const w=economyFixture(),p=w.teams[0].players[0];expect(()=>toAnnualState(w)).not.toThrow();
 expect(ownedDraftCurrent(p)).toBe(50);expect(recordedOwnedDraftCurrent(p)).toBe(null);
 const keys=['contact','power','eye','speed','defense','arm'];
 const zero={...p,batting:Object.fromEntries(keys.map(k=>[k,0]))};expect(recordedOwnedDraftCurrent(zero)).toBe(0);
 delete zero.batting.arm;expect(recordedOwnedDraftCurrent(zero)).toBe(null);
});
