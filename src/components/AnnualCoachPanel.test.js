import React from 'react';
import {act,create} from 'react-test-renderer';
import {afterEach,expect,it,vi} from 'vitest';
import {AnnualCoachPanel} from './AnnualCoachPanel';
let view;
afterEach(()=>{if(view)act(()=>view.unmount());view=null;});
const text=n=>typeof n==='string'?n:(n?.children??[]).map(text).join('');
const button=label=>view.root.findAllByType('button').find(n=>text(n)===label);
const setup=()=>{const gs={saveId:'save',year:2026,contractEconomy:{epoch:0,revision:0},getProgressSessionToken:()=>0,
 coachManagement:{season:2026,issue:null,row:{remainingManYen:10000},contracts:[],expiring:[]},manageCoach:vi.fn(()=>Promise.resolve({ok:true}))};
 act(()=>{view=create(React.createElement(AnnualCoachPanel,{gs}));});return gs;};
it('shows annual prices and cancels without a transaction; blocks retained stale confirmation',async()=>{
 const gs=setup();expect(text(view.root)).toContain('800万円');expect(text(view.root)).toContain('毎年の更新操作');
 act(()=>button('採用内容を確認').props.onClick());act(()=>button('コーチの確認を閉じる').props.onClick());expect(gs.manageCoach).not.toHaveBeenCalled();
 act(()=>button('採用内容を確認').props.onClick());const old=button('この内容でコーチ契約を確定').props.onClick;
 act(()=>view.update(React.createElement(AnnualCoachPanel,{gs:{...gs,contractEconomy:{...gs.contractEconomy,revision:1}}})));
 await act(async()=>old());expect(gs.manageCoach).not.toHaveBeenCalled();expect(text(view.root)).toContain('状態が変更');
});
it('holds duplicate clicks, displays failure and allows a fresh retry',async()=>{
 const gs=setup();let resolve;gs.manageCoach.mockImplementationOnce(()=>new Promise(r=>{resolve=r;}));
 act(()=>button('採用内容を確認').props.onClick());const commit=button('この内容でコーチ契約を確定').props.onClick;
 await act(async()=>{commit();commit();});expect(gs.manageCoach).toHaveBeenCalledTimes(1);expect(button('この内容でコーチ契約を確定').props.disabled).toBe(true);
 await act(async()=>resolve({ok:false,error:'予算不足で契約できません'}));expect(text(view.root)).toContain('予算不足で契約できません');
 act(()=>button('採用内容を確認').props.onClick());await act(async()=>button('この内容でコーチ契約を確定').props.onClick());
 expect(gs.manageCoach).toHaveBeenCalledTimes(2);expect(text(view.root)).toContain('コーチ契約を保存しました');
});
it('requires an explicit renewal and sends the prior contract identity for the target year',async()=>{
 const gs=setup();gs.coachManagement={...gs.coachManagement,season:2027,expiring:[{id:'prior-contract',role:'batting',coach:{typeName:'打撃コーチ',name:'前年コーチ',grade:2}}]};
 act(()=>view.update(React.createElement(AnnualCoachPanel,{gs})));
 expect(gs.manageCoach).not.toHaveBeenCalled();act(()=>button('更新内容を確認').props.onClick());
 expect(text(view.root)).toContain('1,200万円');await act(async()=>button('この内容でコーチ契約を確定').props.onClick());
 expect(gs.manageCoach).toHaveBeenCalledWith('renew-coach',{role:'batting',grade:2,sourceId:'prior-contract'});
});
