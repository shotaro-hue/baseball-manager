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

import {annualPressRequest,reduceAnnualPress} from '../annualInterview';
import {pickQuestion} from '../pressConference';
export const pressWorld=()=>{const w=economyFixture();w.gameDay=27;w.schedule[27]=w.schedule[1];w.lastPressDay=0;w.pressEvent=pickQuestion(27);return w;};
it('saves the monthly answer and effects together, with replay and no skipped next conference',()=>{
 const w=pressWorld(),r=annualPressRequest(w,2),old=structuredClone(w),result=reduceAnnualPress(w,r);
 expect(result.ok,result.error).toBe(true);expect(result.dirtyScopes).toEqual(['matchHistory']);expect(w).toEqual(old);
 expect(result.world.pressEvent).toBe(null);expect(result.world.lastPressDay).toBe(27);
 expect(result.world.teams[0].popularity).toBe(52);expect(reduceAnnualPress(result.world,r)).toMatchObject({ok:true,replayed:true});
 expect(reduceAnnualPress(result.world,{...r,choiceIndex:1})).toMatchObject({ok:false});
 expect(reduceAnnualPress({...result.world,pressEvent:pickQuestion(27)},annualPressRequest(result.world,2))).toMatchObject({ok:false});
 for(const patch of [{choiceIndex:99},{teamId:1},{lastPressDay:15},{day:28},{baseRevision:1}])expect(reduceAnnualPress(w,{...r,...patch})).toMatchObject({ok:false,world:w});
});

it('derives a due annual question from the cursor without persisting or changing the answer',async()=>{
 const {annualPressEventForWorld}=await import('../annualInterview');
 const saved=pressWorld(),due={...saved,pressEvent:null};
 expect(annualPressEventForWorld(due)).toEqual(saved.pressEvent);expect(due.pressEvent).toBeNull();
 expect(annualPressRequest(due,2)).toEqual(annualPressRequest(saved,2));
 expect(reduceAnnualPress(due,annualPressRequest(due,2))).toEqual(reduceAnnualPress(saved,annualPressRequest(saved,2)));
 for(const w of [{...due,gameDay:1},{...due,gameDay:144},{...due,lastPressDay:27},{...due,myId:null},
   {...due,contractEconomy:{...due.contractEconomy,clock:{...due.contractEconomy.clock,phase:'offseason'}}}])
   expect(annualPressEventForWorld(w)).toBeNull();
 expect(annualPressEventForWorld({...saved,pressEvent:{id:'old',question:'旧質問'}})).toEqual({id:'old',question:'旧質問'});
});
