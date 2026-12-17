import {createServer} from 'vite';
import {readFile} from 'node:fs/promises';
const current=process.cwd(), baseline=process.argv[2];
if(!baseline||!process.argv[3])throw Error('baseline checkout and real fixture paths required');
const make=root=>createServer({root,configFile:false,server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'error'});
const servers=[await make(current),await make(baseline)];
try {
const {reduceStadiumInvestment,stadiumInvestmentRequest}=await servers[0].ssrLoadModule('/src/engine/annualClubCosts.js');
const staff=process.argv.includes('--staff')?await servers[0].ssrLoadModule('/src/engine/annualStaff.js'):null;
const currentPersistence=await servers[0].ssrLoadModule('/src/engine/economyPersistence.js');
const oldPersistence=await servers[1].ssrLoadModule('/src/engine/economyPersistence.js');
const world=JSON.parse(await readFile(process.argv[3],'utf8'));
const prepare=()=>staff?staff.reduceStaffRequest(world,staff.staffRequest(world,'hire-coach',{role:'batting',grade:1})):reduceStadiumInvestment(world,stadiumInvestmentRequest(world));
const r=prepare();
if(!r.ok)throw Error(r.error);
const timed=fn=>{const start=performance.now();fn();return performance.now()-start;};
const scenarios={main:()=>oldPersistence.validateEconomySave(r.world),head:()=>currentPersistence.validateEconomySave(r.world),prepare:()=>{const x=prepare();if(!x.ok)throw Error(x.error);}};
for(const fn of Object.values(scenarios))fn();
const samples={main:[],head:[],prepare:[]};for(let i=0;i<3;i++)for(const key of i%2?['head','main','prepare']:['main','head','prepare'])samples[key].push(timed(scenarios[key]));
const median=a=>[...a].sort((a,b)=>a-b)[1];
console.log(JSON.stringify({scenario:staff?'staff':'stadium',seed:20261129,myId:world.myId,samplesMs:samples,medianMs:Object.fromEntries(Object.entries(samples).map(([k,v])=>[k,median(v)])),maxRSSKiB:process.resourceUsage().maxRSS}));
}finally{for(const s of servers)await s.close();}
