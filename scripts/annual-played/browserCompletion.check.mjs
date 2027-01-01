// Synthetic DOM only: no game data, fixture save or network service is used.
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readBrowserCompletion} from './browserCompletion.js';
const browser=await chromium.launch({headless:true});const page=await browser.newPage();let checks=0;
try{
 await page.route('**/src/engine/saveload.js',r=>r.fulfill({contentType:'text/javascript',body:'export const getSaveQueueSnapshot=()=>globalThis.__queue;'}));
 await page.route('**/observer.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html>'}));
 await page.goto('http://127.0.0.1:5173/observer.html');
 const saved='<p role="status">提示を保存しました。回答待ちです。</p>',back='<button>← 選手一覧に戻る</button>';
 for(const [html,operation,result,busy=false,queue={isSaving:false,hasQueuedSave:false}] of [
  [saved+back,'renewal-offer',true],[back,'renewal-offer',false],
  [saved+back+'<p role="status">保存・反映を確認しています</p>','renewal-offer',false,true],
  [saved+back+'<section role="region" aria-label="提示条件の最終確認">確認</section>','renewal-offer',false],
  ['<p hidden role="status">提示を保存しました。回答待ちです。</p>'+back,'renewal-offer',false],
  [saved+'<button disabled>← 選手一覧に戻る</button>','renewal-offer',false],
  ['<button>ホームに戻る</button>','regularSeason',true],['<button>ホームへ戻る</button>','regularSeason',true],
  ['<button disabled>ホームに戻る</button>','regularSeason',false],
  ['<button>ホームに戻る</button><p role="status">計算中</p>','regularSeason',true,true],
  ['<button>ホームに戻る</button>','unknown',false],
  [saved+back,'renewal-offer',true,false,{isSaving:true,hasQueuedSave:false}],
 ]){
  await page.setContent('<!doctype html>'+html);await page.evaluate(q=>globalThis.__queue=q,queue);
  const value=await page.evaluate(readBrowserCompletion,{operation,actionId:8});
  assert.equal(value.resultVisible,result,html);assert.equal(value.busy,busy,html);assert.deepEqual(value.queue,queue);assert.equal(value.actionId,8);checks++;
 }
 console.log(JSON.stringify({checks,syntheticDOMOnly:true}));
}finally{await browser.close();}
