// Isolated comparison of one existing real final-game fixture, not a year run.
import { createServer } from '/workspace/baseball-manager/node_modules/vite/dist/node/index.js';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const [root,output]=process.argv.slice(2);
const source=await readFile('/workspace/pr587-evidence/final.json','utf8');
const sha=s=>createHash('sha256').update(s).digest('hex');
assert.equal(sha(source),'d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9');
const vite=await createServer({root,configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,watch:null},logLevel:'error',plugins:[{name:'no-observer-listener',configureServer(s){s.ws.listen=()=>{};}}]});
const realNow=Date.now;Date.now=()=>1800000000000;
try{
 const {produceAnnualGames,annualGameRequest}=await vite.ssrLoadModule('/src/engine/annualGameProgress.js');
 const {fingerprintWorld}=await vite.ssrLoadModule('/scripts/annual-played/worldComparison.js');
 const {annualGameEvidenceProof}=await vite.ssrLoadModule('/src/engine/annualGameEvidence.js');
 const {seeded}=await vite.ssrLoadModule('/scripts/annual-played/path.js');
 let w=JSON.parse(source);
 const out={root,head:execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),sourceSha256:sha(source),fixedObservationDateNow:1800000000000,stages:[]};
 for(const label of ['final-regular','first-postseason']){
  const before=JSON.stringify(w);
  const r=seeded(20261129,`reintegration-${label}`,()=>produceAnnualGames({snapshot:w,request:annualGameRequest(w,1),archiveRunId:`reintegration-${label}`}));
  assert.equal(JSON.stringify(w),before,'source world must not mutate');w=r.nextState;
  const item={label,day:w.gameDay,revision:w.contractEconomy.revision,phase:w.contractEconomy.clock.phase,fullCandidateSha256:sha(JSON.stringify(r)),worldSha256:sha(JSON.stringify(w)),proof:annualGameEvidenceProof({teams:w.teams,history:w.allTeamResultsMap,seasonHistory:w.seasonHistory,economy:w.contractEconomy}),fingerprint:fingerprintWorld(w)};
  out.stages.push(item);console.log(label,item.day,item.revision,item.fullCandidateSha256);
  assert.equal(w.gameDay,144);
  assert(w.teams.every(t=>t.wins+t.losses+t.draws===143));
 }
 await writeFile(output,JSON.stringify(out,null,2)+'\n');
}finally{Date.now=realNow;await vite.close();}
