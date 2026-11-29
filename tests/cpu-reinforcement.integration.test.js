import {it,expect,vi} from 'vitest';
import {mkdirSync,writeFileSync} from 'node:fs';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {createFarmRng} from '../src/engine/farmSchedule';
import {createInitialTeams} from '../src/engine/bootstrapTeams';
import {growthSource,growthCommand} from '../src/engine/__tests__/fixtures/yearEndGrowth';
import {reduceOffseasonPostingRequest,offseasonPostingRequest} from '../src/engine/humanPosting';
import {reduceEconomyCommand,toAnnualState} from '../src/engine/contractEconomy';
import {cpuContractsRequest} from '../src/engine/annualCpuContracts';
import {evaluateCpuReinforcements} from '../src/engine/annualCpuReinforcement';
import {saveGame,loadGame} from '../src/engine/saveload';

it('evaluates all eleven CPU clubs through real offseason producers and cold save restore without publishing judgments',async()=>{
 const storage=new Map();
 vi.stubGlobal('localStorage',{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)});
 vi.stubGlobal('indexedDB',new IDBFactory());vi.stubGlobal('IDBKeyRange',IDBKeyRange);
 const quiet=['log','warn','error'].map(k=>vi.spyOn(console,k).mockImplementation(()=>{}));
 const random=vi.spyOn(Math,'random').mockImplementation(createFarmRng(['cpu-reinforcement',20261129]));
 try {
  const initial=createInitialTeams(),source=growthSource(initial),grown=reduceEconomyCommand(source,growthCommand(source));expect(grown.ok,grown.error).toBe(true);
  const posted=reduceOffseasonPostingRequest(grown.world,offseasonPostingRequest(grown.world));expect(posted.ok,posted.error).toBe(true);
  const settled=reduceEconomyCommand(posted.world,cpuContractsRequest(posted.world));expect(settled.ok,settled.error).toBe(true);
  const world=settled.world,before=JSON.stringify(world),state=toAnnualState(world),start=performance.now();
  random.mockImplementation(()=>{throw Error('evaluation must not draw');});
  const r=evaluateCpuReinforcements(state,{humanTeamId:world.myId}),elapsedMs=performance.now()-start;
  expect(r.ok,r.error).toBe(true);expect(r.teams).toHaveLength(11);expect(r.teams.every(t=>t.teamId!==world.myId)).toBe(true);expect(JSON.stringify(world)).toBe(before);
  random.mockRestore();
  expect((await saveGame(world,{skipCompression:true})).ok).toBe(true);const loaded=await loadGame();expect(loaded.contractEconomy).toEqual(world.contractEconomy);
  const restored=toAnnualState(loaded);restored.faPool=[...restored.faPool].reverse();
  expect(evaluateCpuReinforcements(restored,{humanTeamId:loaded.myId})).toEqual(r);
  for(const t of r.teams) {
   expect(new Set(t.roster.playerIds).size).toBe(t.roster.playerIds.length);
   expect(t.candidates.filter(c=>c.status==='available').every(c=>c.proposal.contract.termYears<=2)).toBe(true);
   expect(t.plan.proposals.every(p=>p.contract.annualSalaryManYen>=240)).toBe(true);
  }
  if(process.env.CPU_REINFORCEMENT_DIR) {
   const dir=process.env.CPU_REINFORCEMENT_DIR;mkdirSync(dir,{recursive:true});
   writeFileSync(dir+'/real11.json',JSON.stringify({seed:20261129,initialPlayers:initial.flatMap(t=>[...t.players,...t.farm]).length,
    marketSize:state.faPool.length,elapsedMs,teams:r.teams.map(t=>({...t,candidates:t.candidates.slice(0,5)}))},null,2));
  }
 }finally{random.mockRestore();quiet.forEach(s=>s.mockRestore());vi.unstubAllGlobals();}
},60000);
