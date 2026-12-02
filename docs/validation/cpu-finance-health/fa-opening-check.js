// Opening eligibility only; no regular-season service accrual or annual rollover.
import {readFileSync,writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createInitialTeams} from '../../../src/engine/bootstrapTeams';
import {createFarmRng} from '../../../src/engine/farmSchedule';
import {getFaProgress} from '../../../src/engine/contract';
const old=Math.random;Math.random=createFarmRng(['cpu-reinforcement',20261130]);
let teams;try{teams=createInitialTeams();}finally{Math.random=old;}
const rows=teams.filter(t=>t.id!==0).flatMap(t=>[...t.players,...t.farm]).map(p=>({name:p.name,realPlayerId:p.realPlayerId,progress:getFaProgress(p)}));
const result={seed:20261130,scope:'Opening getFaProgress v2, all CPU controlled and development players; no simulated service accrual',
 cpuPlayers:rows.length,zeroDays:rows.filter(p=>p.progress.days===0).length,positiveDays:rows.filter(p=>p.progress.days>0).length,
 domesticEligible:rows.filter(p=>p.progress.domestic?.eligible).length,overseasEligible:rows.filter(p=>p.progress.overseas?.eligible).length,
 marketOutcomes:Object.fromEntries(['before','after'].map(side=>[side,JSON.parse(gunzipSync(readFileSync(`docs/validation/cpu-finance-health/${side}.json.gz`)).toString()).map(s=>({seed:s.seed,marketSize:s.stages.at(-1).marketSize,outcomes:s.players.reduce((a,p)=>(a[p.outcome]=(a[p.outcome]??0)+1,a),{})}))])),
 examples:rows.filter(p=>p.progress.domestic?.eligible).slice(0,3)};
writeFileSync('docs/validation/cpu-finance-health/fa-opening-check.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,examples:undefined}));
