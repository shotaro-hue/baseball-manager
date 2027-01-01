import {it, expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {assertRenewalReadback, renewalOfferProofForWorld, renewalInvariantValue} from './renewalReadback.js';
const fixture=JSON.parse(readFileSync(new URL('./fixtures/renewal-r564.json',import.meta.url)));
it('rejects the retained r563 → r564 receipt until the new invariant proof is available',()=>{
 const before=JSON.stringify(fixture);expect(()=>assertRenewalReadback(fixture.expected,fixture.data)).toThrow(/history or clubs/);
 expect(JSON.stringify(fixture)).toBe(before);
});
const changes={saveId:d=>d.saveId='other',fallback:d=>d.load.source='backup1',unhealthy:d=>d.load.status='recovered',
 archive:d=>d.archive.status='incomplete',missingReceipt:d=>delete d.archive,revision:d=>d.revision++,
 player:d=>d.renewalOfferProof.playerId='other',salary:d=>d.renewalOfferProof.salary++,term:d=>d.renewalOfferProof.years++,
 extraTransaction:d=>d.counts.transactions++,missingReservation:d=>d.counts.reservations--,
 contracts:d=>d.counts.contracts++,posting:d=>d.counts.postingApplications++,transitions:d=>d.counts.transitionReceipts++,
 authorizations:d=>d.counts.authorizations++,costs:d=>d.counts.oneOffCosts++,history:d=>d.counts.teamHistory++,
 resolutions:d=>d.counts.resolutions++,missingCount:d=>delete d.counts.teamHistory,past:d=>d.hashes[2]='changed',
 currentOfficial:d=>d.hashes[5]='changed',shortHash:d=>d.hashes.pop()};
it.each(Object.entries(changes))('normal/inspect and recovery CLI both reject %s',(name,change)=>{
 const {expected,data}=structuredClone(fixture);expected.invariantHash='a'.repeat(64);data.renewalInvariantHash=expected.invariantHash;change(data);
 expect(()=>assertRenewalReadback(expected,data)).toThrow();
 const child=spawnSync(process.execPath,['scripts/annual-played/verify-renewal-readback.mjs'],{input:JSON.stringify({expected,data}),encoding:'utf8'});
 expect(child.error).toBeUndefined();expect(child.status).toBe(1);
});
it('accepts the same native evidence through the Python recovery CLI boundary',()=>{
 const child=spawnSync(process.execPath,['scripts/annual-played/verify-renewal-readback.mjs'],{input:JSON.stringify({...fixture,expected:{...fixture.expected,invariantHash:'a'.repeat(64)},data:{...fixture.data,renewalInvariantHash:'a'.repeat(64)}}),encoding:'utf8'});
 if(child.status!==0)throw Error(JSON.stringify({status:child.status,stderr:child.stderr,stdout:child.stdout,error:String(child.error),node:process.execPath}));expect(child.status).toBe(0);expect(JSON.parse(child.stdout)).toEqual({ok:true});
});
const request={saveId:'fixture',year:2028,day:144,teamId:4,revision:513,playerId:'player',salary:12900,years:1};
const world={saveId:'fixture',myId:4,year:2028,gameDay:144,contractEconomy:{revision:514,epoch:'epoch',clock:{phase:'offseason'},
 decisions:[{kind:'human-renewal',playerId:'player',teamId:4,season:2028,status:'pending',proposalId:'proposal',request:{saveId:'fixture',epoch:'epoch',baseRevision:513,action:{type:'offer',playerId:'player',salary:12900,years:1}}}],
 engine:{spending:{reservations:[{kind:'renewal',proposal:{id:'proposal',teamId:4,contract:{playerId:'player',signedSeason:2028,startSeason:2029,annualSalaryManYen:12900,termYears:1,guaranteed:true}}}]}}}};
it('retains the existing exact world proof',()=>{const original=JSON.stringify(world);expect(renewalOfferProofForWorld(world,request).salary).toBe(12900);expect(JSON.stringify(world)).toBe(original);});
it.each([
 ['duplicate',w=>w.contractEconomy.decisions.push(structuredClone(w.contractEconomy.decisions[0]))],
 ['epoch',w=>w.contractEconomy.decisions[0].request.epoch='other'],
 ['base',w=>w.contractEconomy.decisions[0].request.baseRevision--],
 ['reservation',w=>w.contractEconomy.engine.spending.reservations=[]],
 ['contract salary',w=>w.contractEconomy.engine.spending.reservations[0].proposal.contract.annualSalaryManYen++],
 ['start season',w=>w.contractEconomy.engine.spending.reservations[0].proposal.contract.startSeason--],
 ['guarantee',w=>w.contractEconomy.engine.spending.reservations[0].proposal.contract.guaranteed=false],
])('rejects inconsistent native %s',(label,change)=>{const w=structuredClone(world);change(w);expect(()=>renewalOfferProofForWorld(w,request)).toThrow();});

it('keeps old ledger, transaction content and other-club finance in the invariant',()=>{
 const w={...structuredClone(world),teams:[{id:4,budget:100,players:[]},{id:5,budget:200,players:[]}]};
 w.contractEconomy.engine.transactions=[{id:'old',signature:'old'}];w.contractEconomy.engine.spending.authorizations=[{teamId:4,season:2029,approvedManYen:1000,minimumRosterReserveManYen:420},{teamId:5,season:2029,approvedManYen:2000,minimumRosterReserveManYen:420}];w.contractEconomy.engine.spending.ledger={records:[{id:'old-contract',salary:500}]};
 const baseline=JSON.stringify(renewalInvariantValue(w,request));
 for(const change of [x=>x.teams[1].budget++,x=>x.teams[0].players.push({id:'unexpected'}),x=>x.contractEconomy.engine.transactions[0].signature='altered',x=>x.contractEconomy.engine.spending.ledger.records[0].salary++,x=>x.contractEconomy.engine.spending.authorizations[1].minimumRosterReserveManYen=0,x=>x.contractEconomy.engine.spending.authorizations[0].approvedManYen++]){
  const changed=structuredClone(w);change(changed);expect(JSON.stringify(renewalInvariantValue(changed,request))).not.toBe(baseline);
 }
});

it('accepts a pure candidate derived from native r566 while its persisted input remained r566',()=>{
 const actual=JSON.parse(readFileSync(new URL('./fixtures/renewal-native-candidate-r566.json',import.meta.url)));
 expect(actual.inMemoryCandidateOnly).toBe(true);expect(actual.nativeRevisionAfter).toBe(566);
 expect(assertRenewalReadback(actual.expected,actual.data).revision).toBe(567);
 const changed=structuredClone(actual.data);changed.renewalInvariantHash='b'.repeat(64);
 expect(()=>assertRenewalReadback(actual.expected,changed)).toThrow(/history or clubs/);
});
