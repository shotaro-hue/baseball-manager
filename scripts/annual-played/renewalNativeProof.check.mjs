// Read only an already-derived closed profile. The candidate is never saved.
import {chromium} from '@playwright/test';
import {createServer} from 'vite';
import {resolve} from 'node:path';
import {mkdir,writeFile,statfs,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {assertRenewalReadback} from './renewalReadback.js';
const [copyArg,outArg]=process.argv.slice(2),copy=resolve(copyArg),out=resolve(outArg);
// Refuse the formal run and its checkpoints even if this probe is misinvoked.
assert(copy.includes('/review593-timing/')&&copy.endsWith('/profile-copy'),'Use the retained diagnostic copy only');
await mkdir(out,{recursive:true});const disk=await statfs(out);assert(Number(disk.bavail)*Number(disk.bsize)>1024**3);
const current=Number(await readFile('/sys/fs/cgroup/memory.current','utf8'));assert(current<6*1024**3);
const vite=await createServer({server:{host:'127.0.0.1',port:5174,strictPort:true,hmr:false}});await vite.listen();let context;
try{
 context=await chromium.launchPersistentContext(copy,{headless:true});const page=await context.newPage();
 await page.route('http://127.0.0.1:5173/**',async r=>{const response=await r.fetch({url:r.request().url().replace('127.0.0.1:5173','127.0.0.1:5174')});await r.fulfill({response});});
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 await page.goto('http://127.0.0.1:5173/baseball-manager/e2e/fixtures/phase1d/index.html');await page.locator('.topbar').waitFor({timeout:120000});
 const result=await page.evaluate(async()=>{
  const sl=await import('/baseball-manager/src/engine/saveload.js'),rr=await import('/baseball-manager/src/engine/renewalDecisions.js'),checks=await import('/baseball-manager/scripts/annual-played/renewalReadback.js');
  const w=await sl.loadGame(),hash=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value))))].map(n=>n.toString(16).padStart(2,'0')).join('');
  if(w.contractEconomy.revision!==566)throw Error('Expected unchanged diagnostic r566');
  const initialHash=await hash(w),team=w.teams.find(t=>t.id===w.myId),p=[...team.players,...team.farm].find(p=>p.name==='Ｊ．ティマ');if(!p)throw Error('Expected the diagnosed unoffered player');
  const fields=x=>[x.teams,x.contractEconomy,x.seasonHistory,x.scheduleArchive,x.farmCompetition,x.gameResultsMap,x.allTeamResultsMap,x.allTeamBoxScoresMap,x.news,x.faPool,x.faYears,x.battedBallReceipt,x.lastPressDay];
  const counts=x=>{const e=x.contractEconomy,s=e.engine.spending;return{contracts:s.ledger.records.length,reservations:s.reservations.length,resolutions:s.resolvedReservations.length,transactions:e.engine.transactions.length,postingApplications:e.engine.postingApplications.length,transitionReceipts:e.cycle.transitionReceipts.length,authorizations:s.authorizations.length,oneOffCosts:s.oneOffCosts.length,teamHistory:x.teams.reduce((n,t)=>n+(t.history?.length??0),0)};};
  const expected={saveId:w.saveId,year:w.year,day:w.gameDay,teamId:w.myId,revision:w.contractEconomy.revision,playerId:p.id,salary:240,years:1,counts:counts(w),hashes:await Promise.all(fields(w).map(hash))};
  expected.invariantHash=await hash(checks.renewalInvariantValue(w,expected));
  const candidate=rr.reduceRenewalRequest(w,rr.renewalRequest(w,{type:'offer',playerId:p.id,salary:240,years:1}));if(!candidate.ok)throw Error(candidate.error);const next=candidate.world;
  const data={saveId:next.saveId,year:next.year,day:next.gameDay,myId:next.myId,phase:next.contractEconomy.clock.phase,revision:next.contractEconomy.revision,counts:counts(next),hashes:await Promise.all(fields(next).map(hash)),renewalOfferProof:checks.renewalOfferProofForWorld(next,expected),renewalInvariantHash:await hash(checks.renewalInvariantValue(next,expected,true)),load:sl.getLastLoadResult(),archive:{status:(await(await import('/baseball-manager/src/engine/battedBallReceipts.js')).readBattedBallReceipt(w.battedBallReceipt)).status}};
  checks.assertRenewalReadback(expected,data);const cold=await sl.loadGame();if(await hash(cold)!==initialHash||await hash(w)!==initialHash)throw Error('Read-only candidate changed native/input');
  return{expected,data,inputWorldSha256:initialHash,nativeRevisionAfter:cold.contractEconomy.revision,load:sl.getLastLoadResult(),inMemoryCandidateOnly:true,noSaveOrUICommitInvoked:true,originalInputUnchanged:true};
 });
 assertRenewalReadback(result.expected,result.data);await writeFile(out+'/result.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({nativeRevisionAfter:result.nativeRevisionAfter,inMemoryCandidateOnly:true,sharedProofPassed:true}));
}finally{await context?.close();await vite.close();}
