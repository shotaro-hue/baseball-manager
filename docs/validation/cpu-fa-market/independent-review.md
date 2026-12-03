# 独立レビュー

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
