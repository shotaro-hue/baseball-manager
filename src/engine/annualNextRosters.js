import { contractEmploymentAt } from './contractLedger';
import { ownedPlayers, isIkuseiPlayer } from './renewalRules';
import { evaluateRosterCapacity } from './rosterCapacity';
const order = (a,b) => JSON.stringify(a)<JSON.stringify(b)?-1:JSON.stringify(a)>JSON.stringify(b)?1:0;
const sortIds = ids => [...new Set(ids)].sort(order);

// Only official future employment and binding rookie reservations are strength.
// Assignment-only rookies and unanswered renewal/FA offers remain uncertain;
// their slots, money and guarantees are still charged by the common quote.
export function nextAnnualRosters(state) {
  const people = new Map(state.teams.flatMap(ownedPlayers).map(p=>[p.id,p]));
  for(const p of state.draftContext.draftPool) if(!people.has(p.id)) people.set(p.id,p);
  for(const h of state.acquisitions??[]) if(!h.joinedDate) people.set(h.player.id,h.player);
  for(const h of state.faPersonnelMoves??[]) if(!h.joinedDate) people.set(h.player.id,h.player);
  const employed = contractEmploymentAt(state.spending.ledger,`${state.season+1}-02-01`);
  return state.teams.map(t=>{
    const future=new Map();
    const add=(p,registrationType,active=false)=>{
      if(!p)throw Error('来季契約の選手情報が見つかりません。');
      const development=registrationType===undefined?isIkuseiPlayer(p):registrationType==='development';
      future.set(p.id,{...p,isFA:false,isIkusei:development,育成:development,_nextActive:active&&!development});
    };
    for(const e of employed.filter(e=>e.teamId===t.id))add(people.get(e.contract.playerId),e.registrationType,t.players.some(p=>p.id===e.contract.playerId));
    for(const h of state.spending.reservations.filter(h=>h.kind==='rookie'&&h.proposal.teamId===t.id)) {
      const c=h.proposal.contract;
      if(c.startSeason<=state.season+1&&c.endSeason>=state.season+1&&!future.has(c.playerId))add(people.get(c.playerId),c.registrationType);
    }
    const all=[...future.values()].sort((a,b)=>order(a.id,b.id));
    const capacity=evaluateRosterCapacity(t,{...state.draftContext,teams:state.teams});
    const uncertain=sortIds([...ownedPlayers(t),...capacity.acceptedPicks,...capacity.acceptedDevelopmentPicks,
      ...state.spending.reservations.filter(h=>h.proposal.teamId===t.id).map(h=>({id:h.proposal.contract.playerId}))]
      .filter(p=>!future.has(p.id)).map(p=>p.id));
    const reserved=sortIds([...capacity.acceptedPicks.map(p=>p.id),...state.spending.reservations
      .filter(h=>h.proposal.teamId===t.id&&(h.proposal.contract.registrationType??(isIkuseiPlayer(people.get(h.proposal.contract.playerId))?'development':'controlled'))==='controlled')
      .map(h=>h.proposal.contract.playerId)].filter(id=>!future.has(id)));
    return {...t,players:all.filter(p=>p._nextActive),farm:all.filter(p=>!p._nextActive),
      nextRoster:{playerIds:all.map(p=>p.id),controlledCount:all.filter(p=>!isIkuseiPlayer(p)).length,
        developmentCount:all.filter(isIkuseiPlayer).length,uncertainPlayerIds:uncertain,reservedControlledPlayerIds:reserved}};
  });
}
