import { unavailableReason } from '../engine/unavailableFixture';

export function UnplayedResultNotice({result,teams=[]}) {
  if(!result?.outcome)return null;
  const won=result.won??(result.score?.my>result.score?.opp);
  return <div role="note" className="history-record-note">
    <strong>{result.outcome==='no-contest'?'双方不成立（日程消化・勝敗なし）':won?'不戦勝':'不戦敗'}</strong>
    <p>{unavailableReason(result,teams)}</p>
    <p>試合は開催していません。個人成績・打球記録は加算しません。</p>
  </div>;
}
