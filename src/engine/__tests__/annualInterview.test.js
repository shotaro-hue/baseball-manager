import {expect,it} from 'vitest';
import {economyFixture,freezeEconomy} from './fixtures/economyWorld';
import {annualInterviewRequest,reduceAnnualInterview} from '../annualInterview';
import {validateEconomySave} from '../economyPersistence';
const option={text:'一戦ずつ',popMod:2,moraleMod:4};
const fixture=()=>({...economyFixture(),news:[{id:'one',type:'interview',options:[option]}]});
it('preserves the source and stored economics, scopes news and replays after article pruning',()=>{
 const w=fixture(),r=annualInterviewRequest(w,'one',option);freezeEconomy(w);const result=reduceAnnualInterview(w,r);
 expect(result.ok,result.error).toBe(true);expect(result.dirtyScopes).toEqual(['news']);
 expect(result.world.news[0].answered).toBe(true);expect(result.world.contractEconomy.engine.spending).toEqual(w.contractEconomy.engine.spending);
 expect(validateEconomySave(result.world)).toBe('annual');
 expect(reduceAnnualInterview({...result.world,news:[]},r)).toMatchObject({ok:true,replayed:true});
 expect(reduceAnnualInterview(result.world,{...r,option:{...option,moraleMod:5}})).toMatchObject({ok:false});
});
it('refuses stale, different-club, forged choice and already answered requests without effect',()=>{
 const w=fixture(),r=annualInterviewRequest(w,'one',option);
 for(const bad of [{...r,baseRevision:1},{...r,teamId:1},{...r,epoch:'other'},{...r,option:{...option,popMod:100}},{...r,option:{...option,extra:true}}])expect(reduceAnnualInterview(w,bad)).toMatchObject({ok:false,world:w});
 const answered={...w,news:[{...w.news[0],answered:true}]};expect(reduceAnnualInterview(answered,r)).toMatchObject({ok:false,world:answered});
});
