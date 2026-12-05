import { it, expect } from 'vitest';
import { acquisitionFixture, acquisitionClock as at } from './fixtures/acquisitionWorld';
import { acquisitionRequest, reduceAcquisitionRequest, reduceCpuAcquisitionOffer } from '../acquisitionDecisions';
import { validateEconomySave, economyOverwriteIssue } from '../economyPersistence';
const good = r => { expect(r.ok, r.error).toBe(true); validateEconomySave(r.world); return r.world; };
const winter = () => acquisitionFixture({phase:'offseason',date:'2026-12-01'});
const offer = (w, teamId, salary=10000, years=1) => good((teamId===w.myId?reduceAcquisitionRequest:reduceCpuAcquisitionOffer)(w,
 acquisitionRequest(w,{type:'offer',playerId:'free',salary,years,...(teamId!==w.myId?{teamId}:{})})));
const reply = w => good(reduceAcquisitionRequest(w,acquisitionRequest(w,{type:'resolve-due'})));
it('CPU formally reserves, saves a fixed answer, accepts into spring waiting without CPU mail',()=>{
 const w= winter(), h=offer(w,1), d=h.contractEconomy.decisions[0];
 expect(d.kind).toBe('cpu-acquisition'); expect(h.mailbox).toHaveLength(0);
 expect(h.contractEconomy.engine.spending.reservations).toHaveLength(1);
 const r=reply(at(JSON.parse(JSON.stringify(h)),'2026-12-01',4));
 expect(r.contractEconomy.decisions[0].status).toBe('accepted');
 expect(r.contractEconomy.engine.acquisitions).toHaveLength(1);
 expect(economyOverwriteIssue(h,r)).toBeNull();
});
it('human and CPU share competition, preserve lost evidence and free all losing holds',()=>{
 let w= winter(); w=offer(w,0,10000,1); w=offer(w,1,10000,3);
 const r=reply(at(w,'2026-12-01',4));
 expect(r.contractEconomy.decisions.map(d=>d.status)).toEqual(['lost','accepted']);
 expect(r.contractEconomy.engine.spending.reservations).toHaveLength(0);
 expect(r.mailbox[0].body).toContain('他球団');
 expect(economyOverwriteIssue(w,r)).toBeNull();
 expect(r.contractEconomy.engine.acquisitions).toHaveLength(1);
});
it('a later stronger offer participates before its due time and neither input order nor reload picks winner',()=>{
 const run=reverse=>{ let w=winter();
 if(reverse){w=offer(w,1,10000,3);w=offer(w,0,10000,1);}else{w=offer(w,0,10000,1);w=offer(w,1,10000,3);}
 w=reply(at(w,'2026-12-01',4));return w.contractEconomy.decisions.find(d=>d.status==='accepted').teamId;};
 expect(run(false)).toBe(1);expect(run(true)).toBe(1);
});
it('CPU API refuses human delegation, duplicate offers, stale revision and other saves',()=>{
 const w=winter(), req=acquisitionRequest(w,{type:'offer',teamId:0,playerId:'free',salary:10000,years:1});
 expect(reduceCpuAcquisitionOffer(w,req).ok).toBe(false);
 const h=offer(w,1);
 for(const r of [acquisitionRequest(h,{...req.action,teamId:1}),{...req,saveId:'other',action:{...req.action,teamId:1}}]){
  expect(reduceCpuAcquisitionOffer(h,r).ok).toBe(false);
 }
});
it('waits for the stronger later promise without changing either saved due time',()=>{
 let w=offer(winter(),0,10000,1);
 w=offer(at(w,'2026-12-01',1),1,10000,3);
 const ds=structuredClone(w.contractEconomy.decisions);
 const first=reply(at(w,'2026-12-01',ds[0].dueTurn));
 expect(first.contractEconomy.decisions.map(d=>d.status)).toEqual(['pending','pending']);
 const r=reply(at(JSON.parse(JSON.stringify(first)),'2026-12-01',ds[1].dueTurn));
 expect(r.contractEconomy.decisions.map(d=>d.dueTurn)).toEqual(ds.map(d=>d.dueTurn));
 expect(r.contractEconomy.decisions.map(d=>d.status)).toEqual(['lost','accepted']);
});
it('rejects tampered CPU consent, vanished schedules and incorrect lost winners after JSON restore',()=>{
 const h=offer(offer(winter(),0,10000,1),1,10000,3),r=reply(at(h,'2026-12-01',4));
 for(const change of [w=>{w.contractEconomy.decisions[1].score++;},w=>{w.contractEconomy.decisions.pop();},w=>{w.contractEconomy.decisions[0].winnerProposalId='other';}]){
  const n=JSON.parse(JSON.stringify(r));change(n);expect(()=>validateEconomySave(n)).toThrow();
 }
});
it('same-condition ties are independent of submission and club array order',()=>{
 const run=reverse=>{let w=winter();if(reverse)w.teams.reverse();
 for(const id of reverse?[1,0]:[0,1])w=offer(w,id,10000,1);
 return reply(at(w,'2026-12-01',4)).contractEconomy.decisions.find(d=>d.status==='accepted').teamId;};
 expect(run(true)).toBe(run(false));
});
it('A rank CPU acceptance retains compensation debt and spring join guard',()=>{
 let w=winter();Object.assign(w.faPool[0],{entryType:'高卒',daysOnActiveRoster:1300,
  marketEntry:{id:'declared',kind:'domestic-fa',enteredDate:'2026-12-01',originTeamId:0,compensationRank:'A',compensationBasis:{previousAnnualSalaryManYen:10000,exercise:'first'}}});
 w=offer(w,1,10000,1);const r=reply(at(w,'2026-12-01',4));
 expect(r.contractEconomy.engine.spending.faCompensations).toEqual([{proposalId:w.contractEconomy.decisions[0].proposalId,resolution:'pending'}]);
 expect(r.contractEconomy.engine.acquisitions).toHaveLength(1);
});
it('assigns the same standing preference to clubs tied on wins, without an ID rank advantage',()=>{
 let w=winter();
 w.faPool[0].personality={money:0,winning:100,playing:0,hometown:0,loyalty:0,stability:0,future:0};
 w=offer(offer(w,0,10000,1),1,10000,1);
 expect(w.contractEconomy.decisions[0].score).toBe(w.contractEconomy.decisions[1].score);
});
