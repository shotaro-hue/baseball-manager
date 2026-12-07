import { contractEmploymentAt } from '../engine/contractLedger';
import { springTransitionIssue } from '../engine/annualSpring';
import { annualRookieProgress } from '../engine/annualDraft';
import { useEffect, useMemo, useRef, useState } from 'react';
import { validateEconomySave } from '../engine/economyPersistence';
import { toAnnualState } from '../engine/contractEconomy';
import { evaluateRosterCapacity, isIkuseiPlayer } from '../engine/rosterCapacity';
import { quoteAnnualSpendingPlan } from '../engine/annualSpending';
import { rookieRequest, reduceRookieRequest, snapshotRookieOperationWorld } from '../engine/rookieContracts';
import { draftContractSalary } from '../engine/draftSalary';
import { Button, MetricBand } from './design-system/primitives';
import { DecisionConfirmation, money, moneyMetric } from './management/DecisionParts';

function rookieView(gs) {
  try {
    const shadow=snapshotRookieOperationWorld(gs);validateEconomySave(shadow);
    const state = toAnnualState(shadow), team = gs.teams.find(t => t.id === gs.myId);
    const capacity = evaluateRosterCapacity(team, { ...state.draftContext, teams: gs.teams });
    if (!capacity.ok) throw Error('capacity');
    const declined = new Set(state.transactions.flatMap(t => {
      try { const c = JSON.parse(t.signature); return c.type === 'decline-rookie' && c.teamId === gs.myId ? [c.playerId] : []; }
      catch { return []; }
    }));
    const candidates = [...capacity.acceptedPicks, ...capacity.acceptedDevelopmentPicks];
    for (const p of state.draftContext.draftPool) if (declined.has(p.id) && !candidates.some(c => c.id === p.id)) candidates.push(p);
    const entries = candidates.map(player => {
      const hold = [...state.spending.reservations, ...state.spending.resolvedReservations]
        .find(h => h.kind === 'rookie' && h.proposal.teamId === gs.myId && h.proposal.contract.playerId === player.id);
      const contract = hold?.proposal.contract;
      const salary = contract?.annualSalaryManYen ?? (declined.has(player.id) ? player.salary : draftContractSalary(player));
      return { player, salary, adjusted: !hold && !declined.has(player.id) && Number.isSafeInteger(salary) && salary > 0 && salary !== player.salary,
        development: contract ? contract.registrationType === 'development' : isIkuseiPlayer(player),
        status: declined.has(player.id) ? 'declined' : hold?.resolution === 'accepted' ? 'accepted' : hold && !hold.resolution ? 'reserved' : 'unfunded' };
    });
    const arrivals = state.acquisitions.filter(a => !a.joinedDate).flatMap(a => {
      const p = state.spending.resolvedReservations.find(h => h.proposal.id === a.proposalId)?.proposal;
      return p?.teamId === gs.myId ? [{ player: a.player, contract: p.contract, date: p.effectiveDate, type: 'FA' }] : [];
    });
    for (const m of state.faPersonnelMoves.filter(m => m.teamId === gs.myId && !m.joinedDate)) {
      const p = contractEmploymentAt(state.spending.ledger, m.effectiveDate).find(e => e.contract.playerId === m.player.id && e.teamId === m.teamId)?.contract;
      arrivals.push({ player: m.player, contract: p, date: m.effectiveDate, type: '人的補償' });
    }
    return { entries, arrivals, row: quoteAnnualSpendingPlan(state.spending).find(r => r.teamId === gs.myId && r.season === gs.year + 1) };
  } catch { return { error: '新人の指名結果・契約データを確認できません。保存データを読み直してください。' }; }
}

export default function AnnualRookieContracts({ gs, os }) {
  const [springConfirm, setSpringConfirm] = useState(false);
  const [action, setAction] = useState(null), [busy, setBusy] = useState(false), [failure, setFailure] = useState(null), [feedback, setFeedback] = useState('');
  const inFlight = useRef(false), mounted = useRef(true), heading = useRef(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const model = useMemo(() => rookieView(gs), [gs.contractEconomy, gs.offseasonPlan, gs.teams, gs.myId, gs.year, gs.faPool, gs.schedule]),
    progress = useMemo(() => !model.error ? annualRookieProgress(gs) : null, [model]), selected = model.entries?.find(e => e.player.id === action?.playerId);
  const springIssue = useMemo(() => { try { return springTransitionIssue(gs); } catch { return '年度・契約データを確認できません。再読み込みしてください。'; } }, [model, gs.year]);
  const recovery = failure?.reason === 'economy_adoption_required' || gs.saveResult?.reason === 'economy_adoption_required';
  const blocked = busy || gs.saveQueueState?.isSaving || recovery;
  const preview = useMemo(() => action ? reduceRookieRequest(gs, rookieRequest(gs, action)) : null, [action, gs.contractEconomy, gs.offseasonPlan, gs.teams]);
  const run = async (operation, message, clearAction = false) => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setFailure(null); setFeedback('');
    try {
      const result = await operation();
      if (!mounted.current) return;
      if (!result?.ok) { setFailure(result ?? { reason: 'economy_commit_failed' }); return; }
      if (clearAction) setAction(null); setFeedback(result.replayed ? '保存済みの新人契約を確認しました。' : message);
    } catch { if (mounted.current) setFailure({ reason: 'economy_commit_failed' }); }
    finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };
  const choose = (type, playerId) => { if (!blocked) { setAction({ type, playerId }); setFeedback(''); setFailure(null); } };
  const previewRow = useMemo(() => preview?.ok ? quoteAnnualSpendingPlan(toAnnualState(snapshotRookieOperationWorld(preview.world)).spending)
    .find(r => r.teamId === gs.myId && r.season === gs.year + 1) : null, [preview, gs.myId, gs.year]);
  const confirm = () => {
    if (blocked || !preview?.ok) return;
    return action.type === 'reserve' ? run(() => os.handleReserveRookie(action.playerId), '契約留保を保存しました。翌春の加入待ちです。', true)
      : run(() => os.handleDeclineRookie(action.playerId), '新人の辞退を保存しました。', true);
  };
  if (model.error) return <p role="alert">{model.error}</p>;
  const error = blocked ? '保存・復旧の完了を待ってください。' : preview && !preview.ok ? preview.error : null;
  return <section className="draft-panel management-decisions" data-ds="contract-management" aria-label="翌年度の新人契約">
    <h2 tabIndex={-1} ref={heading}>翌年度の新人契約</h2>
    <p>表示された年俸で単年契約を留保するか、指名を辞退します。留保した選手は翌春の加入待ちとなり、今季の名簿には加わりません。</p>
    <MetricBand items={[moneyMetric(`${gs.year + 1}年度の追加余力`, money(model.row?.remainingManYen)),
      { label: '新人契約の留保', value: model.entries.filter(e => e.status === 'reserved').length, unit: '人' }]} />
    {busy && <p role="status">保存・反映を確認しています…</p>}
    {feedback && <p role="status" className="decision-receipt">{feedback}</p>}
    {failure && <p role="alert" className="decision-error">{failure.error || (recovery ? '保存済みの新人契約を画面へ反映できませんでした。復旧してください。' : '新人契約を保存できませんでした。確認内容を保持しています。再試行してください。')}</p>}
    {recovery && <Button disabled={busy} onClick={() => run(() => gs.recoverEconomyCommand(), '保存済みの新人契約を復旧しました。')}>保存済みの新人契約を復旧する</Button>}
    {!model.entries.length && <p>契約する自球団の新人はいません。</p>}
    {model.entries.map(e => <div className="draft-result-row" key={e.player.id}>
      <strong>{e.player.name}</strong><p>{e.development ? '育成' : '支配下'} · {gs.year + 1}年度 年俸 {money(e.salary)} · 単年</p>
      {e.adjusted && <p>指名記録の年俸 {money(e.player.salary)} は最低年俸未満のため、契約条件は {money(e.salary)} です。</p>}
      <p>{e.status === 'declined' ? '辞退済み' : e.status === 'accepted' ? '受諾済み' : e.status === 'reserved' ? '留保済み・翌春加入待ち' : '契約未留保'}</p>
      <div className="decision-actions">
        {e.status === 'unfunded' && <Button disabled={blocked} onClick={() => choose('reserve', e.player.id)}>{e.player.name}の留保条件を確認</Button>}
        {!['declined','accepted'].includes(e.status) && <Button variant="secondary" disabled={blocked} onClick={() => choose('decline', e.player.id)}>{e.player.name}の辞退を確認</Button>}
      </div>
    </div>)}
    <section aria-label="春工程への引き渡し">
      <h3>全球団の新人契約</h3>
      <p>{progress?.issue ?? '必要な新人判断は完了しています。留保は正式受諾・加入前です。'}</p>
      {progress?.cpuPending.length > 0 && <Button disabled={blocked} onClick={() => run(() => os.handleAnnualDraft({ type: 'cpu-contracts' }), 'CPU新人の契約判断を保存しました。')}>CPU新人の契約を処理する</Button>}
      <details><summary>CPU新人の契約状態と理由</summary>{progress?.entries.filter(e => e.teamId !== gs.myId).map(e => <p key={e.player.id}>{gs.teams.find(t => t.id === e.teamId)?.name}：{e.player.name} · {e.development ? '育成' : '支配下'} · {e.status === 'reserved' ? '正式な枠・給与・予算審査を通過し留保済み' : e.status === 'declined' ? (gs.contractEconomy.engine.transactions.flatMap(t => t.cpuRookies ?? []).find(r => r.playerId === e.player.id)?.reason ?? '正式審査を通過せず辞退') : '契約未判断'}</p>)}</details>
      <Button disabled={blocked || !progress?.complete} onClick={() => run(() => os.handleAnnualDraft({ type: 'handoff' }), '翌春加入工程へ引き渡せる状態を保存しました。年度・名簿は進めません。')}>新人判断の完了を保存する</Button>
      {gs.contractEconomy.cycle.stage === 'ready-for-spring' && <p role="status">新人判断完了・翌春へ進めます（未完了の契約等があれば下に表示します）</p>}
    </section>
    <section aria-label="翌春への年度切替">
      <h3>翌春への年度切替</h3>
      <p>補強結果と契約条件を確認し、{gs.year + 1}年度へ進みます。新人・FA・人的補償の正式加入、年次記録と新日程をまとめて保存します。</p>
      {model.arrivals.length > 0 && <details><summary>FA・人的補償の加入待ち {model.arrivals.length}人</summary>
        <ul>{model.arrivals.map(a => <li key={a.player.id}>{a.player.name} · {a.type} · 年俸{money(a.contract?.annualSalaryManYen)} · {a.contract?.startSeason}〜{a.contract?.endSeason}年度 · 効力日 {a.date}</li>)}</ul>
      </details>}
      {springIssue && <p role="status">{springIssue}</p>}
      <Button disabled={blocked || !!springIssue} onClick={() => setSpringConfirm(true)}>翌春への進行を確認する</Button>
      {springConfirm && <DecisionConfirmation title="翌春への進行の最終確認" fallbackFocus={heading}
        onCancel={() => { if (!inFlight.current) setSpringConfirm(false); }} confirmLabel={`${gs.year + 1}年度への進行を確定する`}
        onConfirm={() => run(() => os.handleSpringTransition(), '新年度を保存しました。')} error={busy ? '保存の完了を待ってください。' : springIssue}>
        {failure && <p role="alert">{failure.error || '保存できませんでした。旧年度は保持しています。再試行してください。'}</p>}
        <p>契約留保済みの新人と効力日を迎える加入待ち選手が正式に加わります。未確定の判断があれば進行を拒否します。</p>
        <p>保存成功後に新年度へ切り替わります。失敗時はここから再試行できます。</p>
      </DecisionConfirmation>}
    </section>
    {action && selected && <DecisionConfirmation key={`${action.type}:${typeof action.playerId}:${action.playerId}`}
      title="新人契約の最終確認" fallbackFocus={heading} onCancel={() => { if (!inFlight.current) setAction(null); }}
      confirmLabel={action.type === 'reserve' ? 'この条件を留保する' : '辞退を確定する'} onConfirm={confirm} error={error} danger={action.type === 'decline'}>
      <p>{selected.player.name} · {selected.development ? '育成' : '支配下'} · 年俸 {money(selected.salary)} · 単年</p>
      {selected.adjusted && action.type === 'reserve' && <p>指名記録の {money(selected.player.salary)} から最低年俸の {money(selected.salary)} に補正して留保します。</p>}
      {previewRow && <p>確定後の翌年度追加余力：{money(previewRow.remainingManYen)}（他の正式留保・加入待ちを含む合算審査）</p>}
      <p>{action.type === 'reserve' ? `${gs.year + 1}年度の年俸を確保します。正式な留保は保存成功後に反映されます。`
        : '指名の辞退を確定します。留保済みの年俸と新人の登録枠を解放します。この指名を再開することはできません。'}</p>
    </DecisionConfirmation>}
  </section>;
}
