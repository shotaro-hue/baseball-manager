import { snapshotRookieOperationWorld } from '../engine/rookieContracts';
import { annualDraftCapacity } from '../engine/annualTransactions';
import { useMemo, useRef, useState } from 'react';
import { annualDraftStartIssue, annualRookieProgress } from '../engine/annualDraft';
import { hasSavedAnnualDraftConference } from '../engine/annualDraftResume';
import { draftRulesFor, draftNominationCount, draftEndLabel } from '../engine/draftConference';
import { rankDraftProspects } from '../engine/draftRules';
import { toAnnualState } from '../engine/contractEconomy';
import { nextAnnualRosters } from '../engine/annualNextRosters';
import { evaluateRosterCapacity } from '../engine/rosterCapacity';
import { quoteAnnualSpendingPlan } from '../engine/annualSpending';
import { Button } from './design-system/primitives';
import DraftPreview from './DraftPreview';
import DraftCandidates from './DraftCandidates';
import DraftEndSelection from './DraftEndSelection';
import { RosterCapacitySummary } from './RosterCapacitySummary';
import { money } from './management/DecisionParts';

function useDraftOperation(gs,os) {
  const [busy,setBusy]=useState(false),[failure,setFailure]=useState(null),flight=useRef(false);
  const recovery=failure?.reason==='economy_adoption_required'||gs.saveResult?.reason==='economy_adoption_required';
  const run=async action=>{
    if(flight.current)return false;flight.current=true;setBusy(true);setFailure(null);
    try {const result=await (action==='recover'?gs.recoverEconomyCommand():os.handleAnnualDraft(action));
      if(!result?.ok)setFailure(result??{});return result?.ok===true;
    } catch {setFailure({});return false;}finally{flight.current=false;setBusy(false);}
  };
  return {run,blocked:busy||gs.saveQueueState?.isSaving||recovery,feedback:<>
    {busy&&<p role="status">ドラフトの結果を保存・反映しています…</p>}
    {failure&&<p role="alert">{failure.error??'保存・反映に失敗しました。入力を保持しています。同じ操作で再試行してください。'}</p>}
    {recovery&&<Button disabled={busy} onClick={()=>run('recover')}>保存済みのドラフトを復旧する</Button>}
  </>};
}
export function AnnualDraftEntry({gs,os}) {
  const op=useDraftOperation(gs,os);
  if(gs.contractEconomy?.clock.phase!=='offseason'||!gs.offseasonPlan)return null;
  const prepared=gs.offseasonPlan.draftPool!=null||!!gs.offseasonPlan.draftResult;
  return <section aria-label="正式ドラフトへの進行"><h2>新人候補と正式ドラフト</h2>
    <p>候補・観測は契約整理・FA補強と共通です。FA市場後に指名し、新人ごとに翌春の契約留保を判断します。</p>
    {op.feedback}
    {!prepared?<Button disabled={op.blocked} onClick={()=>op.run({type:'prepare'})}>同年度の新人候補を準備する</Button>
      :<Button disabled={op.blocked} onClick={()=>gs.setScreen(gs.offseasonPlan.draftResult?'draft_review':'draft_preview')}>新人候補・ドラフトを確認する</Button>}
  </section>;
}
export default function AnnualDraftConference({gs,os}) {
  const op=useDraftOperation(gs,os),[selected,setSelected]=useState(null);
  const p=gs.offseasonPlan,pool=p?.draftPool??[],l=p?.draftViews?.lottery??{},d=p?.draftViews?.draft??{};
  const model=useMemo(()=>{
    try {const state=toAnnualState(snapshotRookieOperationWorld(gs));return {state,teams:nextAnnualRosters(state),issue:annualDraftStartIssue(gs,state)};}
    catch(error){return {error:error.message};}
  },[gs.contractEconomy,gs.offseasonPlan,gs.teams,gs.year,gs.myId,gs.faPool]);
  if(model.error)return <p role="alert">{model.error}</p>;
  const {state,teams,issue}=model;
  const my=teams.find(t=>t.id===gs.myId),rules=p?.draftRules, drafted=d.drafted??{};
  const capacity=annualDraftCapacity(state,gs.myId),row=quoteAnnualSpendingPlan(state.spending).find(r=>r.teamId===gs.myId&&r.season===gs.year+1);
  const pendingFa=state.acquisitions.filter(h=>!h.joinedDate).length+state.faPersonnelMoves.filter(h=>!h.joinedDate).length;
  const run=async action=>{if(await op.run(action)){setSelected(null);}};
  if(p?.draftResult)return <><p role="status">ドラフト結果を保存済みです。</p><Button disabled={op.blocked} onClick={()=>gs.setScreen('draft_review')}>新人契約・結果を確認する</Button></>;
  if(!pool.length&&!p?.draftPool)return <><AnnualDraftEntry gs={gs} os={os}/>{op.feedback}</>;
  if(!p?.draftEvaluation)return <>{op.feedback}<p>保存済み候補の観測を引き継いで準備します。</p><Button disabled={op.blocked} onClick={()=>run({type:'prepare'})}>保存済み候補の準備を確認する</Button></>;
  if(hasSavedAnnualDraftConference(p)&&l.annualVersion!==1)return <>{op.feedback}<p>旧会議の保存済み指名・抽選結果を引き継ぎます。候補・観測・会議ルールは保持します。</p><Button disabled={op.blocked} onClick={()=>run({type:'resume'})}>保存済みの会議を再開する</Button></>;
  if(!l.phase)return <>{op.feedback}<DraftPreview teams={teams} myId={gs.myId} year={gs.year} pool={pool} rules={rules}
    commitStart startDisabled={op.blocked||!!issue} evaluation={p.draftEvaluation} draftAllocation={p.draftAllocation}
    onAllocationChange={v=>{if(!op.blocked)op.run({type:'allocation',pitcher:v.pitcher});}}
    onStart={()=>{if(!op.blocked)run({type:'start'});}} startLabel={op.blocked?'保存中…':'正式ドラフトを開始する'}/>
    {issue&&<p role="status">{issue}</p>}<Button variant="secondary" disabled={op.blocked} onClick={()=>gs.setScreen('hub')}>契約・FA市場へ戻る</Button></>;
  const count=draftNominationCount(gs.myId,pool,drafted,d.log,l.confirmedPicks),max=draftRulesFor(rules).maxPicks;
  const available=pool.filter(p=>!p._drafted&&!Object.hasOwn(drafted,p.id));
  const active=l.phase==='select'&&(l.activeTeams??[]).includes(gs.myId)&&!d.endedTeams?.[gs.myId]&&l.confirmedPicks?.[gs.myId]==null;
  const manual=l.phase==='done'&&!d.done||active;
  return <div className="draft-experience" data-ds="draft"><div className="draft-page">
    <header className="draft-header"><h1>{l.phase==='select'?(l.hazureRound?'外れ1位指名':'1位指名'):l.phase==='lottery'?'1位競合・抽選':'2巡目以降の指名'}</h1></header>
    {op.feedback}<RosterCapacitySummary capacity={capacity}/>
    <p>当年指名 {count}/{max}人 · 残り最大 {Math.max(0,max-count)}人 · 翌年度追加余力 {money(row?.remainingManYen)}</p>
    <p>正式な来季雇用・留保済み新人：支配下 {my.nextRoster.controlledCount}人。上の枠表示は現所属と確定指名です。</p>
    <p>FA・人的補償の支配下加入待ち：自球団 {capacity.pendingControlledCount}人（全球団 {pendingFa}人）。指名時は選択済み新人の合算年俸も正式審査します。</p>
    {l.phase==='lottery'?<section className="draft-panel"><h2>保存済みの指名</h2>
      {Object.entries(l.nominations??{}).map(([tid,pid])=><p key={tid}>{gs.teams.find(t=>String(t.id)===tid)?.name}：{pool.find(p=>p.id===pid)?.name}</p>)}
      <Button disabled={op.blocked} onClick={()=>run({type:'draw'})}>くじを引く！</Button></section>
      :manual?<><DraftCandidates annualYear={gs.year} round={active?1:Math.floor((d.pickIdx??0)/teams.length)+2} pool={available} session={p.draftEvaluation} rankings={rankDraftProspects(my,available,active?1:2,[],{teams,draftPool:pool,drafted,evaluation:p.draftEvaluation})}
        onScout={id=>{if(!op.blocked)op.run({type:'scout',playerId:id});}} canPick={!op.blocked} remainingSlots={capacity.remainingSlots}
        onPick={player=>{setSelected(player.id);run({type:active?'nominate':'pick',playerId:player.id});}}/>
        {selected!=null&&<p>確認中：{pool.find(p=>p.id===selected)?.name}。保存失敗時は同じ候補で再試行できます。</p>}
        {draftRulesFor(rules).version===2&&<DraftEndSelection onEnd={()=>{if(!op.blocked)run({type:'end'});}}/>}
        <Button variant="secondary" disabled={op.blocked} onClick={()=>run({type:'auto'})}>残りの指名を自動操作する</Button></>
        :<Button disabled={op.blocked} onClick={()=>run({type:'end'})}>CPU球団の指名へ進む</Button>}
    {l.results?.length>0&&<details><summary>保存済み抽選結果</summary>{l.results.map((r,i)=><p key={i}>{pool.find(p=>p.id===r.player)?.name}：{gs.teams.find(t=>t.id===r.winner)?.name}が当選</p>)}</details>}
    {d.log?.length>0&&<details><summary>指名経過</summary>{d.log.map(r=><p key={r.player}>{gs.teams.find(t=>t.id===r.team)?.name}：{pool.find(p=>p.id===r.player)?.name}{r.refused?'（入団拒否）':''}</p>)}</details>}
    {Object.entries(d.endedTeams??{}).map(([id,reason])=><p key={id}>{gs.teams.find(t=>String(t.id)===id)?.name}：{draftEndLabel(reason)}{d.endDetails?.[id]&&`（${d.endDetails[id]}）`}</p>)}
  </div></div>;
}
