// Optional management scenarios on the existing real-roster, official annual/CAS runner.
import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual as equal } from 'node:util';
const assert=(ok,message)=>{if(!ok)throw Error(`phase1e:${message}`);};
const load=(server,name)=>server.ssrLoadModule(`/src/engine/${name}.js`);
const my=w=>w.teams.find(t=>t.id===w.myId);
async function financial(server,w) {
 const{toAnnualState}=await load(server,'contractEconomy'),{quoteAnnualSpendingPlan}=await load(server,'annualSpending');
 return quoteAnnualSpendingPlan(toAnnualState(w).spending).filter(r=>r.teamId===w.myId);
}
export async function initialize({server,world,out}) {
 const{staffRequest,reduceStaffRequest}=await load(server,'annualStaff'),{stadiumInvestmentRequest,reduceStadiumInvestment}=await load(server,'annualClubCosts');
 let w=world;
 // The initial annual constructor is preseason. These are setup reducers before
 // the first saved root; the Hook/browser acceptance separately exercises CAS.
 const change=(kind,p)=>{const r=reduceStaffRequest(w,staffRequest(w,kind,p));assert(r.ok,r.error);w=r.world;};
 change('hire-coach',{role:'batting',grade:1});change('hire-coach',{role:'defense',grade:2});
 const ended=w.contractEconomy.staffContracts.find(c=>c.role==='defense');
 change('fire-coach',{role:'defense',grade:2,sourceId:ended.id});change('hire-coach',{role:'defense',grade:3});
 const invested=reduceStadiumInvestment(w,stadiumInvestmentRequest(w));assert(invested.ok,invested.error);w=invested.world;
 assert(my(w).coaches.length===2,'initial active staff');
 assert((await financial(server,w)).find(r=>r.season===2026).staffManYen===3800,'initial committed salaries');
 await writeFile(`${out}/management-initial.json`,JSON.stringify({contracts:w.contractEconomy.staffContracts,budget:await financial(server,w),level:my(w).stadiumLevel},null,2));
 // Same first-year fixture clock selection as initialWorld's default. No saved
 // world, player, budget or receipt is rewritten to bypass an annual boundary.
 const{economyClockFor}=await load(server,'economyCalendar');
 return {...w,contractEconomy:{...w.contractEconomy,clock:economyClockFor({season:w.year,phase:'season',schedule:w.schedule,gameDay:1}),cycle:{...w.contractEconomy.cycle,stage:'playing'}}};
}
export async function onStage({server,world,stage,publish,out,done=()=>false,season=world.year}) {
 const{staffRequest,reduceStaffRequest}=await load(server,'annualStaff');let w=world;
 if(stage==='retired'&&!done('demands')) {
  const failed=reduceStaffRequest(w,staffRequest(w,'hire-coach',{role:'mental',grade:1}));
  assert(!failed.ok&&failed.world===w&&failed.error.includes('成長'),'growth ordering guard');
 }
 if(stage==='demands') {
  const before=JSON.stringify(w.contractEconomy.engine.transactions.find(t=>t.yearEndGrowth)?.yearEndGrowth.context.coaches);
  const batting=w.contractEconomy.staffContracts.find(c=>c.role==='batting');
  let request=w.contractEconomy.engine.transactions.find(t=>t.clubStaff?.request.kind==='renew-coach'&&t.clubStaff.request.season===season&&t.clubStaff.request.teamId===w.myId&&t.clubStaff.request.role==='batting')?.clubStaff.request;
  if(!done('staff-renew-batting')) {
    request=staffRequest(w,'renew-coach',{role:'batting',grade:1,sourceId:batting.id});
    w=await publish('staff-renew-batting',reduceStaffRequest(w,request));
  }
  assert(request,'missing persisted renewal request');
  if(!done('staff-hire-mental'))w=await publish('staff-hire-mental',reduceStaffRequest(w,staffRequest(w,'hire-coach',{role:'mental',grade:1})));
  assert(JSON.stringify(w.contractEconomy.engine.transactions.find(t=>t.yearEndGrowth)?.yearEndGrowth.context.coaches)===before,'future staff changed old growth');
  await writeFile(`${out}/management-renew-request.json`,JSON.stringify(request));
 }
 if(stage==='spring') {
  assert(w.year===2027&&my(w).stadiumLevel===1,'spring year and stadium');
  assert(equal(my(w).coaches.map(c=>c.type).sort(),['batting','mental']),'explicit renewal / nonrenewed defense effects');
  const row=(await financial(server,w)).find(r=>r.season===2027);assert(row.staffManYen===1600,'no duplicate spring salary');
  const request=w.contractEconomy.engine.transactions.find(t=>t.clubStaff?.request.kind==='renew-coach'&&t.clubStaff.request.season===season&&t.clubStaff.request.teamId===w.myId&&t.clubStaff.request.role==='batting')?.clubStaff.request;
  const replay=reduceStaffRequest(w,request);assert(replay.ok&&replay.replayed&&replay.world===w,'renewal after spring replay');
  await writeFile(`${out}/management-spring.json`,JSON.stringify({year:w.year,contracts:w.contractEconomy.staffContracts,coaches:my(w).coaches,budget:await financial(server,w),level:my(w).stadiumLevel},null,2));
 }
 return w;
}
export async function finish({server,world,out}) {
 if(world.year!==2027||world.gameDay!==3)return;
 assert(my(world).coaches.length===2&&my(world).stadiumLevel===1,'resumed year effects');
 assert((await financial(server,world)).find(r=>r.season===2027).staffManYen===1600,'resumed year salary');
 await writeFile(`${out}/management-final.json`,JSON.stringify({year:world.year,day:world.gameDay,revision:world.contractEconomy.revision,
  staff:world.contractEconomy.staffContracts,coaches:my(world).coaches,level:my(world).stadiumLevel,budget:await financial(server,world)},null,2));
}
