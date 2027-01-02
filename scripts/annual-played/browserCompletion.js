// Read-only UI/save-queue observation. This function is serialized into the page.
export async function readBrowserCompletion({operation,actionId=null}){
     const q=(await import('/baseball-manager/src/engine/saveload.js')).getSaveQueueSnapshot();
     const visible=x=>{const r=x.getBoundingClientRect(),v=getComputedStyle(x).visibility;return r.width>0&&r.height>0&&v!=='hidden'&&v!=='collapse';};
     const statuses=[...document.querySelectorAll('[role="status"]')].filter(x=>!['postseason','retirements','posting-denial','renewal-offer'].includes(operation)||visible(x)).map(x=>x.textContent.slice(0,140));
     const buttons=[...document.querySelectorAll('button')].filter(visible);
     const retirementReady=operation==='retirements'&&![...document.querySelectorAll('[role="dialog"]')].some(visible)&&!statuses.some(x=>x.includes('保存結果を確認しています'))&&buttons.some(x=>!x.disabled&&(x.getAttribute('aria-label')??x.textContent.trim())==='年度末成長・要求年俸を確認する');
     const postingDenialReady=operation==='posting-denial'&&![...document.querySelectorAll('[role="dialog"]')].some(visible)&&!statuses.some(x=>x.includes('保存・反映を確認しています'))&&buttons.some(x=>!x.disabled&&(x.getAttribute('aria-label')??x.textContent.trim())==='要対応');
     const renewalOfferReady=operation==='renewal-offer'&&![...document.querySelectorAll('[role="dialog"], [role="region"][aria-label="提示条件の最終確認"]')].some(visible)&&statuses.some(x=>x.trim()==='提示を保存しました。回答待ちです。')&&!statuses.some(x=>x.includes('保存・反映を確認しています'))&&buttons.some(x=>!x.disabled&&(x.getAttribute('aria-label')??x.textContent.trim())==='← 選手一覧に戻る');
     const resultVisible=operation==='renewal-offer'?renewalOfferReady:operation==='posting-denial'?postingDenialReady:operation==='retirements'?retirementReady:operation==='postseason'?statuses.some(x=>x.includes('正式保存済み'))&&!statuses.some(x=>x.includes('正式保存を確認しています'))&&buttons.some(x=>!x.disabled&&['次の1試合を進める','引退・シーズン終了後の手続きへ'].includes(x.getAttribute('aria-label')??x.textContent.trim())):operation==='regularSeason'&&buttons.some(x=>!x.disabled&&['ホームへ戻る','ホームに戻る'].includes(x.getAttribute('aria-label')??x.textContent.trim()));
     const busy=statuses.some(x=>/保存・反映を確認しています|保存結果を確認しています|正式保存を確認しています|計算中|処理中|保存中/.test(x))||[...document.querySelectorAll('[aria-busy="true"], [role="progressbar"]')].some(visible);
     return {actionId,busy,sampledAt:new Date().toISOString(),queue:{isSaving:q.isSaving,hasQueuedSave:q.hasQueuedSave},statuses,resultVisible};
    }
