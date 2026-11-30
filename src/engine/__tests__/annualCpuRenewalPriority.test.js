import {it,expect} from 'vitest';
import {nextCpuRenewal,cpuRenewalOptions} from '../annualCpuRenewalPriority';
const skill=q=>Object.fromEntries(['contact','power','eye','speed','arm','defense','catching'].map(k=>[k,q]));
const p=(id,pos='捕手',extra={})=>({id,pos,age:26,batting:skill(65),potential:70,...extra});
const subject=(player,cost=1000)=>({player,options:[{salary:cost,evaluation:{accepted:true}}]});
const team={id:1,players:[],farm:[],wins:0,losses:0};
it('counts outfield as shared depth, preserving an uncovered infield role',()=>{
 const extra=subject(p('cheap-extra','左翼手'),420),short=subject(p('short','遊撃手'),1000);
 const retained=['左翼手','中堅手','右翼手'].map((pos,i)=>p(i,pos));
 expect(nextCpuRenewal([extra,short],retained,team)).toBe(short);
});
it('does not count development players as operating catchers',()=>{
 const catcher=subject(p('catcher')),extra=subject(p('extra','一塁手'),420);
 const retained=[p('one','一塁手'),...Array.from({length:6},(_,i)=>p(i,'捕手',{isIkusei:true}))];
 expect(nextCpuRenewal([extra,catcher],retained,team)).toBe(catcher);
});
it('prefers viable existing ability over cheaper unready depth',()=>{
 const ready=subject(p('ready'),2000),unready=subject(p('unready','捕手',{batting:skill(20)}),420);
 expect(nextCpuRenewal([unready,ready],[],team)).toBe(ready);
});
it('recalculates the next priority from actual retained roles without mutating inputs',()=>{
 const catcher=subject(p('catcher')),short=subject(p('short','遊撃手')),pending=[catcher,short],before=structuredClone(pending);
 expect(nextCpuRenewal(pending,[p('existing','捕手')],team)).toBe(short);
 expect(nextCpuRenewal([...pending].reverse(),[p('existing','捕手')],team)).toBe(short);expect(pending).toEqual(before);
});
it.each([21,37])('retains age-based term policy and finite consent evaluation at age %i',age=>{
 const player=p('p','捕手',{age,salary:1000,stats:{},personality:{}});
 const options=cpuRenewalOptions(player,team,[team],{demandSalary:1000,minAcceptSalary:750,resistanceFactor:.5});
 expect(options.at(-1)).toMatchObject({round:3,salary:1000,evaluation:{valid:true,accepted:true}});
 expect(options.length).toBe(age===21?6:3);
});

it('weighs a marginal readiness difference against real affordability rather than a hard cutoff',()=>{
 const ready=subject(p('ready','捕手',{batting:skill(65)}),2000);
 const near=subject(p('near','捕手',{batting:skill(49)}),500);
 expect(nextCpuRenewal([ready,near],[],team)).toBe(near);
});
