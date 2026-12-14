import './AnnualCoachPanel.css';
import React, { useEffect, useRef, useState } from 'react';
import { COACH_DEFS, COACH_GRADES } from '../constants';
import { COACH_ANNUAL_SALARIES } from '../engine/coachPolicy';
import { fmtSal } from '../utils';
import { Button } from './design-system/primitives';

export function AnnualCoachPanel({ gs }) {
  const m=gs.coachManagement, [confirmation,setConfirmation]=useState(null), [status,setStatus]=useState(null), [busy,setBusy]=useState(false);
  const sent=useRef(false), heading=useRef(null), confirmationHeading=useRef(null);
  useEffect(()=>{if(confirmation)confirmationHeading.current?.focus();},[confirmation]);
  const identity=JSON.stringify([gs.saveId,gs.contractEconomy.epoch,gs.contractEconomy.revision,gs.getProgressSessionToken()]);
  const latest=useRef(identity);latest.current=identity;
  const choose=(kind,payload,label,cost) => {sent.current=false;setStatus(null);setConfirmation({kind,payload,label,cost,identity,commit:gs.manageCoach});};
  const commit=async()=>{
    if(!confirmation||sent.current)return;
    if(confirmation.identity!==latest.current){setStatus('状態が変更されています。コーチの条件を確認し直してください。');setConfirmation(null);return;}
    sent.current=true;setBusy(true);setStatus('コーチ契約を保存しています…');
    try {
      const r=await confirmation.commit(confirmation.kind,confirmation.payload);
      setStatus(r.ok?'コーチ契約を保存しました。':r.error||'保存できませんでした。保存状態を確認して再試行してください。');
      if(!r.ok)sent.current=false;
    }catch{setStatus('保存できませんでした。再試行してください。');sent.current=false;}
    setBusy(false);setConfirmation(null);heading.current?.focus();
  };
  const blocked=busy||Boolean(m.issue)||Boolean(gs.saveQueueState?.isSaving);
  return <section className="card annual-coaches" aria-label="正式コーチ契約">
    <h2 ref={heading} tabIndex={-1}>コーチ</h2>
    <p>{m.season}年度の1年契約。毎年の更新操作が必要です。更新しない年度の給与・効果は発生しません。</p>
    <p>正式予算の残枠 {m.row?fmtSal(m.row.remainingManYen):'未確認'}。契約した年俸は解任しても返金されません。</p>
    {m.issue&&<p role="status">{m.issue}</p>}
    {status&&<p role="status">{status}</p>}
    {(m.unverifiedCoaches??[]).length>0&&<div><h3>旧コーチ（契約未確認・変更保留）</h3>
      {m.unverifiedCoaches.map((c,i)=><p key={i}>{c.typeName??c.type}　{c.name??'氏名未記録'}　旧保存給与 {Number.isFinite(c.salary)?fmtSal(c.salary):'未記録'}</p>)}
    </div>}
    <h3>{m.season}年度の契約</h3>
    {m.contracts.length===0&&<p>この年度の正式コーチ契約はありません。</p>}
    {m.contracts.map(c=><div className="card2" key={c.id}>
      <p>{c.coach.typeName} Lv{c.coach.grade}　{c.coach.name}　年俸 {fmtSal(c.annualSalaryManYen)}</p>
      <p>{c.endedBy?'解任済み（確定年俸は維持）':m.season===gs.year?'当年度の効果が有効':'翌年度から効果が有効'}</p>
      {!c.endedBy&&<Button variant="secondary" disabled={blocked} onClick={()=>choose('fire-coach',{role:c.role,grade:c.coach.grade,sourceId:c.id},`${c.coach.name}を解任`,0)}>解任内容を確認</Button>}
    </div>)}
    {m.expiring.length>0&&<><h3>前年度からの更新候補</h3>{m.expiring.map(c=><div className="card2" key={c.id}>
      <p>{c.coach.typeName} Lv{c.coach.grade}　{c.coach.name}</p>
      <Button disabled={blocked||m.contracts.some(n=>n.role===c.role&&!n.endedBy)||!m.row||m.row.remainingManYen<COACH_ANNUAL_SALARIES[c.coach.grade-1]}
        onClick={()=>choose('renew-coach',{role:c.role,grade:c.coach.grade,sourceId:c.id},`${c.coach.name}を${m.season}年度も更新`,COACH_ANNUAL_SALARIES[c.coach.grade-1])}>更新内容を確認</Button>
    </div>)}</>}
    <details><summary>コーチを雇う</summary><div className="g2">{COACH_DEFS.flatMap(d=>COACH_GRADES.map(g=>{
      const hired=m.contracts.some(c=>c.role===d.type&&!c.endedBy), salary=COACH_ANNUAL_SALARIES[g.g-1], affordable=m.row&&m.row.remainingManYen>=salary;
      return <div className="card2" key={`${d.type}-${g.g}`}><p>{d.name} Lv{g.g}　年俸 {fmtSal(salary)}</p>
        <Button disabled={blocked||hired||!affordable} onClick={()=>choose('hire-coach',{role:d.type,grade:g.g},`${d.name} Lv${g.g}を採用`,salary)}>
          {hired?'同職種を雇用済み':!affordable?'正式予算不足':'採用内容を確認'}</Button></div>;
    }))}</div></details>
    {confirmation&&<div className="finance-confirm" role="region" aria-label="コーチ契約の確認">
      <h3 ref={confirmationHeading} tabIndex={-1}>{confirmation.label}</h3><p>{m.season}年度の追加支出 {fmtSal(confirmation.cost)}。確定後の正式残枠 {m.row?fmtSal(m.row.remainingManYen-confirmation.cost):'未確認'}。</p>
      {confirmation.kind==='fire-coach'&&<p>この契約年度の年俸は確定済みのため、解任しても残枠は増えません。</p>}
      <Button disabled={busy||Boolean(m.issue)} onClick={commit}>この内容でコーチ契約を確定</Button>
      <Button variant="secondary" disabled={busy} onClick={()=>{setConfirmation(null);heading.current?.focus();}}>コーチの確認を閉じる</Button>
    </div>}
  </section>;
}
