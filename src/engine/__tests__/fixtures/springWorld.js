import { TEAM_DEFS } from '../../../constants';
import { createAnnualNewGameWorld, fromAnnualState, toAnnualState } from '../../contractEconomy';
import { economyPolicy } from './economyWorld';
import { reduceRookieRequest, rookieRequest } from '../../rookieContracts';
import { reduceAnnualDraftRequest, annualDraftRequest } from '../../annualDraft';
import { makePlayer } from '../../playerCore';
import { economyRandomContext } from '../../economyRandom';
export function springFixture({count=1, playerOverrides={}, faPool=[]}={}) {
  const random=economyRandomContext({algorithmVersion:1,seed:'spring-fixture'},{saveId:'spring-save',epoch:0,season:2026,subjectId:'players',operationId:'fixture'},'player-generation');
  const teams=TEAM_DEFS.map(t=>({...t,coaches:[],budget:50000,players:[{...makePlayer('捕手',50,false,27,false,random),id:`v-${t.id}`,name:`継続${t.id}`,age:27,pos:'捕手',salary:1000,
    contractYearsLeft:3,condition:80,stats:{PA:20,H:5},playoffStats:{PA:4,H:2}}],farm:[]}));
  for (const t of teams) { const p=t.players[0]; t.players=Array.from({length:count},(_,i)=>({...structuredClone(p),id:i===0?p.id:`${p.id}-${i}`})); }
  for (const t of teams) t.players=t.players.map(p=>({...p,...playerOverrides[p.id]}));
  let w=createAnnualNewGameWorld({teams,faPool,myId:0,saveId:'spring-save',season:2026,policy:economyPolicy(teams,2026,500000),randomRoot:{algorithmVersion:1,seed:'spring'}});
  const e=w.contractEconomy;
  for(const key of ['authorizations','rosterRequirements','budgetPolicies']) {
    const rows=key==='authorizations'?e.engine.spending[key]:key==='rosterRequirements'?e.engine[key]:e[key];
    rows.push(...rows.filter(r=>r.season===2033).map(r=>({...r,season:2034})));
  }
  const pool=[{...makePlayer('捕手',50,false,18,false,random),id:'rookie',name:'新人',age:18,pos:'捕手',salary:600},{...makePlayer('投手',50,true,18,false,random),id:'dev',name:'育成新人',age:18,pos:'投手',salary:240,育成:true}];
  w={...w,offseasonPlan:{year:2026,myId:0,stage:'draft_review',resumeScreen:'draft_review',draftPool:pool,draftResult:{pool,drafted:{rookie:0,dev:0}}},
    contractEconomy:{...e,clock:{season:2026,phase:'offseason',date:'2026-12-01',offseasonTurn:37},engine:{...e.engine,spending:{...e.engine.spending,budgetSeason:2027}}}};
  return fromAnnualState(w,toAnnualState(w));
}
export function readySpringFixture(options) {
  let w=springFixture(options);
  for(const playerId of ['rookie','dev']) {
    const r=reduceRookieRequest(w,rookieRequest(w,{type:'reserve',playerId}));if(!r.ok)throw Error(r.error);w=r.world;
  }
  const r=reduceAnnualDraftRequest(w,annualDraftRequest(w,{type:'handoff'}));if(!r.ok)throw Error(r.error);return r.world;
}
