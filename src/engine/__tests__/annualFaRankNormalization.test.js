import {it,expect} from 'vitest';
import {faWinter,declaration,envelope} from './fixtures/faDeclarations';
import oldWorld from './fixtures/legacyFaRankWorld.json';
import {reduceEconomyCommand,fromAnnualState,toAnnualState} from '../contractEconomy';
import {validateEconomySave,economyOverwriteIssue} from '../economyPersistence';
import {initializePlayerEligibility} from '../playerEligibility';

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
