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

## 最終再レビュー（2026-12-07）

`final_integrity_review`が最新の差分・正式入口・実データ結果をread-onlyで再確認。追加指摘も具体的な経路を確認して修正した。

| 確認した問題 | 対応・回帰 |
|---|---|
| 年度更新で既存clubFinance全文が消える | 全12球団の実記録を旧オフarchiveへ保存、元stateと全文一致、必須version/proof。coldでproof/archiveを消すdowngradeも拒否 |
| 大規模加入で毎回の全履歴再正規化が累積 | 単一隔離batch・既存spending snapshot、前後full inspect、各子の枠/floor/全年度支出。単件oracleと69→70/育成/FA/人的一致 |
| batchで単件の引退予約guardが抜ける | 各childに同じassertRetirementCommandCompatible、既予約選手の加入拒否を確認 |
| CIの既存direct bindingが履歴を採用しない | reducerにMATCH_HISTORY_FIELDSを含め、未記録のloader既定値もmatchHistorySnapshotで正規化比較 |
| handleNextYearのbool APIがobjectへ変化 | bool互換を維持し、詳細spring結果は専用adapterへ分離 |

レビュアー最終回答：「両修正を最新ソースで確認。batch加入ごとにnativeと同じ引退予約guard、全春receiptで財務archive version・proof・記録を必須化。対応cold破損回帰と44件成功ログを確認。レビュー範囲内で未解消の確定P0〜P2なし。」コード編集はしていない。

その後の目視確認で新年度目標の文字色・WebKit内の説明文収まりを当該画面だけ修正。ブラウザで3幅の実領域照合と画像を確認する。独立レビューの結論で実データ・ブラウザ・最終CIを代替しない。

追加の実Hub検証・seeded fixture・harness差分もread-onlyで確認し、新たな確定P0〜P2なし。契約選択の曖昧な部分一致を`新人の契約を確認`の完全一致に修正。製品ロジックはd02606ebから変更なし。春6件成功、最終HEADの同一CIで完全一致selectorも確認する。

## 保存互換のCI回帰修正

先行d02606ebの全unit CIが既存の年度閉鎖・FA再加入・過年度退団履歴保存の3件を検出した。原因は、導入前domain保存形式のtrusted-clock保存にも新春receiptを一律必須にしたこと。既存の151件migration/5件in-season releaseテストは無変更で維持し、両側が初期factory型・計画/receiptなし・stage new-season・annualDraftなし・1年先preseasonの場合だけ汎用saveの既存審査へ戻した。正式CASには例外を渡さない。native/過年度receipt/旧plan/履歴削除/複数年飛越の拒否を追加。関連4ファイル172件成功。

レビュアーが保存済みroot側の審査、同年度のreceipt/transaction prefix保全、正式openのplan+receipt追加、CASのstrict既定値をread-onlyで確認。『初期factory型は作成年代を識別しない』という説明上の注意を反映し、確定P0〜P2なし。修正後の最終sourceで実データsuffix、別processの全world/球歴照合、replay無変更を再検証して成功。
