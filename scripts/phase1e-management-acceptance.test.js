import {expect,it} from 'vitest';
import {mkdtemp,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {economyFixture} from '../src/engine/__tests__/fixtures/economyWorld';
import {staffRequest,reduceStaffRequest} from '../src/engine/annualStaff';
import {fromAnnualState,toAnnualState} from '../src/engine/contractEconomy';
import * as staff from '../src/engine/annualStaff';
import {onStage} from './phase1e-management-acceptance.mjs';
const server={ssrLoadModule:async()=>staff};
const initial=()=>{
 let w=economyFixture();w.teams.forEach(t=>{t.coaches=[];});w.contractEconomy.clock={season:2026,phase:'preseason',date:'2026-02-01',offseasonTurn:0};
 w=reduceStaffRequest(w,staffRequest(w,'hire-coach',{role:'batting',grade:1})).world;
 w.contractEconomy.clock={season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:0};w.contractEconomy.engine.spending.budgetSeason=2027;
 return fromAnnualState(w,toAnnualState(w));
};
it.each([0,1,2])('resumes demands management after %s committed children using canonical receipts',async count=>{
 let w=initial(),done=new Set(['demands']);
 if(count){const source=w.contractEconomy.staffContracts[0];w=reduceStaffRequest(w,staffRequest(w,'renew-coach',{role:'batting',grade:1,sourceId:source.id})).world;done.add('staff-renew-batting');}
 if(count===2){w=reduceStaffRequest(w,staffRequest(w,'hire-coach',{role:'mental',grade:1})).world;done.add('staff-hire-mental');}
 const out=await mkdtemp(join(tmpdir(),'phase1e-resume-')),calls=[];
 const publish=async(label,result)=>{expect(result.ok,result.error).toBe(true);w=result.world;done.add(label);calls.push(label);return w;};
 const result=await onStage({server,world:w,stage:'demands',season:2026,done:label=>done.has(label),publish,out});
 expect(result.contractEconomy.staffContracts.filter(c=>c.season===2027).map(c=>c.role)).toEqual(['batting','mental']);
 expect(calls).toHaveLength(2-count);
 const request=JSON.parse(await readFile(join(out,'management-renew-request.json'),'utf8'));
 expect(reduceStaffRequest(result,request)).toMatchObject({ok:true,replayed:true,world:result});
});
