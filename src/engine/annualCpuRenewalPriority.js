import { CPU_RENEWAL_ROUNDS, CPU_TEAM_ROUND2_GAP_CLOSE } from '../constants';
import { evaluateRenewalOffer } from './contract';
import { isIkuseiPlayer, ikuseiContractYears } from './renewalRules';
import { renewalSalaryFloor } from './salaryDemand';
import { activeMinimum, depthMinimum } from './cpuRosterCycle';
import { roleOf } from './rosterPlanning';
import { ownedDraftCurrent } from './draftReports';
import { getFrontOfficePlanPublic } from './trade';

// One source for both the priority cost and the actual bounded negotiations.
export function cpuRenewalOptions(p, team, teams, demand) {
  const initial=Math.min(demand.demandSalary,Math.max(renewalSalaryFloor(p),Math.round(demand.demandSalary*.85/100)*100));
  const gap=Math.max(0,demand.demandSalary-initial), options=[];
  for(let round=1;round<=CPU_RENEWAL_ROUNDS;round++) {
    const salary=round===1?initial:round===2?Math.min(demand.demandSalary,Math.round((initial+gap*CPU_TEAM_ROUND2_GAP_CLOSE)/100)*100):demand.demandSalary;
    const terms=p.age<=28&&(!isIkuseiPlayer(p)||ikuseiContractYears(p)>=2)?[2,1]:[1];
    for(const years of terms)options.push({round,salary,years,evaluation:evaluateRenewalOffer(p,{salary,years},team,teams,demand,round)});
  }
  return options;
}
const outfield=new Set(['左翼手','中堅手','右翼手','外野手']);
const role=p=>!p.isPitcher&&outfield.has(p.pos)?'外野手':roleOf(p);
const minimum=p=>role(p)==='外野手'?3:activeMinimum(p);
const depth=p=>role(p)==='外野手'?6:depthMinimum(p);
const order=(a,b)=>JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0;

// Pure scheduling view, not a budget or a promised signing. Only accepted
// ledger employment / binding rookie reservations belong in retained; failed
// offers never fill a role. The existing 50-point acquisition readiness signal
// discounts unready ability rather than making a costly 50 beat any cheap 49.
export function nextCpuRenewal(pending, retained, team) {
  const counts=new Map();
  for(const p of retained)if(!isIkuseiPlayer(p))counts.set(role(p),(counts.get(role(p))??0)+1);
  const mode=getFrontOfficePlanPublic(team).mode;
  const priority=subject=>{
    const p=subject.player,n=counts.get(role(p))??0,current=ownedDraftCurrent(p);
    const tier=isIkuseiPlayer(p)?3:n<minimum(p)?0:n<depth(p)?1:2;
    const coverage=tier===0?n/minimum(p):tier===1?n/depth(p):0;
    const accepted=subject.options?.filter(o=>o.evaluation.accepted)??[];
    const cost=accepted.length?Math.min(...accepted.map(o=>o.salary)):Infinity;
    const future=p.age<=24?Math.max(current,p.potential??current):current;
    const value=tier<2?current:mode==='rebuild'?.6*current+.4*future:mode==='contend'?.9*current+.1*future:.75*current+.25*future;
    return {tier,coverage,viable:current>=50?0:1,efficiency:cost/Math.max(1,value*(current>=50?1:.5))};
  };
  const rows=pending.map(subject=>({subject,...priority(subject)}));
  rows.sort((a,b)=>a.tier-b.tier||a.coverage-b.coverage||a.efficiency-b.efficiency||a.viable-b.viable||order(a.subject.player.id,b.subject.player.id));
  return rows[0].subject;
}
