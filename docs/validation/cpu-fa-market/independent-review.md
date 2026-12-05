# 独立レビュー

2026-12-05のレビュー追加修正は[旧セーブ適格条件・回答保留の記録](review-fixes.md)を参照。別コンテキストで年齢欠落の追加P2を再現し、共有事前評価と契約画面を含む修正後に確定P0〜P2残件なし。

起点03697252、core対象4b08c05fとCLI作業差分を別コンテキストのレビュアーが確認。AGENTS/設計/計画と実データ入口scripts/annual-played/path.jsを渡し、P0–P2整合性・性能・保存を対象とした。レビュアーは製品コードを変更していない。

## 確定P2と修正

旧保存でも合法な市場年俸0をread-only評価が最低420へ補正しavailableとする一方、共通正式提示は元年俸>0を要求して拒否した。CPU producerがその拒否をラウンド失敗へ昇格し、正式CPU契約整理後の第0ターンが進まなくなることを独立に再現。

`annualCpuReinforcement`の候補適格条件を既存正式提示と揃え、年俸0を`market-salary-missing`で見送る。セーブ自体・人間の既存提示規則は変更しない。新回帰`passes over a legacy zero salary listing instead of blocking every CPU market turn`のRED（提示失敗）→GREENと既存補強回帰を含む43件成功を確認した。

## 他の確認

- レビュアーのcore新規テスト17件成功。
- 後発の強い人間提示の期日を待つ状態から、取消後CPU受諾、差替後CPU受諾/旧提示replaced/新提示lost、留保解放と保存履歴拡張を独立確認。
- 共通競争/lost証跡/固定回答/旧kind互換に他の確定P0–P2なし。
- 全suite・実5seed・ブラウザー・通常規模追加性能は実装側の検証を別記し、レビューだけで成功扱いしない。

## 追加性能差分の独立確認

実データで供給27人に対し提示0のラウンドがあり、同一見送りを全ターンで全11球団に再計算していた。`offerCpuMarket`へ全plan空の時だけ内容一致で再利用するbounded memoを追加。keyは全年度spending/roster/draft/加入待ち/faPool/乱数root/編成方針を含む検証済state、myId、decisions。評価に使わないturn/revisionだけを除く。toAnnualStateはhit前も毎回実行し、実提示・受諾はcacheしない。

新しい性能差分を同じ別コンテキストへ限定再依頼し、cold hit / mutable invalidation / salary0を含む11/11成功、確定P0–P2なし。速度/メモリの通常規模測定は実データCLI側に記録する。

## 同勝数の順位評価（2026-12-04 再開後確認）

実装側で同条件の2球団を再検証し、既存winsのstable sortへID順のteamsを渡すとwinning志向100でscore87/72の差が出る問題をREDで確認。新規市場提示だけ、提示球団を先頭にしたteamsを既存評価へ渡し、「1＋同leagueで勝数が多い球団数」という共有順位にした。contract.js/更改/要求額規則は変更せず、保存済みscore/期日を再計算しない。関連3ファイル44件GREEN。

新しい別コンテキストのレビュアーが重点差分を独立確認し、competition9/9と独立probe2/2成功、確定P0–P2なし。probeは非首位の同勝数について提示順/配列順/ID集合を入れ替える全4組で共有2位・score72/72を確認。旧順位の87/72を持つ保存をJSON復元後に正式回答し、評価/期日維持・accepted/lost・economyOverwriteIssue=nullも確認した。製品コードはレビュアーが編集していない。全suite/実5seed/ブラウザー/最終CIは実装側の別検証とする。


## 複数提示のUI採用（最終統合P2）

最終GS接続確認で、複数CPU提示がrevisionをN増やす初期案はgameStateReducerの「1操作はroot+1」という採用条件に合わないことを実装側が再現。11CPUの純粋world/DB検証だけでは見逃した。新しい実hook回帰でも、保存書込失敗の後に正常保存を再試行してもok=falseとなるREDを確認した。

CPUバッチでは入力requestのsaveId/epoch/最新revisionを厳密確認し、各native offer-fa審査は最新candidateのまま実行する。保存request/proposal IDだけbatch開始revisionを使い、market/turnはroot+1で公開する。全体のGS採用・save barrier・validatorを緩和せず、旧連番CPU requestや固定評価・期日は維持した。engine回帰37件+turn等31件成功。実hook回帰を含む20件もGREEN（旧root保持、再試行、単一revision、cold hydrate、受諾1/lost1、人間不変）。

別コンテキストのレビュアーがこの追加3製品ファイルをGS/保存拡張と照合し、46/46成功、確定P0–P2なし。11CPUのGS採用、一意ID、旧[0,1]記録、stale/変更条件拒否、通常exact replayを確認した。実5seedは全て0提示なので、その正式world/予算/球歴の結果はこのバッチ変更で変化しない。非空合成のdirect/resume証跡は修正後sourceで更新する。
