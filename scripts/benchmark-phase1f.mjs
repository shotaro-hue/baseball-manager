// Same real generated inputs in isolated Vite contexts; Node only, not iPhone.
import {createServer} from 'vite';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const baseline=process.argv[2],out=process.argv[3];if(!baseline||!out)throw Error('baseline checkout and result path required');
// A single calculation from an earned, validated browser world. This never
// publishes a save or substitutes for the browser annual acceptance.
const cpuWorldIndex=process.argv.indexOf('--cpu-world'),turnWorldIndex=process.argv.indexOf('--offseason-turn-world');
if(cpuWorldIndex>=0||turnWorldIndex>=0){
 if(cpuWorldIndex>=0&&turnWorldIndex>=0)throw Error('choose one calculation');
 const isTurn=turnWorldIndex>=0,source=await readFile(process.argv[(isTurn?turnWorldIndex:cpuWorldIndex)+1],'utf8');
 const context=await createServer({root:baseline,configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null},
  plugins:[{name:'no-benchmark-listener',configureServer(server){server.ws.listen=()=>{};}}]});
 try{
  const {cpuContractsRequest}=await context.ssrLoadModule('/src/engine/annualCpuContracts.js');
  const {reduceEconomyCommandAsync}=await context.ssrLoadModule('/src/engine/contractEconomy.js');
  const {advanceOffseasonTurn,offseasonTurnRequest}=await context.ssrLoadModule('/src/engine/economyDecisions.js');
  const {validateEconomySave}=await context.ssrLoadModule('/src/engine/economyPersistence.js');
  const world=JSON.parse(source);if(validateEconomySave(world)!=='annual')throw Error('invalid source world');
  const sourceJson=JSON.stringify(world),started=performance.now(),result=isTurn?advanceOffseasonTurn(world,offseasonTurnRequest(world)):await reduceEconomyCommandAsync(world,cpuContractsRequest(world)),computeMs=performance.now()-started;
  if(!result.ok)throw Error(result.error);
  if(JSON.stringify(world)!==sourceJson)throw Error('input mutated');
  if(validateEconomySave(result.world)!=='annual')throw Error('invalid result world');
  const json=JSON.stringify(result.world),before=world.contractEconomy.engine,after=result.world.contractEconomy.engine;
  const record={root:baseline,operation:isTurn?'offseason-turn':'cpu-contracts',node:process.version,sourceSha256:createHash('sha256').update(source).digest('hex'),
   computeMs,sourceRevision:world.contractEconomy.revision,decisions:world.contractEconomy.decisions.length,
   resultRevision:result.world.contractEconomy.revision,
   ...(isTurn?{sourceTurn:world.contractEconomy.clock.offseasonTurn,resultTurn:result.world.contractEconomy.clock.offseasonTurn,decisionStatuses:result.world.contractEconomy.decisions.reduce((a,d)=>(a[d.status]=(a[d.status]??0)+1,a),{})}:{rows:after.transactions.at(-1).cpuContracts.rows.length}),
   addedRecords:after.spending.ledger.records.length-before.spending.ledger.records.length,
   addedTransactions:after.transactions.length-before.transactions.length,bytes:Buffer.byteLength(json),
   resultSha256:createHash('sha256').update(json).digest('hex'),memory:process.memoryUsage(),maxRSSKiB:process.resourceUsage().maxRSS};
  await writeFile(out,JSON.stringify(record,null,2));console.log(JSON.stringify(record));
 }finally{await context.close();}
 process.exit(0);
}
const instrument=process.argv.includes('--counts');
const counters={};globalThis.__phase1fBench=counters;
const make=root=>{counters[root]={};const count=key=>`globalThis.__phase1fBench[${JSON.stringify(root)}][${JSON.stringify(key)}]=(globalThis.__phase1fBench[${JSON.stringify(root)}][${JSON.stringify(key)}]??0)+1;`;
 return createServer({root,configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent',plugins:instrument?[{name:'validation-call-counts',transform(code,id){
  if(id.endsWith('/contractCalendar.js'))return code.replace('function parseContractDate(value) {','function parseContractDate(value) {'+count('parseCalls')).replace("  const [year, month, day]",count('dateComputations')+"  const [year, month, day]");
  if(id.endsWith('/contractLedger.js'))return code.replace('function rowsFor(view) {','function rowsFor(view) {'+count('rowsFor')).replace('function viewsFor(ledger) {','function viewsFor(ledger) {'+count('viewsFor'));
 }}]:[]});};
const contexts=await Promise.all([make(baseline),make(process.cwd())]);
try {
 const {initialWorld}=await contexts[0].ssrLoadModule('/scripts/annual-played/path.js');
 const w=initialWorld(20261129,{preseason:true});
 const ledger=w.contractEconomy.engine.spending.ledger;
 // Two seven-year-separated cohorts: synthetic 14-year liability history based
 // on real generated terms. Do not count this as 14 years of played seasons.
 const history={...structuredClone(ledger),records:Array.from({length:2},(_,block)=>structuredClone(ledger.records).map(r=>{
   const shift=7*block;for(const key of ['signedSeason','startSeason','endSeason'])r.contract[key]+=shift;
   r.contract.contractId=JSON.stringify(['bench',block,r.contract.contractId]);r.actionId=JSON.stringify(['bench',block,r.actionId]);
   r.effectiveDate=String(Number(r.effectiveDate.slice(0,4))+shift)+r.effectiveDate.slice(4);return r;
 })).flat()};
 const scenarios=[];
 for(const context of contexts){const l=await context.ssrLoadModule('/src/engine/contractLedger.js');const p=await context.ssrLoadModule('/src/engine/economyPersistence.js');
 scenarios.push({liabilities:()=>l.contractLiabilityRows(history),saveValidation:()=>p.validateEconomySave(structuredClone(w))});}
 const result={baseline,instrument,seed:20261129,node:process.version,realRecords:ledger.records.length,historyRecords:history.records.length,logicalWorldBytes:Buffer.byteLength(JSON.stringify(w)),scenarios:{}};
 for(const name of Object.keys(scenarios[0])){
 const expected=scenarios[0][name]();if(!isDeepStrictEqual(expected,scenarios[1][name]()))throw Error('output mismatch '+name);
 counters[baseline]={};counters[process.cwd()]={};const samples=[[],[]];for(let i=0;i<6;i++)for(const index of i%2?[1,0]:[0,1]){
 const t=performance.now();const actual=scenarios[index][name]();const elapsed=performance.now()-t;
 if(!isDeepStrictEqual(expected,actual))throw Error('non-repeatable output');if(i)samples[index].push(elapsed);
 }
 result.scenarios[name]={samplesMs:samples,medianMs:samples.map(a=>[...a].sort((a,b)=>a-b)[2]),callCounts:structuredClone(counters)};
 }
 result.maxRSSKiB=process.resourceUsage().maxRSS;result.heapUsedBytes=process.memoryUsage().heapUsed;
 await writeFile(out,JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{for(const c of contexts)await c.close();delete globalThis.__phase1fBench;}
