import {expect,it} from 'vitest';
import {createSeasonContract} from '../seasonContract';
import {createContractLedger,applyContractLedgerAction as apply,snapshotContractLedger,contractLiabilityRows,contractEmploymentAt,closeContractLedgerThrough} from '../contractLedger';
const sign=({playerId=0,contractId='c0',id='s0',teamId=0,season=2026,phase='preseason',purpose='acquisition',years=1,date=`${season}-02-01`}={})=>({id,type:'sign',teamId,effectiveDate:date,contract:createSeasonContract({contractId,playerId,signedSeason:season,agreementPhase:phase,purpose,termYears:years,annualSalaryManYen:1000,guaranteed:true,registrationType:'controlled'})});
const outcome=(ledger,action)=>{try{return {ledger:JSON.parse(JSON.stringify(apply(ledger,action)))}}catch(error){return {error:error.message}}};
it('matches ordinary ledgers throughout a representative sequence of immutable sign appends',()=>{
 let raw=createContractLedger(),snapshot=snapshotContractLedger(raw);
 for(let i=0;i<95;i++){
  const action=sign({playerId:i,contractId:`c${i}`,id:`s${i}`,teamId:i%12,years:i%3+1});
  raw=apply(raw,action);snapshot=apply(snapshot,action);
  expect(JSON.parse(JSON.stringify(snapshot))).toEqual(raw);
  expect(contractLiabilityRows(snapshot)).toEqual(contractLiabilityRows(raw));
  expect(contractEmploymentAt(snapshot,'2027-02-01')).toEqual(contractEmploymentAt(raw,'2027-02-01'));
 }
});
it('retains ID type, duplicate and overlap rejection on the immutable append path',()=>{
 let raw=apply(createContractLedger(),sign({id:0,years:3}));
 raw=apply(raw,{id:'transfer',type:'transfer',contractId:'c0',teamId:0,toTeamId:1,effectiveDate:'2026-03-01'});
 const snapshot=snapshotContractLedger(raw);
 for(const action of [
  sign({playerId:1,contractId:'other',id:'0'}),
  sign({playerId:1,contractId:'c0',id:'other'}),
  sign({playerId:'0',contractId:'other',id:'other'}),
  sign({playerId:1,contractId:'other',id:'other',teamId:'0'}),
  sign({playerId:1,contractId:'other',id:'other',teamId:'1'}),
  sign({contractId:'other',id:'other'}),
 ]){const expected=outcome(raw,action);expect(expected.error).toBeTruthy();expect(outcome(snapshot,action)).toEqual(expected);}
});
it('permits half-open employment after retained release and keeps append branches independent',()=>{
 let raw=apply(createContractLedger(),sign({years:3}));
 raw=apply(raw,{id:'release',type:'end',contractId:'c0',teamId:0,effectiveDate:'2026-04-01',reason:'release',settlement:'retain'});
 const base=snapshotContractLedger(raw),before=JSON.stringify(base);
 for(const teamId of [1,2]){
  const action=sign({contractId:'replacement',id:'replacement-sign',teamId,phase:'season',date:'2026-04-01'}),next=apply(base,action);
  expect(JSON.parse(JSON.stringify(next))).toEqual(apply(raw,action));
  expect(contractLiabilityRows(next)).toEqual(contractLiabilityRows(apply(raw,action)));
  expect(contractEmploymentAt(next,'2026-04-01').map(e=>e.teamId)).toEqual([teamId]);
 }
 expect(JSON.stringify(base)).toBe(before);expect(contractEmploymentAt(base,'2026-04-01')).toEqual([]);
});
it('keeps replay before closed-year rejection and revalidates cold or Worker clones',()=>{
 const initial=sign(),raw=apply(createContractLedger(),initial),snapshot=snapshotContractLedger(raw);
 const closed=snapshotContractLedger(closeContractLedgerThrough(snapshot,2026));
 expect(apply(closed,initial)).toBe(closed);
 expect(()=>apply(closed,sign({playerId:1,contractId:'next',id:'next'}))).toThrow('閉じた年度');
 for(const cold of [JSON.parse(JSON.stringify(snapshot)),structuredClone(snapshot)]){
  cold.records[0].contract.annualSalaryManYen=-1;
  expect(()=>apply(Object.freeze(cold),sign({playerId:1,contractId:'next',id:'next'}))).toThrow();
 }
 const cold=structuredClone(snapshot);cold.records[0].contract.annualSalaryManYen=2000;
 const next=apply(cold,sign({playerId:1,contractId:'next',id:'next'}));
 expect(contractLiabilityRows(next).filter(r=>r.contractId==='c0').map(r=>r.amountManYen)).toEqual([2000]);
 expect(contractLiabilityRows(snapshot).map(r=>r.amountManYen)).toEqual([1000]);
});
it('appends native future terms after an expiring legacy opening without fabricating old terms',()=>{
 const c={kind:'legacy-opening',openingId:'legacy',playerId:0,teamId:0,observedSeason:2026,observedDate:'2026-11-30',observedAnnualSalaryManYen:1000,observedYearsLeft:1,carriedFutureYears:0,endSeason:2026,registrationType:'controlled',guaranteeStatus:'unknown',sourceFields:{salary:1000,contractYearsLeft:1},migrationId:'migration'};
 const raw={version:2,closedThroughSeason:2026,records:[{contract:c,actionId:c.openingId,initialTeamId:0,effectiveDate:c.observedDate,changes:[]}]};
 const action=sign({contractId:'renewed',id:'renewed',phase:'offseason',purpose:'renewal',date:'2027-02-01'}),next=apply(snapshotContractLedger(raw),action);
 expect(JSON.parse(JSON.stringify(next))).toEqual(apply(raw,action));
 expect(next.records[0].contract).not.toHaveProperty('signedSeason');
 expect(contractEmploymentAt(next,'2027-02-01')[0].annualSalaryManYen).toBe(1000);
});
