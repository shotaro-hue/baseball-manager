// Explicit, save-barrier migration of the existing encoded conference view.
// Saved observations, nominations and drawn winners are evidence, not RNG input.
export function hasSavedAnnualDraftConference(plan) {
  const l=plan?.draftViews?.lottery??{},d=plan?.draftViews?.draft??{};
  return !!(plan?.draftResult||l.phase||d.pickIdx!=null||d.done||d.log?.length
    ||Object.keys(d.drafted??{}).length||Object.keys(l.confirmedPicks??{}).length
    ||plan?.draftPool?.some(p=>p._drafted));
}
export function resumeAnnualDraftWorld(world) {
  if(!hasSavedAnnualDraftConference(world.offseasonPlan))throw Error('再開する保存済みの会議がありません。');
  const p=world.offseasonPlan,l=p.draftViews?.lottery??{},d=p.draftViews?.draft??{},pool=p.draftPool;
  if(l.annualVersion===1)return world;
  const playerId=id=>{const found=pool.find(p=>String(p.id)===String(id));if(!found)throw Error('保存済み指名の候補がありません。');return found.id;};
  const teamId=id=>{const found=world.teams.find(t=>String(t.id)===String(id));if(!found)throw Error('保存済み指名の球団がありません。');return found.id;};
  const confirmed={...l.confirmedPicks,...l.round1Result};
  const nominations={...l.cpuPicks};
  if(l.myPick!=null&&(l.activeTeams??[]).some(id=>String(id)===String(world.myId))&&!l.endedTeams?.[world.myId])nominations[world.myId]=l.myPick;
  const results=[],losers=[...(l.allLotteryLosers??[])].map(teamId),remaining=[];
  for(const [tid,pid] of Object.entries(l.resolvedPicks??{}))if(pid!=null)confirmed[tid]=pid;
  if(l.lotteryResult!=null) {
    confirmed[teamId(l.lotteryResult)]=playerId(l.lotteryTarget);
    for(const tid of l.lotteryTeams??[])if(teamId(tid)!==teamId(l.lotteryResult))losers.push(teamId(tid));
  }
  const groups=new Map();
  for(const [tid,pid] of Object.entries(nominations))if(pid!=null) {const id=playerId(pid);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(teamId(tid));}
  for(const [pid,tids] of groups) {
    const winner=tids.find(tid=>confirmed[tid]!=null&&playerId(confirmed[tid])===pid);
    if(winner!=null) {if(tids.length>1)results.push({player:pid,winner,teams:tids});continue;}
    if(tids.length===1)confirmed[tids[0]]=pid;
    else remaining.push({pid,tids});
  }
  // A legacy lottery may have only its encoded conflict list. Preserve it even
  // when the announcement snapshot was not retained by that old save.
  for(const conflict of l.pendingConflicts??[]) {
    const pid=playerId(conflict.pid),tids=conflict.tids.map(teamId);
    if(Object.values(confirmed).some(id=>id!=null&&playerId(id)===pid)||remaining.some(c=>c.pid===pid))continue;
    remaining.push({pid,tids});
  }
  const winners=new Map();
  for(const [tid,pid] of Object.entries(confirmed))if(pid!=null) {
    const id=playerId(pid);if(winners.has(id)&&winners.get(id)!==teamId(tid))throw Error('旧会議の確定指名が重複しています。');winners.set(id,teamId(tid));
  }
  const nextPool=pool.map(player=>winners.has(player.id)?{...player,_drafted:true,_r1winner:winners.get(player.id)}:player);
  const phase=['announce','lottery'].includes(l.phase)?remaining.length?'lottery':losers.length?'select':'done':l.phase??'done';
  const lottery={...l,annualVersion:1,phase,conflicts:remaining,nominations,confirmedPicks:confirmed,results,
    lotteryLosers:phase==='lottery'?[...new Set(losers)]:[],
    activeTeams:phase==='select'&&losers.length?[...new Set(losers)]:(l.activeTeams??world.teams.map(t=>t.id))};
  return {...world,offseasonPlan:{...p,draftPool:nextPool,draftViews:{...p.draftViews,lottery,draft:{...d,endedTeams:d.endedTeams??l.endedTeams??{}}}}};
}
