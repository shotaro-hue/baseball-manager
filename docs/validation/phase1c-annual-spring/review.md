# 独立read-onlyレビュー

別コンテキストのレビュアーが依存調査・実装差分・保存経路・検証入口を確認。コード編集は依頼せず、指摘の具体的コード経路/再現を実装者が確認して修正した。

| 確認した問題 | 対応・根拠 |
|---|---|
| 年度跨ぎのpreviousが軽量metadataであり完全worldではない | 年度跨ぎだけ旧root + generation chunksを正式hydrateしてsource gateを審査 |
| 内部履歴採用が外部mutation guardで停止 | canAdoptを通過した内部adoptMatchHistory。旧年root保全とHook採用/coldを回帰 |
| 派生All-Star triggerと保存採用world比較の不一致 | 履歴本体を比較、triggerは正式日程からHookで導出 |
| FA/未契約球歴がcompact tailだけに追加される | 既存career generationへ同一commitのcareerEntriesとして渡す |
| 未契約年も雇用年数へ加算 | 旧所属/当年退団根拠を区別。既存未契約は年齢のみ年次更新 |
| receiptの球歴件数、全球団新人を自球団件数に表示 | 全市場年次処理後の件数・自球団加入数へ修正 |
| 小編成の不成立理由が見えない | 新年度画面に既存編成validatorの理由を表示。選手を補わない |
| 保存後採用失敗から復旧しても旧画面へ残る | 正式な保存済みplanから復旧後routeを選択。開始保存失敗にも復旧ボタン |
| 新シーズンの開始/目標がlegacy setterで無効 | scoped正式開始reducerと一度だけのreceipt、Hook/cold回帰 |
| start receiptの重複、joinIdsの欠落をcold検証が許容 | ID/年度・revision順と正式join集合の一致を審査 |
| 人的補償の比較が過去の最初の契約を取得 | 効力日のcontractEmploymentAtから移管後の雇用を取得 |
| 新archiveと新checksumの双方を改変すると元cohort消失を見逃す | 年度保存境界で元plan全文・元annualDraftProofを比較。具体的破損回帰 |

春syncエンジン・Hookの独立実行は初回7件、追加後8件成功。最終追加後の実装者focused検証は32件成功。最終read-only再確認で上記修正を確認し、レビュー範囲内で未解消の確定P0〜P2なし。実データ・ブラウザ・CI成功を独立レビューの自己申告だけで代替していない。
