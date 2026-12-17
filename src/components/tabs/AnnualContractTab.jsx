import { AnnualDraftEntry } from '../AnnualDraftConference';
import { AnnualFaCompensationPanel } from '../AnnualFaCompensationPanel';
import { cpuContractsId, cpuContractsIssue } from '../../engine/annualCpuContracts';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toAnnualState } from '../../engine/contractEconomy';
import { yearEndGrowthRenewalIssue } from '../../engine/annualYearEndGrowth';
import { offseasonTurnGrowthIssue } from '../../engine/economyDecisions';
import { acquisitionReplyAvailability } from '../../engine/acquisitionDecisions';
import { isDecisionDue } from '../../engine/decisionClock';
import { contractEmploymentAt } from '../../engine/contractLedger';
import { quoteAnnualSpendingPlan } from '../../engine/annualSpending';
import { dueRenewalDecisions, validateRenewalDecisions } from '../../engine/renewalDecisions';
import { isIkuseiPlayer, validContractTerms, ikuseiContractYears } from '../../engine/renewalRules';
import { Button, DataTableFrame, MetricBand } from '../design-system/primitives';
import { DecisionConfirmation, money, moneyMetric, PlayerFacts, useDecisionReturn } from '../management/DecisionParts';
import { PlayerList, useMobileDetail } from '../management/PlayerList';

const statusText = { pending: '回答待ち', accepted: '来季契約済み', rejected: '辞退', cancelled: '取消済み', replaced: '再提示済み', invalidated: '失効' };
function contractView(gs) {
  try {
    validateRenewalDecisions(gs);
    const state = toAnnualState(gs), clock = gs.contractEconomy.clock;
    const employments = contractEmploymentAt(state.spending.ledger, clock.phase === 'offseason' ? `${gs.year}-11-30` : clock.date);
    const futureEmployments = contractEmploymentAt(state.spending.ledger, `${gs.year + 1}-02-01`);
    const decisions = gs.contractEconomy.decisions.filter(d => d.kind === 'human-renewal' && d.teamId === gs.myId);
    const entries = ['players', 'farm'].flatMap(roster => (gs.myTeam?.[roster] ?? []).map(player => {
      const current = employments.find(e => e.teamId === gs.myId && e.contract.playerId === player.id);
      const latest = decisions.filter(d => d.playerId === player.id).at(-1);
      const future = futureEmployments.some(r => r.contract.playerId === player.id);
      const eligible = current?.contract.endSeason === gs.year && !future && !player.isRetired && !player._retireNow;
      return { player, current, latest, eligible, state: latest?.status === 'pending' ? 'waiting' : future ? 'signed' : eligible ? 'actionable' : 'continuing',
        group: isIkuseiPlayer(player) ? 'ikusei' : roster === 'farm' ? 'farm' : 'active',
        status: latest ? statusText[latest.status] : future ? '来季契約済み' : eligible ? '要対応' : '継続契約' };
    }));
    const acquisitionReplies = acquisitionReplyAvailability(gs);
    return { entries, due: [...dueRenewalDecisions(gs), ...acquisitionReplies.ready], held: acquisitionReplies.held,
      rows: quoteAnnualSpendingPlan(state.spending).filter(r => r.teamId === gs.myId) };
  } catch { return { error: '契約データを確認できないため、更改操作を停止しています。保存データを読み直してください。' }; }
}

export function AnnualContractTab({ gs, os, focusRequest }) {
  const [selectedId, setSelectedId] = useState(null), [salary, setSalary] = useState(''), [years, setYears] = useState(1);
  const [confirmation, setConfirmation] = useState(null), [busy, setBusy] = useState(false), [feedback, setFeedback] = useState('');
  const [failure, setFailure] = useState(null);
  const inFlight = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const model = useMemo(() => contractView(gs), [gs.contractEconomy, gs.teams, gs.myId, gs.faPool, gs.offseasonPlan, gs.schedule, gs.gameDay, gs.year]);
  const selected = model.entries?.find(e => e.player.id === selectedId);
  const focus = useDecisionReturn(selectedId);
  const mobileDetail = useMobileDetail(selectedId);
  const select = (entry, event) => {
    if (inFlight.current) return;
    const p = entry.player ?? entry;
    // PlayerList passes a player; explicit navigation passes the whole entry.
    const latest = model.entries?.find(e => e.player.id === p.id)?.latest;
    const saved = latest?.status === 'pending' ? latest.request.action : null;
    focus.remember(event); setSelectedId(p.id); setSalary(String(saved?.salary ?? p.salary));
    setYears(saved?.years ?? 1); setConfirmation(null); setFeedback('');
  };
  useEffect(() => {
    const e = model.entries?.find(e => e.player.id === focusRequest?.id);
    if (e) select(e);
    // Explicit navigation selects once; ordinary committed state keeps the draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.token]);
  const recovery = failure?.reason === 'economy_adoption_required' || gs.saveResult?.reason === 'economy_adoption_required';
  const blocked = busy || gs.saveQueueState?.isSaving || recovery;
  const growthIssue = model.error ? null : yearEndGrowthRenewalIssue(gs);
  const turnGrowthIssue = model.error ? null : offseasonTurnGrowthIssue(gs);
  const pending = selected?.latest?.status === 'pending' ? selected.latest : null;
  const expiryEligible = selected?.eligible && gs.contractEconomy.clock.phase === 'offseason' && !growthIssue
    && !gs.contractEconomy.decisions.some(d => d.playerId === selected.player.id && d.status === 'pending');
  const replyDue = pending && model.due.some(d => d.proposalId === pending.proposalId);
  const valid = selected?.eligible && salary.trim() !== '' && Number.isSafeInteger(Number(salary))
    && validContractTerms(selected.player, Number(salary), years);

  const run = async (operation, message, replayMessage = '保存済みの更改を確認しました。') => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setFeedback(''); setFailure(null);
    try {
      const result = await operation();
      if (!mounted.current) return;
      if (!result?.ok) { setFailure(result ?? { reason: 'economy_commit_failed' }); return; }
      setConfirmation(null); setFeedback(result.replayed ? replayMessage : message);
    } catch { if (mounted.current) setFailure({ reason: 'economy_commit_failed' }); }
    finally { inFlight.current = false; if (mounted.current) setBusy(false); }
  };
  const confirm = () => {
    if (inFlight.current || gs.saveQueueState?.isSaving || recovery || replyDue || !selected) return;
    if (confirmation === 'offer' && valid && !growthIssue) return run(() => os.handleContractOffer(selected.player.id, Number(salary), years,
      pending ? { replaceProposalId: pending.proposalId } : {}), '提示を保存しました。回答待ちです。');
    if (confirmation === 'cancel' && pending) return run(() => os.handleCancelRenewal(pending.proposalId), '提示を取り消しました。');
    if (confirmation === 'expire' && expiryEligible) return run(() => os.handleContractExpiry(selected.player.id, selected.player.contractId), '契約満了を保存しました。自由契約市場で確認できます。');
  };
  if (model.error) return <p role="alert">{model.error}</p>;
  const nextBudget = model.rows.find(r => r.season === gs.year + 1);
  const clock = gs.contractEconomy.clock;
  const cpuIssue = cpuContractsIssue(gs);
  const cpuResult = gs.contractEconomy.engine.transactions.find(t => t.id === cpuContractsId(gs.year))?.cpuContracts;
  const waiting = gs.contractEconomy.decisions.filter(d => d.teamId === gs.myId && d.status === 'pending');
  const playerNames = new Map([...gs.teams.flatMap(t => [...t.players, ...t.farm]), ...gs.faPool].map(p => [p.id, p.name]));
  const replyTurn = d => {
    for (let turn = clock.offseasonTurn; turn <= 37; turn++)
      if (isDecisionDue(d, { ...clock, offseasonTurn: turn })) return turn;
    return null;
  };
  return <main className={`management-decisions ${selectedId !== null ? 'decision-selected' : ''}`} data-ds="contract-management">
    <AnnualDraftEntry gs={gs} os={os} />
    <h1>契約更改</h1><p>来季の条件を提示し、回答を確認します。今季の年俸・所属は変わりません。</p>
    {growthIssue && <section aria-label="更改前の年度末成長"><p>{growthIssue}</p>
      <Button disabled={blocked} onClick={() => gs.setScreen('retire_phase')}>年度末成長の保存へ</Button></section>}
    <MetricBand items={[moneyMetric(`${gs.year + 1}年度の追加余力`, money(nextBudget?.remainingManYen)),
      { label: '回答待ち', value: model.entries.filter(e => e.state === 'waiting').length, unit: '人' }]} />
    {clock.phase === 'offseason' && <section aria-label="オフシーズンのターン進行">
      <p><strong>オフ第{clock.offseasonTurn}ターン</strong> · 更改・獲得の回答待ち：{waiting.length}件</p>
      <p className="decision-note">新規提示は第30ターンまで、最終回答は第37ターンです。日付・年度は進まず、期日に達した回答を一緒に保存します。</p>
      {turnGrowthIssue ? <p className="decision-note">{turnGrowthIssue}</p> : growthIssue && <p className="decision-note">成長保存前は保存済みの回答待ち案件を解決するために進行できます。回答待ちがなくなったら年度末成長・要求年俸を保存してください。</p>}
      {waiting.length > 0 && <details><summary>回答予定の選手と条件を確認する</summary><ul>
        {waiting.map(d => <li key={d.proposalId}>{playerNames.get(d.playerId) ?? '選手'}（{d.kind === 'human-renewal' ? '更改' : '獲得'}）：
          {d.dueDate ? `${d.dueDate} / ` : ''}{model.held.some(h => h.proposalId === d.proposalId) ? '他球団の提示を含めて検討中（ターンを進めてください）' : isDecisionDue(d, clock) ? '現在回答期日に到達' : replyTurn(d) === null ? '最終期限の確認が必要' : `第${replyTurn(d)}ターン`}
          {' · '}{money(d.request.action.salary)} / {d.request.action.years}年</li>)}
      </ul></details>}
      <Button disabled={blocked || Boolean(turnGrowthIssue) || clock.offseasonTurn >= 37} onClick={() => run(() => os.handleAdvanceOffseasonTurn(), 'オフのターンを進めて保存しました。回答結果は各交渉の状態で確認してください。')}>オフシーズンを1ターン進める</Button>
      {clock.offseasonTurn >= 37 && <p className="decision-note">最終回答ターンに到達しました。届いた回答と未判断の選手を確認してください。下のFA補償で保護名簿・補償判断を進めてください。</p>}
    </section>}
    {clock.phase === 'offseason' && <section aria-label="CPU球団の契約整理">
      <h2>CPU球団の契約整理</h2>
      <p>他球団の更改・契約満了・FA宣言を確定し、未契約選手を市場へ登録します。自球団の判断は残ります。</p>
      {cpuIssue && !cpuResult && <p>{cpuIssue}</p>}
      {!cpuResult ? <Button disabled={blocked || Boolean(cpuIssue)} onClick={() => run(() => os.handleCpuContracts(), 'CPU球団の契約・市場供給を保存しました。')}>CPU球団の契約を整理する</Button>
        : <><p role="status">CPU球団の整理を保存済み：更改{cpuResult.rows.filter(r => r.outcome === 'renewed').length}人・継続{cpuResult.rows.filter(r => r.outcome === 'continuing').length}人・市場登録{cpuResult.rows.filter(r => !['renewed','continuing'].includes(r.outcome)).length}人</p>
          <details><summary>球団別の結果と理由</summary><ul>{cpuResult.rows.map(r => <li key={r.playerId}>{gs.teams.find(t => t.id === r.teamId)?.name ?? '球団'} / {r.name}：{{renewed:'更改',continuing:'継続',expiry:'契約満了',release:'自由契約','domestic-fa':'国内FA宣言','overseas-fa':'海外FA宣言'}[r.outcome]} · {r.reason}</li>)}</ul></details></>}
      <p className="decision-note">翌春加入・年度切替には未接続です。自球団の未判断・回答待ちを含む工程全体の完了ではありません。</p>
    </section>}
    {busy && <p role="status">保存・反映を確認しています…</p>}
    {feedback && <p role="status" className="decision-receipt">{feedback}</p>}
    {failure && <p role="alert" className="decision-error">{failure.error || (recovery
      ? '保存済みの更改を画面へ反映できませんでした。復旧してから操作してください。'
      : '更改を保存できませんでした。条件は入力欄に残っています。再試行してください。')}</p>}
    {recovery && <Button disabled={busy} onClick={() => run(() => gs.recoverEconomyCommand(), '保存済みの更改を復旧しました。')}>保存済みの更改を復旧する</Button>}
    {model.due.length > 0 && <Button disabled={blocked} onClick={() => run(() => os.handleResolveRenewals(), '届いた回答を保存しました。',
      '現在、確定できる回答はありません。回答待ちの交渉は日程・ターンの進行後に確認してください。')}>届いた回答を確認する</Button>}
    <div className="decision-layout"><section className="decision-list" ref={focus.list} aria-label="所属選手の契約一覧">
      <PlayerList entries={model.entries} selectedId={selectedId} onSelect={select} actionLabel="の契約を確認" suspended={mobileDetail} />
    </section><section className="decision-detail" aria-label="選んだ選手の契約条件">
      {!selected ? <p>所属選手を選ぶと、今季と来季の契約を確認できます。</p> : <>
        <Button variant="secondary" disabled={blocked} onClick={() => { setSelectedId(null); setConfirmation(null); }}>← 選手一覧に戻る</Button>
        <h3 ref={focus.heading} tabIndex={-1}>{selected.player.name}</h3><PlayerFacts player={selected.player} />
        {selected.latest && <div className="decision-warning" role="status"><strong>{statusText[selected.latest.status]}</strong>
          <p>{selected.latest.season + 1}年度から {money(selected.latest.request.action.salary)} / {selected.latest.request.action.years}年</p>
          {pending && <p>{pending.dueDate ? `回答予定：${pending.dueDate}` : `回答予定：オフ第${pending.dueTurn}ターン（現在${clock.offseasonTurn}）`}</p>}
          {selected.latest.failureReason && <p>{selected.latest.failureReason}</p>}</div>}
        {replyDue && <p className="decision-note">回答期日に到達しています。届いた回答を確認してから操作してください。</p>}
        {selected.eligible ? <fieldset disabled={blocked || replyDue} style={{ border: 0, padding: 0, minWidth: 0 }}><legend>来季の提示条件（未保存の入力）</legend>
          <div className="decision-fields"><label>提示年俸（万円）<input aria-label="提示年俸（万円）" type="number" min="1" step="1" value={salary} onChange={e => { setSalary(e.target.value); setConfirmation(null); }} /></label>
            <label>契約年数<select aria-label="契約年数" value={years} onChange={e => { setYears(Number(e.target.value)); setConfirmation(null); }}>
              {[1, 2, 3, 4, 5, 6, 7].filter(y => !isIkuseiPlayer(selected.player) || y <= ikuseiContractYears(selected.player)).map(y => <option key={y} value={y}>{y}年</option>)}
            </select></label></div>
          <p className="decision-note">提示時に契約期間の各年度の予算を確保します。回答で合意した条件は翌年2月1日から有効です。</p>
          <Button disabled={!valid || blocked || Boolean(growthIssue) || (clock.phase === 'offseason' && clock.offseasonTurn > 30)} onClick={() => setConfirmation('offer')}>提示条件を確認する</Button>
          {pending && <Button variant="secondary" onClick={() => setConfirmation('cancel')}>提示を取り消す</Button>}
        </fieldset> : <p>現在は新たな更改の対象ではありません。</p>}
        {selected.eligible && clock.phase === 'offseason' && <div className="decision-actions">
          <Button variant="secondary" disabled={blocked || !expiryEligible} onClick={() => setConfirmation('expire')}>契約満了を確認する</Button>
          {pending && <p>回答待ちの交渉を先に確定・取消してください。</p>}
        </div>}
        {confirmation && <DecisionConfirmation title={confirmation === 'expire' ? '契約満了の最終確認' : confirmation === 'offer' ? '提示条件の最終確認' : '提示取消の確認'}
          danger={confirmation === 'expire'} fallbackFocus={focus.heading} onCancel={() => { if (!blocked) setConfirmation(null); }} onConfirm={confirm}
          confirmLabel={confirmation === 'expire' ? '契約満了を確定・保存する' : confirmation === 'offer' ? 'この条件で提示する' : '取消を確定する'} error={blocked ? '保存・復旧の完了を待ってください。' : confirmation === 'expire' && !expiryEligible ? growthIssue || '所属・来季契約・回答待ちの状況を確認してください。' : replyDue ? '回答期日に到達しています。先に回答を確認してください。' : confirmation === 'offer' && growthIssue ? growthIssue : confirmation === 'offer' && !valid ? '提示条件を確認してください。' : null}>
          {confirmation === 'offer' && pending && <p>保存済みの提示：年俸{money(pending.request.action.salary)}・{pending.request.action.years}年</p>}
          <p>{confirmation === 'expire' ? `${selected.player.name}と来季の契約を結ばず、所属から外して自由契約市場へ移します。当年度の確定費用は残ります。来季の編成を確認してください。` : confirmation === 'offer' ? `${pending ? '差替後の提示：' : ''}${gs.year + 1}年度から年俸${money(Number(salary))}・${years}年。${pending ? '保存が完了すると現在の提示を置き換えます。' : ''}` : '回答待ちの提示と予算の確保を取り消します。今季の契約は維持します。'}</p>
          {confirmation === 'expire' && failure && !recovery && <p role="alert" className="decision-error">{failure.error || '契約満了を保存できませんでした。同じ判断で再試行してください。'}</p>}
          {recovery && <Button disabled={busy} onClick={() => run(() => gs.recoverEconomyCommand(), '保存済みの契約操作を復旧しました。')}>保存済みの契約操作を復旧する</Button>}
        </DecisionConfirmation>}
      </>}
    </section></div>
    <details><summary>年度別の予算と契約負担</summary><DataTableFrame label="年度別の予算と契約負担"><table><thead><tr><th>年度</th><th>契約年俸</th><th>提示中の確保額</th><th>追加余力</th></tr></thead><tbody>
      {model.rows.map(r => <tr key={r.season}><th>{r.season}</th><td>{money(r.salaryManYen)}</td><td>{money(r.reservedManYen)}</td><td>{money(r.remainingManYen)}</td></tr>)}
    </tbody></table></DataTableFrame></details>
  <AnnualFaCompensationPanel gs={gs} os={os} />
  </main>;
}
