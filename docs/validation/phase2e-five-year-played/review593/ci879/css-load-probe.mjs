// Diagnostic only: model Vite's CSS @import insertion, not an acceptance test.
// Run: node css-load-probe.mjs REPOSITORY_ROOT OUTPUT.json
// Uses a fresh ephemeral browser context; never opens a game or saved profile.
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const root=resolve(process.argv[2]??process.cwd());
const destination=resolve(process.argv[3]??'css-load-probe.json');
const {chromium,errors}=createRequire(resolve(root,'package.json'))('@playwright/test');
const css=(await readFile(resolve(root,'src/styles.css'),'utf8')).split('\n').find(s=>s.startsWith('@import '));
if(!css?.includes('fonts.googleapis.com'))throw Error('Expected the existing external CSS import');
const html='<!doctype html><html><head><meta charset="UTF-8"><title>CSS load diagnostic</title></head><body><div id="root">Diagnostic content</div><script type="module">const style=document.createElement("style");style.textContent='+JSON.stringify(css)+';document.head.append(style);document.body.dataset.moduleRan="true";</script></body></html>';
const server=createServer((_request,response)=>{response.writeHead(200,{'Content-Type':'text/html'});response.end(html);});
await new Promise((yes,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',yes);});
const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true});
const result={description:'Diagnostic causal pair, not a CI pass or a game operation',navigationTimeoutMs:30000,cssImport:css,cssImportSha256:createHash('sha256').update(css).digest('hex'),cases:[]};
try{
 for(const hold of [true,false]){
  const context=await browser.newContext();
  const page=await context.newPage();let release;
  const gate=hold?new Promise(yes=>{release=yes;}):Promise.resolve();
  const started=performance.now(),events=[];
  const mark=(event,details={})=>events.push({event,elapsedMs:performance.now()-started,...details});
  page.on('domcontentloaded',()=>mark('domcontentloaded'));
  page.on('load',()=>mark('load'));
  page.on('requestfailed',request=>mark('requestfailed',{url:request.url(),failure:request.failure()}));
  await page.route('https://fonts.googleapis.com/**',async route=>{
   mark('fonts-request-held',{hold,url:route.request().url()});
   await gate;
   mark('fonts-response-released');
   await route.fulfill({status:200,contentType:'text/css',body:'/* diagnostic empty CSS response */'});
  });
  const row={mode:hold?'held-through-original-30s-timeout':'immediate-css-response',events};result.cases.push(row);
  try{await page.goto(url,{waitUntil:'load',timeout:30000});row.goto='completed';}
  catch(error){if(!(error instanceof errors.TimeoutError))throw error;row.goto='timeout';row.error=error.message;}
  row.gotoWallMs=performance.now()-started;
  row.beforeRelease=await page.evaluate(()=>({readyState:document.readyState,moduleRan:document.body.dataset.moduleRan,rootText:document.querySelector('#root')?.textContent}));
  row.loadBeforeRelease=events.some(e=>e.event==='load');
  if(hold){mark('release-after-timeout');release();await page.waitForLoadState('load',{timeout:30000});row.afterRelease=await page.evaluate(()=>({readyState:document.readyState,moduleRan:document.body.dataset.moduleRan}));}
  await context.close();
 }
 result.causalObservation=result.cases[0].goto==='timeout'&&!result.cases[0].loadBeforeRelease&&result.cases[0].afterRelease?.readyState==='complete'&&result.cases[1].goto==='completed';
}finally{await browser.close();await new Promise(yes=>server.close(yes));await writeFile(destination,JSON.stringify(result,null,2)+'\n');}
console.log(JSON.stringify({causalObservation:result.causalObservation,cases:result.cases.map(({mode,goto,gotoWallMs,loadBeforeRelease})=>({mode,goto,gotoWallMs,loadBeforeRelease}))}));
