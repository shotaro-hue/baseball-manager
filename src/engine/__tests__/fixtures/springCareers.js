import { readySpringFixture } from './springWorld';
import { reduceEconomyCommand } from '../../contractEconomy';
import { createSeasonContract } from '../../seasonContract';

export function transact(world, transaction) {
  const r=reduceEconomyCommand(world,{saveId:world.saveId,epoch:world.contractEconomy.epoch,
    baseRevision:world.contractEconomy.revision,transaction});
  if(!r.ok)throw Error(r.error);return r.world;
}
export function departedSpring({kind='fa',destination=0,development=false,extra={}}={}) {
  let world=readySpringFixture({playerOverrides:{'v-0':{contractYearsLeft:kind==='dismissal'?3:1,daysOnActiveRoster:1080,
    serviceYears:8,ikuseiYears:development?2:0,isIkusei:development,育成:development,...extra}}});
  const player=world.teams[0].players[0];
  world=transact(world,{id:'career-exit',type:kind==='fa'?'declare-fa':'enter-market',teamId:0,
    playerId:player.id,contractId:player.contractId,...(kind==='fa'?{kind:'domestic-fa'}:{reason:kind==='dismissal'?'release':'expiry'})});
  if(destination!==null)world=signSpringMarket(world,player.id,destination,development);
  return world;
}
export function signSpringMarket(world,playerId,teamId,development=false) {
  const player=world.faPool.find(p=>p.id===playerId),id=`career-bid-${playerId}`;
  const proposal={id,type:'sign',teamId,offeredDate:world.contractEconomy.clock.date,effectiveDate:`${world.year+1}-02-01`,marketEntry:player.marketEntry,
    contract:createSeasonContract({contractId:`career-new-${playerId}`,playerId,signedSeason:world.year,agreementPhase:'offseason',
      purpose:'acquisition',termYears:development?1:3,annualSalaryManYen:1000,registrationType:development?'development':'controlled',guaranteed:true})};
  world=transact(world,{id:`offer-${id}`,type:'offer-fa',proposal});
  world=transact(world,{id:`accept-${id}`,type:'accept-fa',proposalId:id});
  if(world.contractEconomy.engine.spending.faCompensations?.some(c=>c.proposalId===id&&c.resolution==='pending'))
    world=transact(world,{id:`cash-${id}`,type:'settle-fa-compensation',proposalId:id,teamId:0,method:'cash-only'});
  return world;
}
export const findSpringPlayer=(w,id='v-0')=>[...w.teams.flatMap(t=>[...t.players,...t.farm]),...w.faPool].find(p=>p.id===id);
