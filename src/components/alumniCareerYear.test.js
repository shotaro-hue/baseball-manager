import React from 'react';
import {act,create} from 'react-test-renderer';
import {afterEach,expect,it,vi} from 'vitest';
import {AlumniTab} from './tabs/AlumniTab';
const {loadLog}=vi.hoisted(()=>({loadLog:vi.fn()}));
vi.mock('../engine/saveload',()=>({loadPlayerCareerLogById:loadLog}));
vi.mock('recharts',()=>({ResponsiveContainer:({children})=>children,LineChart:({children})=>children,
 Line:()=>null,XAxis:()=>null,YAxis:()=>null,Tooltip:()=>null,CartesianGrid:()=>null}));
const text=n=>typeof n==='string'||typeof n==='number'?String(n):(n.children??[]).map(text).join('');
let view;
afterEach(()=>{act(()=>view?.unmount());view=null;vi.clearAllMocks();});
const ps={PA:1,AB:1,IP:10.33,BF:36,Kp:9,SV:3};
const player=exitYear=>({id:'posting-pitcher',name:'Ｄ．ヘルナンデス',pos:'投手',isPitcher:true,age:29,
 exitYear,exitReason:'ポスティング',stats:{IP:101.68,BF:430,Kp:91},playoffStats:ps,recentCareerLog:[]});
const entry=year=>({year,teamId:6,teamName:'福岡ソフトバンクホークス',stats:{IP:40,BF:160},playoffStats:{IP:0,BF:0}});
async function open(p,log) {
 loadLog.mockResolvedValue(structuredClone(log));
 await act(async()=>{view=create(React.createElement(AlumniTab,{myTeam:{id:6,name:'福岡ソフトバンクホークス',history:[p]},year:2027,saveId:'alumni-year-test'}));});
 await act(async()=>{view.root.findAllByType('button').find(b=>text(b).includes(p.name)).props.onClick();});
 await act(async()=>{await vi.waitFor(()=>expect(loadLog).toHaveBeenCalled());});
 await act(async()=>{view.root.findAllByType('button').find(b=>text(b)==='ポスト').props.onClick();});
 return view.root.findAllByType('table').map(t=>t.findAllByType('tr').map(r=>r.findAllByType('td')[0]).filter(Boolean).map(text).filter(s=>/^\d{4}$/.test(s)));
}
it('attributes a departed snapshot PS to its exit year after the calendar advances',async()=>{
 const p=player(2026),before=structuredClone(p);
 expect(await open(p,[2023,2024,2025].map(entry))).toEqual([['2026'],['2026']]);
 expect(p).toEqual(before);
});
it('does not append a duplicate current-year PS row when the exit season is already stored',async()=>{
 const p=player(2026),saved={...entry(2026),playoffStats:ps};
 expect(await open(p,[entry(2025),saved])).toEqual([['2026'],['2026']]);
});
it.each([undefined,null,0])('retains the legacy year fallback without a valid recorded exit year: %s',async exitYear=>{
 expect(await open(player(exitYear),[entry(2025)])).toEqual([['2027'],['2027']]);
});
