import { pickQuestion, applyPressChoice } from './pressConference';
import { PRESS_CONFERENCE_INTERVAL, SEASON_GAMES } from '../constants';
import { toAnnualState } from './contractEconomy';
import { applyInterviewAnswer } from './interview';
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
export const annualInterviewRequest=(world,newsId,option)=>({saveId:world.saveId,epoch:world.contractEconomy?.epoch,
  baseRevision:world.contractEconomy?.revision,season:world.year,teamId:world.myId,newsId,option:{text:option?.text,popMod:option?.popMod,moraleMod:option?.moraleMod}});
export function reduceAnnualInterview(world,request){
 try{
  toAnnualState(world);const e=world.contractEconomy,r=request;
  if(!r||Object.keys(r).sort().join(',')!=='baseRevision,epoch,newsId,option,saveId,season,teamId'
    ||!r.option||Object.keys(r.option).sort().join(',')!=='moraleMod,popMod,text'
    ||r.saveId!==world.saveId||r.epoch!==e.epoch||r.season!==world.year||r.teamId!==world.myId
    ||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0
    ||!((typeof r.newsId==='string'&&r.newsId.trim())||(Number.isSafeInteger(r.newsId)&&r.newsId>=0)))throw Error('インタビューのセーブ・年度・操作を確認してください。');
  const id=JSON.stringify(['annual-interview',r.saveId,r.epoch,r.season,r.newsId]),signature=stable(r);
  const old=e.engine.transactions.find(t=>t.id===id);
  if(old){if(old.signature!==signature)throw Error('保存済みの回答と内容が異なります。');return {ok:true,world,replayed:true};}
  if(r.baseRevision!==e.revision)throw Error('状態が変更されています。質問と回答を確認し直してください。');
  const next=applyInterviewAnswer(world,r.newsId,r.option);
  if(next===world)throw Error('現在の未回答の質問から回答を選んでください。');
  const candidate={...next,contractEconomy:{...e,revision:e.revision+1,engine:{...e.engine,transactions:[...e.engine.transactions,{id,signature}]}}};
  toAnnualState(candidate);return {ok:true,world:candidate,replayed:false,dirtyScopes:['news']};
 }catch(error){return {ok:false,world,replayed:false,error:error.message};}
}

// A due annual question is determined by the committed game cursor; do not
// persist a new, unanswered UI hint just to show it. Preserve old saved events.
export function annualPressEventForWorld(world) {
  if (world.pressEvent != null) return world.pressEvent;
  const day = world.gameDay, last = world.lastPressDay ?? 0;
  if (world.contractEconomy?.mode !== 'annual' || world.contractEconomy.clock?.phase !== 'season'
    || world.myId == null || !Number.isSafeInteger(day) || day <= 1 || day > SEASON_GAMES
    || !Number.isSafeInteger(last) || last < 0 || day - last < PRESS_CONFERENCE_INTERVAL) return null;
  return pickQuestion(day);
}

export const annualPressRequest=(world,choiceIndex)=>({saveId:world.saveId,epoch:world.contractEconomy?.epoch,
  baseRevision:world.contractEconomy?.revision,season:world.year,teamId:world.myId,day:world.gameDay,
  lastPressDay:world.lastPressDay??0,questionId:(world.pressEvent??pickQuestion(world.gameDay)).id,choiceIndex});
export function reduceAnnualPress(world,r){
 try{
  toAnnualState(world);const e=world.contractEconomy;
  if(!r||Object.keys(r).sort().join(',')!=='baseRevision,choiceIndex,day,epoch,lastPressDay,questionId,saveId,season,teamId'
    ||r.saveId!==world.saveId||r.epoch!==e.epoch||r.season!==world.year||r.teamId!==world.myId
    ||!Number.isSafeInteger(r.baseRevision)||r.baseRevision<0||!Number.isSafeInteger(r.choiceIndex)||r.choiceIndex<0)throw Error('記者会見のセーブ・年度・回答を確認してください。');
  const id=JSON.stringify(['annual-press',r.saveId,r.epoch,r.season,r.day]),signature=stable(r),old=e.engine.transactions.find(t=>t.id===id);
  if(old){if(old.signature!==signature)throw Error('保存済みの記者会見の回答と異なります。');return {ok:true,world,replayed:true};}
  if(r.baseRevision!==e.revision||r.day!==world.gameDay||r.lastPressDay!==(world.lastPressDay??0)
    ||!Number.isSafeInteger(r.lastPressDay)||r.lastPressDay<0
    ||e.clock.phase!=='season'||r.day<=1||r.day>SEASON_GAMES||r.day-r.lastPressDay<PRESS_CONFERENCE_INTERVAL)throw Error('現在の記者会見を確認し直してください。');
  const event=world.pressEvent??pickQuestion(world.gameDay),choice=event?.choices?.[r.choiceIndex];
  if(event?.id!==r.questionId||!choice||!Number.isFinite(choice.popMod)||!Number.isFinite(choice.moraleMod))throw Error('提示された記者会見の回答を選んでください。');
  const candidate={...world,pressEvent:null,lastPressDay:r.day,teams:world.teams.map(t=>t.id===r.teamId?applyPressChoice(t,choice):t),
    contractEconomy:{...e,revision:e.revision+1,engine:{...e.engine,transactions:[...e.engine.transactions,{id,signature}]}}};
  toAnnualState(candidate);return {ok:true,world:candidate,replayed:false,dirtyScopes:['matchHistory']};
 }catch(error){return {ok:false,world,replayed:false,error:error.message};}
}
