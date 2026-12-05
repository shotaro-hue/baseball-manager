import './fa-compensation.css';
import { recordedOwnedDraftCurrent } from '../engine/draftReports';
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { toAnnualState } from '../engine/contractEconomy';
import { faCompensationProgress, faPersonnelCandidates, suggestFaProtection } from '../engine/annualFaCompensation';
import { ownedPlayers } from '../engine/renewalRules';
import { Button, DataTableFrame } from './design-system/primitives';
import { DecisionConfirmation, money, PlayerFacts, PlayerActions } from './management/DecisionParts';
import { PlayerComparisonDialog, PlayerComparisonTray } from './PlayerComparisonTray';
const PlayerModal = lazy(() => import('./PlayerModal').then(m => ({ default: m.PlayerModal })));
const labels = { exempt: '補償対象外', 'awaiting-protection': '補償判断・保護名簿提出待ち', 'awaiting-selection': '人的補償指名・方法選択待ち', renomination: '競合による再指名待ち', settled: '補償精算済み', 'awaiting-spring': '補償精算済み・翌春加入待ち' };

function ProtectionEditor({ state, claim, blocked, confirm }) {
  const [ids, setIds] = useState([]), [filter, setFilter] = useState(''), [role, setRole] = useState('all');
  const players = ownedPlayers(state.teams.find(t => t.id === claim.teamId));
  return <section aria-label="保護名簿の作成">
    <h3>獲得球団として保護名簿を提出</h3><p>選択 {ids.length} / 28人。このFA案件専用の名簿です。提出後は変更できません。</p>
    <div className="decision-fields"><label>選手名で絞り込み<input type="search" value={filter} onChange={e => setFilter(e.target.value)} /></label>
      <label>ポジション<select value={role} onChange={e => setRole(e.target.value)}><option value="all">全員</option>{[...new Set(players.map(p => p.pos))].map(p => <option key={p}>{p}</option>)}</select></label></div>
    <Button variant="secondary" disabled={blocked} onClick={() => setIds(suggestFaProtection(state, claim.proposalId))}>自動選定案を入力する</Button>
    <DataTableFrame label="保護選手一覧"><table className="fa-protection-table"><thead><tr><th>保護</th><th>選手・資格</th><th>年齢</th><th>現在能力</th><th>将来性</th><th>現年俸</th></tr></thead><tbody>
      {players.filter(p => (p.name ?? '').includes(filter) && (role === 'all' || p.pos === role)).map(p => {
        const current = recordedOwnedDraftCurrent(p);
        const eligible = claim.protection.eligiblePlayerIds.includes(p.id), checked = ids.includes(p.id);
        return <tr key={p.id}><td><label className="fa-protection-check"><input type="checkbox" aria-label={`${p.name}を保護`} checked={checked} disabled={blocked || !eligible || !checked && ids.length >= 28}
          onChange={() => setIds(checked ? ids.filter(id => id !== p.id) : [...ids, p.id])} /></label></td><td>{p.name} · {p.pos}<br />{eligible ? '保護対象' : '対象外（育成・外国人・新人等）'}</td><td>{p.age ?? '未記録'}</td><td>{current === null ? '未記録' : Math.round(current)}</td><td>{p.potential ?? '未記録'}</td><td>{money(p.salary)}</td></tr>;
      })}</tbody></table></DataTableFrame>
    <Button disabled={blocked} onClick={() => confirm({ type: 'protection', proposalId: claim.proposalId, protectedPlayerIds: ids },
      `保護する${ids.length}人：${players.filter(p => ids.includes(p.id)).map(p => p.name).join('、') || 'なし'}。この案件の名簿を変更できなくなります。`)}>保護名簿を確認する</Button>
  </section>;
}
function PersonnelPicker({ state, claim, blocked, value, onChange, actions }) {
  const candidates = useMemo(() => faPersonnelCandidates(state, claim.proposalId), [state, claim.proposalId]);
  return <section aria-label={`${claim.proposal.contract.playerId}の人的補償候補`}>
    <p>人的補償：選手1人 ＋ {money(claim.personnelCashManYen)}。給与と残りの保証契約を引き継ぎ、翌春まで名簿には加入しません。</p>
    {!candidates.length && <p>指名できる非保護選手がいません。金銭のみを選択できます。</p>}
    {candidates.map(c => <details key={c.player.id}><summary>{c.player.name} · {c.player.pos} · {c.player.age ?? '未記録'}歳 · 来季年俸 {money(c.salary)} / 残り{c.years ?? '未確定'}年</summary>
      <PlayerFacts player={c.player} /><p>保証：{c.employment?.contract.guaranteed ? 'あり' : '未確定'} · 将来性 {c.player.potential ?? '未記録'}</p>
      <PlayerActions player={c.player} teamName={state.teams.find(t => t.id === claim.teamId)?.name} {...actions} />
      {!c.ok ? <p className="decision-warning">指名不可：{c.error}（来季未更改・未回答契約も確認してください）</p> : <>
        <p>登録枠は加入待ちを含めて審査済み。精算後の年度別余力：{c.rows.filter(r => r.teamId === claim.originTeamId).map(r => `${r.season}年 ${money(r.remainingManYen)}`).join(' / ')}</p>
        <Button disabled={blocked} variant="secondary" aria-pressed={value === c.player.id} onClick={() => onChange(c.player.id)}>{value === c.player.id ? '指名案に選択中' : `${c.player.name}を指名案に選ぶ`}</Button></>}
    </details>)}
  </section>;
}
export function AnnualFaCompensationPanel({ gs, os }) {
  const model = useMemo(() => { try { const state = toAnnualState(gs); return { state, ...faCompensationProgress(state) }; } catch (e) { return { error: e.message }; } },
    [gs.contractEconomy, gs.teams, gs.faPool, gs.offseasonPlan, gs.year, gs.gameDay, gs.schedule, gs.myId]);
  const [confirmation, setConfirmation] = useState(null), [feedback, setFeedback] = useState(''), [busy, setBusy] = useState(false), [selections, setSelections] = useState({});
  const [profile, setProfile] = useState(null), [compared, setCompared] = useState([]), [compareOpen, setCompareOpen] = useState(false);
  const inFlight = useRef(false);
  const blocked = busy || gs.saveQueueState?.isSaving || gs.saveResult?.reason === 'economy_adoption_required';
  const ready = gs.contractEconomy.clock.phase === 'offseason' && gs.contractEconomy.clock.offseasonTurn === 37 && !gs.contractEconomy.decisions.some(d => d.status === 'pending');
  const run = async action => {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setFeedback('');
    try {
      const r = await (typeof action === 'function' ? action() : os.handleFaCompensation(action));
      setFeedback(!r?.ok ? r?.error || '保存できませんでした。入力を確認して再試行してください。' : r.blockers?.length
        ? `CPUの競合・精算が保留されています：${r.blockers.map(b => b.error).join(' / ')}` : r.replayed ? '新たな精算はありません。必要な人間判断・保護名簿を確認してください。' : 'FA補償の処理を保存しました。');
      if (r?.ok) { setConfirmation(null); setSelections({}); }
    } catch { setFeedback('補償を保存できませんでした。入力は未確定です。再試行してください。'); } finally { inFlight.current = false; setBusy(false); }
  };
  if (model.error) return <p role="alert">FA補償を確認できません：{model.error}</p>;
  const team = id => gs.teams.find(t => t.id === id)?.name ?? '球団';
  const confirm = (action, text) => setConfirmation({ action, text });
  const actions = { onPlayerClick: (player, teamName) => setProfile({ player, teamName }),
    onToggleCompare: (p, teamName) => setCompared(xs => xs.some(x => x.id === p.id) ? xs.filter(x => x.id !== p.id) : xs.length < 2 ? [...xs, { ...p, _teamName: teamName }] : xs), comparePlayerIds: compared.map(p => p.id) };
  return <section aria-label="FA補償" className="management-decisions">
    <h2>FA補償</h2><p>{model.issue ?? '未精算の補償はありません。精算済みの契約・加入待ちを春加入工程へ引き渡せます。'}</p>
    {!ready && <p>第37ターンの正式回答完了後に補償を処理します。先に契約画面でターン・回答を進めてください。</p>}
    {ready && model.pending.length > 0 && <Button disabled={blocked} onClick={() => run({ type: 'process-cpu' })}>補償工程を進める（CPU判断・精算）</Button>}
    {model.cases.map(c => <section key={c.proposalId} aria-label={`FA補償案件 ${c.proposal.contract.playerId}`}>
      <h3>{model.state.acquisitions.find(a => a.proposalId === c.proposalId)?.player.name ?? c.proposal.contract.playerId}：{team(c.originTeamId)} → {team(c.teamId)}</h3>
      <p><strong>{labels[c.status]}</strong>{c.record && ` · ${c.record.resolution === 'cash-only' ? '金銭のみ' : c.record.resolution === 'player-and-cash' ? '人的＋金銭' : '補償方法の判断待ち'}`}</p>
      {c.pending && ready && <>
        {c.teamId === gs.myId && !c.protection.submitted && <ProtectionEditor state={model.state} claim={c} blocked={blocked} confirm={confirm} />}
        {c.protection.submitted && <p>保護名簿提出済み：{c.protection.protectedPlayerIds.length}人（変更不可）。非保護候補 {c.protection.candidatePlayerIds.length}人。</p>}
        {c.originTeamId === gs.myId && <>
          <p>補償を受け取る側です。金銭のみ：{money(c.cashManYen)}。精算時に受取を確定します。</p>
          <Button disabled={blocked} variant="secondary" onClick={() => confirm({ type: 'cash', proposalId: c.proposalId }, `金銭のみ ${money(c.cashManYen)} を受け取り、この案件の人的補償は指名しません。`)}>金銭補償を確認する</Button>
          {!c.protection.submitted ? <p>獲得球団の保護名簿提出待ちです。</p> : <PersonnelPicker state={model.state} claim={c} blocked={blocked} value={selections[c.proposalId]} actions={actions} onChange={id => { setSelections(s => ({ ...s, [c.proposalId]: id })); setConfirmation(null); }} />}
        </>}
        {c.teamId === gs.myId && c.protection.submitted && <p>旧所属球団の補償判断待ちです。補償工程を進めてください。</p>}
      </>}
      {!c.pending && c.record && <p>確定金銭：{money(c.record.resolution === 'cash-only' ? c.cashManYen : c.personnelCashManYen)}{c.record.playerId !== undefined && ` · 人的補償選手：${model.state.faPersonnelMoves.find(m => m.proposalId === c.proposalId)?.player.name ?? c.record.playerId}`}</p>}
    </section>)}
    {ready && [...new Set(model.pending.filter(c => c.originTeamId === gs.myId).map(c => c.teamId))].map(teamId => {
      const group = model.pending.filter(c => c.originTeamId === gs.myId && c.teamId === teamId), selected = group.map(c => ({ proposalId: c.proposalId, teamId: gs.myId, playerId: selections[c.proposalId] }));
      return <div key={teamId}><p>{team(teamId)}から受け取る人的補償は、自球団の全案件を選んで一括裁定します。指名案は確定まで未保存です。競合敗者は再指名します。</p>
        <Button disabled={blocked || selected.some(s => s.playerId === undefined)} onClick={() => confirm({ type: 'personnel', teamId, selections: selected }, selected.map(s => `${model.state.teams.flatMap(ownedPlayers).find(p => p.id === s.playerId)?.name}を指名`).join('、') + '。契約・給与負担を移管し、減額金銭と一緒に精算します。競合時は正式順位で裁定し、同率・根拠欠落は保留します。')}>人的補償の指名を確認する</Button></div>;
    })}
    {confirmation && <DecisionConfirmation title="FA補償の最終確認" onCancel={() => setConfirmation(null)} onConfirm={() => run(confirmation.action)} confirmLabel="この内容で確定・保存する" busy={blocked}><p>{confirmation.text}</p></DecisionConfirmation>}
    {gs.saveResult?.reason === 'economy_adoption_required' && <Button disabled={busy} onClick={() => run(() => gs.recoverEconomyCommand())}>保存済みの補償を復旧する</Button>}
    {busy && <p role="status">補償を審査・保存しています…</p>}{feedback && <p role="status">{feedback}</p>}
    <PlayerComparisonTray players={compared} onRemove={id => setCompared(xs => xs.filter(x => x.id !== id))} onClear={() => setCompared([])} onOpen={() => setCompareOpen(true)} />
    {compareOpen && <PlayerComparisonDialog year={gs.year} teams={gs.teams} faPool={gs.faPool} players={compared} onRemove={id => setCompared(xs => xs.filter(x => x.id !== id))} onClose={() => setCompareOpen(false)} />}
    {profile && <Suspense fallback={<p>選手詳細を読み込み中…</p>}><PlayerModal player={profile.player} teamName={profile.teamName} year={gs.year} saveId={gs.saveId} teams={gs.teams} onClose={() => setProfile(null)} /></Suspense>}
  </section>;
}
