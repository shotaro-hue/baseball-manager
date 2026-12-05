import React from 'react';
import { act, create } from 'react-test-renderer';
import { afterEach, expect, it, vi } from 'vitest';
import { AnnualFaCompensationPanel } from './AnnualFaCompensationPanel';
import { preparedHumanCompensationWorld } from '../engine/__tests__/fixtures/faCompensationWorld';
import * as engine from '../engine/annualFaCompensation';
let view;
afterEach(()=>{if(view)act(()=>view.unmount());view=null;vi.restoreAllMocks();});
const label=n=>n.props.children;
const button=(root,name)=>root.findAllByType('button').find(n=>label(n)===name);
const picker=i=>view.root.findAllByType('section').find(n=>n.props['aria-label']===`competing-free-${i}の人的補償候補`);
it.each(['capacity','budget'])('shows combined rejection before confirmation and recovers on deselection (%s)',kind=>{
 const world=preparedHumanCompensationWorld(kind),evaluate=vi.spyOn(engine,'faPersonnelCandidates');
 act(()=>{view=create(React.createElement(AnnualFaCompensationPanel,{gs:world,os:{}}));});
 expect(evaluate).toHaveBeenCalledTimes(2);
 act(()=>button(picker(0),'1-28を指名案に選ぶ').props.onClick());
 expect(button(picker(1),'1-28を指名案に選ぶ').props.disabled).toBe(true);
 act(()=>button(picker(1),'1-29を指名案に選ぶ').props.onClick());
 expect(view.root.findAll(n=>n.props.role==='alert').some(n=>JSON.stringify(n.children).includes('合算審査'))).toBe(true);
 expect(button(view.root,'人的補償の指名を確認する').props.disabled).toBe(true);
 act(()=>button(picker(0),'指名案を解除する').props.onClick());
 expect(view.root.findAll(n=>n.props.role==='alert')).toHaveLength(0);
 expect(button(picker(1),'1-28を指名案に選ぶ').props.disabled).toBe(false);
 expect(evaluate).toHaveBeenCalledTimes(2); // no full candidate sweep on clicks
});
it('allows a single-ineligible player to form a legitimate combined-income proposal',()=>{
 const world=preparedHumanCompensationWorld('profit');
 act(()=>{view=create(React.createElement(AnnualFaCompensationPanel,{gs:world,os:{}}));});
 expect(button(picker(1),'1-29を指名案に選ぶ').props.disabled).toBe(false);
 act(()=>button(picker(1),'1-29を指名案に選ぶ').props.onClick());
 expect(button(view.root,'人的補償の指名を確認する').props.disabled).toBe(true);
 act(()=>button(picker(0),'1-28を指名案に選ぶ').props.onClick());
 expect(button(view.root,'人的補償の指名を確認する').props.disabled).toBe(false);
});
it('exposes pending evidence when an abnormal old save cannot pass validation',()=>{
 const world=preparedHumanCompensationWorld();world.year=2028;
 act(()=>{view=create(React.createElement(AnnualFaCompensationPanel,{gs:world,os:{}}));});
 const text=view.root.find(n=>n.props.role==='alert').children.join('');
 expect(text).toContain('未精算2件');expect(text).toContain('bid0');expect(view.root.findAllByType('button')).toHaveLength(0);
});

it('preserves human draft input when CPU progress acknowledges an unchanged world',async()=>{
 const world=preparedHumanCompensationWorld(),os={handleFaCompensation:vi.fn(async()=>({ok:true,replayed:true,blockers:[]}))};
 act(()=>{view=create(React.createElement(AnnualFaCompensationPanel,{gs:world,os}));});
 act(()=>button(picker(0),'1-28を指名案に選ぶ').props.onClick());
 await act(async()=>{await button(view.root,'補償工程を進める（CPU判断・精算）').props.onClick();});
 expect(button(picker(0),'指名案を解除する')).toBeTruthy();expect(os.handleFaCompensation).toHaveBeenCalledWith({type:'process-cpu'});
});
