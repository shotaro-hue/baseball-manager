import {it,expect} from 'vitest';
import {faWinter,declaration,envelope} from './fixtures/faDeclarations';
import oldWorld from './fixtures/legacyFaRankWorld.json';
import oldExemptWorld from './fixtures/legacyExemptFaRankWorld.json';
import {reduceEconomyCommand,fromAnnualState,toAnnualState} from '../contractEconomy';
import {validateEconomySave,economyOverwriteIssue} from '../economyPersistence';
import {validateMarketPlayer} from '../annualAcquisitions';
import {createInitialTeams} from '../bootstrapTeams';
import {createSeasonContract} from '../seasonContract';
import {initializePlayerEligibility} from '../playerEligibility';
import {nextSeasonForDepartureTest} from './fixtures/inSeasonDepartures';

const engine=w=>w.contractEconomy.engine;
const players=w=>[...w.teams[0].players,...w.teams[0].farm];
const apply=(w,c)=>{const r=reduceEconomyCommand(w,c);expect(r.ok,r.error).toBe(true);return r.world;};
function tied(ids,edit=()=>{}) {
 let w=faWinter();const records=engine(w).spending.ledger.records;
 const salary=records.find(r=>r.contract.playerId===ids[0]).contract.annualSalaryManYen;
 for(const r of records)if(ids.includes(r.contract.playerId))r.contract.annualSalaryManYen=salary;
 edit(w);return fromAnnualState(w,toAnnualState(w));
}
const ranks=w=>Object.fromEntries(w.faPool.map(p=>[p.id,p.marketEntry.compensationRank]));
function declareAll(w,ids){for(const id of ids)w=apply(w,declaration(w,id));return w;}

it.each([[[2,3],{2:'A',3:'B'}],[[9,10],{9:'B',10:'C'}],[[1,2,3,4],{1:'A',2:'A',3:'B',4:'B'}],[[4,5,6],{4:'B',5:'B',6:'B'}]])(
 'assigns tied block %j by stable typed ID after equal days and birth', (ids,expected)=>{
 const w=tied(ids),n=declareAll(w,ids);expect(ranks(n)).toEqual(expected);
 expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');
 expect(engine(n).faDeclarationContexts).toHaveLength(1);expect(engine(n).faDeclarationContexts[0].ruleVersion).toBe(2);
});
it('ranks fewer cumulative registration days first, even after an earlier FA cycle',()=>{
 const w=tied([2,3],w=>{
  for(const p of players(w))Object.assign(p,initializePlayerEligibility(p,{year:2026}));
  const a=players(w).find(p=>p.id===2),b=players(w).find(p=>p.id===3);
  a.eligibility.fa.days=1500;a.eligibility.fa.cycleStartDays=1000;a.eligibility.fa.grants.domestic=true;
  b.eligibility.fa.days=1400;
 });
 expect(ranks(declareAll(w,[2,3]))).toEqual({2:'B',3:'A'});
});
it('ranks the younger birth date first when days tie, independently of displayed age',()=>{
 const w=tied([9,10],w=>{
  const a=players(w).find(p=>p.id===9),b=players(w).find(p=>p.id===10);
  a.birthDate='1993-01-01';b.birthDate='1993-12-01';a.age=20;b.age=40;
 });
 expect(ranks(declareAll(w,[9,10]))).toEqual({9:'C',10:'B'});
});
it('is independent of roster, ledger and declaration order and JSON restoration',()=>{
 const w=tied([1,2,3,4]),a=declareAll(w,[1,2,3,4]);
 const b=JSON.parse(JSON.stringify(w));b.teams[0].players.reverse();b.teams[0].farm.reverse();engine(b).spending.ledger.records.reverse();
 expect(ranks(declareAll(b,[4,3,2,1]))).toEqual(ranks(a));
});
it('includes continuing multi-year controlled farm peers and excludes foreign/development peers',()=>{
 const clubs=structuredClone(faWinter().teams);clubs[0].players[0].isForeign=true;clubs[0].players[1].isIkusei=true;
 clubs[0].players[2].contractYearsLeft=3;
 const w=faWinter({teams:clubs}),n=apply(w,declaration(w,10));
 expect(ranks(n)).toEqual({10:'B'});
 const b=engine(n).faDeclarationContexts[0];expect(b.members.find(m=>m.playerId===2).registrationType).toBe('controlled');
 expect(b.members.find(m=>m.playerId===1)).not.toHaveProperty('registrationDays');
});
it('keeps classification and tie keys from immutable departure evidence rather than edited market listings',()=>{
 let w=tied([2,3],w=>{players(w).find(p=>p.id===2).daysOnActiveRoster=1100;});
 w=apply(w,envelope(w,{id:'expire-2',type:'enter-market',teamId:0,playerId:2,contractId:players(w).find(p=>p.id===2).contractId,reason:'expiry'}));
 w.faPool[0].daysOnActiveRoster=0;w.faPool[0].birthDate='2010-01-01';
 const n=apply(w,declaration(w,3));expect(n.faPool.find(p=>p.id===3).marketEntry.compensationRank).toBe('A');
});
it.each([
 p=>{delete p.daysOnActiveRoster;delete p.serviceYears;},p=>{delete p.age;},p=>{p.daysOnActiveRoster=NaN;},p=>{p.birthDate='invalid';}
])('refuses missing/invalid source tie information atomically',edit=>{
 const w=tied([2,3]);edit(players(w).find(p=>p.id===3));const before=structuredClone(w);
 const r=reduceEconomyCommand(w,declaration(w,2));expect(r).toMatchObject({ok:false,world:w});expect(w).toEqual(before);
});
it.each([
 m=>{delete m.registrationDays;},m=>{m.registrationDays=-1;},m=>{m.birthDate='invalid';},m=>{m.registrationDays++;}
])('refuses a corrupted new snapshot without regenerating its keys',edit=>{
 const n=declareAll(tied([2,3]),[2,3]);edit(engine(n).faDeclarationContexts[0].members.find(m=>m.playerId===3));
 expect(()=>validateEconomySave(n)).toThrow();
});
it('reads actual pre-change evidence unchanged and adds a separate new-rule context',()=>{
 const w=JSON.parse(JSON.stringify(oldWorld)),before=structuredClone(w);
 expect(validateEconomySave(w)).toBe('annual');expect(w).toEqual(before);
 const n=declareAll(w,[2,3]);expect(engine(n).faDeclarationContexts).toHaveLength(2);
 expect(engine(n).faDeclarations.slice(0,2)).toEqual(engine(before).faDeclarations);
 expect(engine(n).transactions.slice(0,2)).toEqual(engine(before).transactions);
 expect(engine(n).faDeclarationContexts[0]).toEqual(engine(before).faDeclarationContexts[0]);
 expect(ranks(n)).toEqual({0:'A',10:'C',2:'A',3:'B'});expect(economyOverwriteIssue(w,n)).toBeNull();
 expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');
});

it.each([[3,'02',3,'02'],['a','Z','Z','a']])('uses reproducible typed ID ordering for otherwise identical peers (%s/%s)',(a,b,first,last)=>{
 const teams=structuredClone(faWinter().teams),ps=teams[0].players;
 ps[2].id=a;ps[3].id=b;ps[3].salary=ps[2].salary;
 const n=declareAll(faWinter({teams}),[b,a]);
 expect(n.faPool.find(p=>p.id===first).marketEntry.compensationRank).toBe('A');
 expect(n.faPool.find(p=>p.id===last).marketEntry.compensationRank).toBe('B');
});
it.each([
 w=>{delete engine(w).spending.ledger.records[0].contract.annualSalaryManYen;},
 w=>{engine(w).spending.ledger.records[0].contract.annualSalaryManYen=-1;},
 w=>{w.teams[0].players.push({...w.teams[0].players[0]});},
 w=>{w.teams[0].players[0].contractId='unrelated';}
])('still rejects invalid salary, duplicate IDs and ledger/roster mismatches atomically',edit=>{
 const w=faWinter();edit(w);const before=structuredClone(w),r=reduceEconomyCommand(w,declaration(w));
 expect(r).toMatchObject({ok:false,world:w});expect(w).toEqual(before);
});

function continuingPeers(w,expiring) {
 for(const r of engine(w).spending.ledger.records)if(!expiring.includes(r.contract.playerId)){
  r.contract.termYears=3;r.contract.endSeason=2028;
 }
 return fromAnnualState(w,toAnnualState(w));
}
function forgeHistoricalRank(w,memberId,field,value) {
 const d=engine(w).faDeclarations.at(-1),context=engine(w).faDeclarationContexts.find(b=>b.id===d.ranking.id);
 context.members.find(m=>m.playerId===memberId)[field]=value;
 d.ranking=structuredClone(context);d.marketEntry.compensationRank='B';
 engine(w).transactions.find(t=>t.id===d.id).faDeclaration=structuredClone(d);
 w.teams[0].history.find(p=>p.faDeclarationId===d.id).marketEntry=structuredClone(d.marketEntry);
 w.faPool.find(p=>p.faDeclarationId===d.id).marketEntry=structuredClone(d.marketEntry);
}
it.each([['registrationDays',1307],['birthDate','1992-03-27']])('rejects coordinated historical %s/rank edits against the frozen declarant', (field,value)=>{
 let w=continuingPeers(tied([2,3]),[2]);w=apply(w,declaration(w,2));
 const n=nextSeasonForDepartureTest(w);expect(validateEconomySave(JSON.parse(JSON.stringify(n)))).toBe('annual');
 forgeHistoricalRank(n,2,field,value);expect(()=>validateEconomySave(JSON.parse(JSON.stringify(n)))).toThrow();
});
it('reconciles historical peer keys against same-season immutable expiry evidence',()=>{
 let w=continuingPeers(tied([2,3],w=>{players(w).find(p=>p.id===2).daysOnActiveRoster=1100;}),[2,3]);
 w=apply(w,envelope(w,{id:'expire-peer',type:'enter-market',teamId:0,playerId:2,contractId:players(w).find(p=>p.id===2).contractId,reason:'expiry'}));
 w=apply(w,declaration(w,3));const n=nextSeasonForDepartureTest(w);
 expect(validateEconomySave(n)).toBe('annual');forgeHistoricalRank(n,2,'registrationDays',0);
 expect(()=>validateEconomySave(JSON.parse(JSON.stringify(n)))).toThrow();
});
it('rejects null birth date with missing age instead of inventing an eighteen-year-old peer',()=>{
 const w=tied([2,3]);const p=players(w).find(p=>p.id===3);p.birthDate=null;delete p.age;
 const before=structuredClone(w),r=reduceEconomyCommand(w,declaration(w,2));
 expect(r).toMatchObject({ok:false,world:w});expect(w).toEqual(before);
});
it.each([false,true])('distinguishes unobserved baseline zero from measured zero registration days (measured=%s)',measured=>{
 const w=tied([2,3]);const p=players(w).find(p=>p.id===3);p.daysOnActiveRoster=0;delete p.serviceYears;
 if(!measured)p.dataQuality={serviceTime:'game-baseline-unknown'};
 const r=reduceEconomyCommand(w,declaration(w,2));expect(r.ok,r.error).toBe(measured);
 if(measured)expect(engine(r.world).faDeclarationContexts[0].members.find(m=>m.playerId===3).registrationDays).toBe(0);
 else expect(r.world).toBe(w);
});

it('excludes quota-exempt foreign entrants from new ranks without changing roster nationality',()=>{
 const teams=structuredClone(faWinter().teams);teams[0].players[0].foreignQuotaStatus='exempt';
 const w=faWinter({teams}),n=declareAll(w,[0,3]);
 expect(ranks(n)).toEqual({0:'exempt',3:'A'});expect(n.faPool.find(p=>p.id===0).isForeign).toBe(false);
 expect(n.faPool.find(p=>p.id===0).marketEntry).not.toHaveProperty('compensationBasis');
 expect(engine(n).faDeclarationContexts[0].members.find(m=>m.playerId===0)).toMatchObject({isForeign:true});
});
it.each(['ビシエド','ソト'])('declares actual quota-exempt %s without new compensation debt and accepts a future acquisition',name=>{
 const clubs=createInitialTeams(),club=clubs.find(t=>[...t.players,...t.farm].some(p=>p.name.includes(name)));
 const p=[...club.players,...club.farm].find(p=>p.name.includes(name));expect(p).toMatchObject({isForeign:false,foreignQuotaStatus:'exempt',contractYearsLeft:1});
 // Keep unrelated real players employed across the isolated acquisition lifecycle.
 for(const q of [...club.players,...club.farm])if(q.id!==p.id)q.contractYearsLeft=3;
 let w=faWinter({teams:[club,{id:999,name:'Receiver',players:[],farm:[]}]});
 w=apply(w,declaration(w,p.id));expect(ranks(w)[p.id]).toBe('exempt');
 w=acquire(w,p.id,999);expect(engine(w).spending.faCompensations??[]).toHaveLength(0);
 expect(validateEconomySave(JSON.parse(JSON.stringify(w)))).toBe('annual');
 w=nextSeasonForDepartureTest(w);w=apply(w,envelope(w,{id:'join-exempt',type:'join-fa',proposalId:'acquire-'+p.id}));
 expect(w.teams[1].players.concat(w.teams[1].farm).find(q=>q.id===p.id)).toMatchObject({isForeign:false,foreignQuotaStatus:'exempt'});
});
function acquire(w,playerId,teamId) {
 const p=w.faPool.find(p=>p.id===playerId),proposal={id:'acquire-'+playerId,type:'sign',teamId,offeredDate:'2026-12-01',effectiveDate:'2027-02-01',marketEntry:p.marketEntry,
 contract:createSeasonContract({contractId:'acquired-'+playerId,playerId,signedSeason:2026,agreementPhase:'offseason',purpose:'acquisition',termYears:1,annualSalaryManYen:p.salary,registrationType:'controlled',guaranteed:true})};
 w=apply(w,envelope(w,{id:'offer-'+playerId,type:'offer-fa',proposal}));
 return apply(w,envelope(w,{id:'accept-'+playerId,type:'accept-fa',proposalId:proposal.id}));
}
it('preserves the actual pre-change A rank and compensation debt for an already declared quota-exempt foreign entrant',()=>{
 let w=JSON.parse(JSON.stringify(oldExemptWorld));const original=structuredClone(engine(w).faDeclarations[0]);
 expect(w.faPool[0]).toMatchObject({isForeign:false,foreignQuotaStatus:'exempt',marketEntry:{compensationRank:'A'}});
 expect(validateEconomySave(w)).toBe('annual');w=acquire(w,0,1);
 expect(engine(w).faDeclarations[0]).toEqual(original);expect(engine(w).spending.faCompensations[0].resolution).toBe('pending');
 w=apply(w,envelope(w,{id:'old-cash',type:'settle-fa-compensation',proposalId:'acquire-0',teamId:0,method:'cash-only'}));
 expect(engine(w).spending.oneOffCosts.map(r=>r.amountManYen)).toEqual([9600,-9600]);
 expect(validateEconomySave(JSON.parse(JSON.stringify(w)))).toBe('annual');
});
it('does not grant a new exemption to an unproven imported listing or a domestic declarant',()=>{
 const n=apply(faWinter(),declaration(faWinter(),0)),p=structuredClone(n.faPool[0]);
 p.foreignQuotaStatus='exempt';p.marketEntry={...p.marketEntry,compensationRank:'exempt'};delete p.marketEntry.compensationBasis;
 delete p.faDeclarationId;expect(()=>validateMarketPlayer(p)).toThrow();
 p.faDeclarationId='fake';delete p.foreignQuotaStatus;expect(()=>validateMarketPlayer(p)).toThrow();
 p.marketEntry=n.faPool[0].marketEntry;p.isForeign=true;expect(()=>validateMarketPlayer(p)).toThrow();
});
