import React, { useState } from 'react';
import { act, create } from 'react-test-renderer';
import { expect, it } from 'vitest';
import AnnualRookieContracts from './AnnualRookieContracts';
import { rookieFixture } from '../engine/__tests__/fixtures/rookieWorld';
import { annualDraftRequest, reduceAnnualDraftRequest } from '../engine/annualDraft';

const text=n=>typeof n==='string'?n:(n.children??[]).map(text).join('');
it('keeps the human rookie confirmation while CPU contracts update the canonical world',async()=>{
  let view;
  function Harness(){
    const [world,setWorld]=useState(rookieFixture);
    const os={handleAnnualDraft:async action=>{
      const r=reduceAnnualDraftRequest(world,annualDraftRequest(world,action));
      if(r.ok)setWorld(r.world);return r;
    }};
    return React.createElement(AnnualRookieContracts,{gs:world,os});
  }
  act(()=>{view=create(React.createElement(Harness));});
  const button=label=>view.root.findAllByType('button').find(n=>text(n)===label);
  act(()=>button('育成新人の留保条件を確認').props.onClick());
  expect(text(view.root.findByProps({'aria-label':'新人契約の最終確認'}))).toContain('育成新人');
  await act(async()=>{await button('CPU新人の契約を処理する').props.onClick();});
  expect(text(view.root.findByProps({'aria-label':'新人契約の最終確認'}))).toContain('育成新人');
  expect(button('この条件を留保する').props.disabled).toBe(false);
  expect(button('CPU新人の契約を処理する')).toBeUndefined();
  act(()=>view.unmount());
});
it('retains natural refusal, lottery and ended-team history in the final review',async()=>{
  const {DraftReviewScreen}=await import('./Draft');
  const w=rookieFixture();w.offseasonPlan.draftResult.drafted.development='refused';
  w.offseasonPlan.draftViews={lottery:{results:[{player:'rookie',winner:0,teams:[0,1]}]},
    draft:{log:[{team:0,player:'development',round:2,refused:true}],endedTeams:{0:'manual'}}};
  let view;act(()=>{view=create(React.createElement(DraftReviewScreen,{gs:w,os:{},teams:w.teams,myId:w.myId,year:w.year,pool:w.offseasonPlan.draftResult.pool,drafted:w.offseasonPlan.draftResult.drafted}));});
  expect(text(view.root)).toContain('指名時の入団拒否');expect(text(view.root)).toContain('育成新人');
  expect(text(view.root)).toContain('球団0が当選');expect(text(view.root)).toContain('選択終了');
  act(()=>view.unmount());
});
it('shows annual salary, registration and single-year terms before nomination',async()=>{
  const {default:DraftCandidates}=await import('./DraftCandidates');
  const {draftFixture}=await import('../engine/__tests__/fixtures/annualDraftWorld');
  let w=draftFixture();w=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'prepare'})).world;
  let view;act(()=>{view=create(React.createElement(DraftCandidates,{pool:w.offseasonPlan.draftPool,session:w.offseasonPlan.draftEvaluation,savedState:{selected:'rookie'},annualYear:2026,canPick:true}));});
  expect(text(view.root)).toContain('年俸 600万円');expect(text(view.root)).toContain('保証付き単年');expect(text(view.root)).toContain('2027年2月1日');expect(text(view.root)).toContain('合算');
  act(()=>view.unmount());
});
it('shows the formal post-reservation balance including annual staff costs',async()=>{
  const {fromAnnualState,toAnnualState}=await import('../engine/contractEconomy');
  let w=rookieFixture();w.contractEconomy.staffContracts=[{id:'staff-budget',teamId:0,role:'coach',season:2027,annualSalaryManYen:1000}];
  w=fromAnnualState(w,toAnnualState(w));let view;
  act(()=>{view=create(React.createElement(AnnualRookieContracts,{gs:w,os:{}}));});
  const button=view.root.findAllByType('button').find(n=>text(n)==='支配下新人の留保条件を確認');
  act(()=>button.props.onClick());
  expect(text(view.root.findByProps({'aria-label':'新人契約の最終確認'}))).toContain('4.84億円');
  act(()=>view.unmount());
});
