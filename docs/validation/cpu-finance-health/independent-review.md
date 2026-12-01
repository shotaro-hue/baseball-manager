# 独立レビュー

別コンテキストのレビュアーが main `004eb5f0` → 実装HEAD `244e5abf` の製品2ファイル、新規11回帰、設計・検証ハーネスを確認した。製品コードは変更していない。

## 結論

未解決の確定P0〜P2なし。これは初年度の収益根拠付き承認producerと明示policy候補のレビューであり、本番policy校正完了・年度完走・公開許可ではない。

## 指摘と対応

1. 設計レビューで、旧 `maxChangePercent:100` は無制限ではなく前年の0〜2倍であり、前年承認0から回復しないことを確認。明示 `null` だけで制限を外す実装と、旧100の結果を保持する対照回帰を確認した。旧保存の数値policyの意味は変わらない。
2. seed20261130のSB初期年俸723150万円、運営原資713208万円、差額−9942万円を独立計算。候補でもこの赤字を隠さないことを回帰で確認した。継続7件370000万円の期間は初期マスタの報道6件・公式1件であり無作為生成ではない。ただしモイネロ・オスナの年額は契約総額年平均のゲーム推定、徐若熙年額は未確認旧値であり確定支払額ではない。
3. 監査原本ではseed20261201のSB徐若熙だけ、候補policyでposting離脱が成立し、更改前入力が939→938件となる。既存の予算付きposting審査による内生効果なので、更改前の全選手入力同一とは報告できない。実装者へ通知し、比較はposting前の同一入力と、posting後の差へ分けるよう指摘した。

## 独立検証

- `npx vitest run src/engine/__tests__/annualOperatingBudget.test.js src/engine/__tests__/annualBudgetPolicy.test.js src/engine/__tests__/annualBudgetForecast.test.js`：3ファイル84件成功（32.30秒）。欠損、重複、全年度範囲、増減、負原資、保証赤字、数値policy維持を確認。
- 別の実入力probeで初年度producerの乱数呼出しを例外に置換して実行：乱数消費0。入力のJSON完全同値、球団配列逆順で出力一致、型衝突ID、欠落/重複forecast、不正金額、設定欠落の拒否を確認。96承認行の生成は1回34.6ms（環境依存、性能保証値ではない）。
- 改修前製品ファイルhashを確認した時点で `renewalFixture` から実生成した旧CPU更改receipt・world（原本SHA256 `48f806391629f2d753545c767c4a9b0ef9ad2bb610c5a4733a80fa90c3dcf298`）を新コードで検証。JSON後のvalidate成功、`replayed:true`、world完全同値を確認。
- 候補policyの実12球団worldを `saveGame` → fresh localStorageオブジェクトの `loadGame` → 再保存 → 再load。fake-indexeddbを使用し、nullを含むcontractEconomyと翌年度forecastの完全一致を確認。旧実生成worldも同じ保存・読込・再保存・receipt replayで保持。これはブラウザ実機のcold起動ではなく、Node上の保存APIとキャッシュを分離した検査。
- 5seedのbefore/after圧縮原本を独立読込。closed/open/retired/demandsまで全55CPUの人数・ポジション・旧給与・clubFinanceは一致。posted段階の名簿入力差は上記1件だけ（その後の更改結果には多数の差が生じる）。給与/能力/成績の変更をpolicy差へ紛れ込ませていないことを確認。
- `resources.js` は初期名簿/商業条件を固定した10日程年の感度検査と明記され、3/5/10年の試合・成長・世代交代・市場・財務決済の連続運営を証明しない。

## 残る制約

初年度SBの不足、一部球団の大量育成流出、高額選手維持と補強市場の需給、実試合成績に基づく複数年度年俸の安定性は、この予算producerだけで完了とはできない。正式年度更新未接続、通常プレイlegacy、annual公開OFFを維持する。最終提出HEADの必須CIは実装者が別途確認する。

## CI #765の既存乱数fixture失敗と修正の再レビュー

CI対象 `117471fe` の `postingMarketInputs.test.js` 既存ケース1件失敗を別コンテキストで調査した。`postingUiWorld({realRoster:true})` は乱数最適化後の一軍先頭選手を選ぶため、球歴未記録選手でも `saved-career=true` を要求する入力不備があった。製品の `postingMarketInputs` は、前年/前々年の保存球歴がない場合に `saved-career` を返さず、正しく動作している。製品・fixture・対象テストがbaseからCI失敗HEADまで未変更であることを確認した。

- 既存fixtureに選択専用の任意 `realPlayerId` を追加する差分と、当該テストだけ中村悠平ID `npb:51255118` を明示する差分をレビュー。デフォルトの先頭選択は不変。一軍・二軍双方から指定支配下選手を探し、不在なら明示失敗する。
- 元のassertはすべて保持し、球歴未記録の矢野泰二郎 `npb:43145150` について、球歴空・performanceは当年だけ・名簿非変更という対照を追加。テスト削除・期待値緩和・skip・timeout・retry変更ではない。
- seed20では旧選択が矢野となり元assertがREDになる記録を確認。修正後の対象11件＋予算11件の22件GREEN記録、fixture利用・市場関連7ファイル123件GREEN記録を確認した。
- 独立probeで両実在選手の正式申請→承認→資格→評価を実行し、中村は `saved-career=true` / 年度 `[2026,2025,2024]`、矢野はfalse / `[2026]` を確認した。
- 新fixtureをseed20と別seedの双方で独立実行し、矢野の一軍/二軍配置が異なっても明示選択は成功すること、指定不在IDは失敗すること、デフォルトseed20選択は矢野のままであることを確認した。
- 財務製品2ファイルは実装レビュー時 `244e5abf` と同一。追加差分による未解決確定P0〜P2なし。最終HEADの必須CIは再実行結果を別途確認する必要がある。

## CI #766の財務E2E失敗と確認フォーカス同期の再レビュー

HEAD `133f0398` のmobile-webkit・1440px価格確認ケースが、確定操作後も変更前と同じ保存hashになった失敗を独立調査した。`test.trace`、`0-trace.trace`、filmstripとerror-context、`FinanceActions`、`useGameState`、保存queueを照合。期待する確定結果が出ず、確認パネルと自動価格が残っていることを確認した。保存競合が原因とは断定しない。

- 第一確認では見出しの `toBeFocused()` が既に存在する一方、第二確認はパネルを開いた直後に確定ボタンをクリックしていた。`FinanceActions` は `useEffect([priceConfirm])` で見出しへfocusするため、第二確認にもその準備完了を確認するassertを追加する2行差分をレビューした。保存hash、確定後UI、保存再読込、pageerrorの既存assertはすべて保持されている。
- traceではcall@1843のDOMによるクリック座標決定・実行と確認パネルの描画更新が並行していた。ただしscrollTop変化や正確なイベント配送機序までは立証できない。表示画像から一度推定した「後描画でボタンが315pxへ移動した」という座標解釈は誤りであり撤回した。実jpegは800×500で、CSS座標へ正しく換算すると後描画の確定ボタン中心539pxは採用点 `(375,539.39)` と一致する。根拠はfocus/描画準備の同期不足という仮説までに限定する。
- 修正前ローカルWebKit1440px単体は1回成功しており、ローカルで失敗を再現したとはしない。RED根拠はCI #766に保存された実失敗である。
- 修正後の360/390/1440px×Chromium/mobile-webkitの6件は全成功（2.0分、1 worker、retry0、exit0）。実行元ソースと提出予定ソースのSHA256一致 `38540b58bbb54c3b6c38a07e62464916c133ada6ea3b79f42c1673b0fa0f5a68` を確認した。
- ローカル環境対応は既存設定を継承しWebKit v2215実行パスだけを指定する一時設定であり、CI設定・製品ソース・保存方針・assert・timeout・retryを緩和していない。追加差分による未解決確定P0〜P2なし。最終HEADの必須CIは改めて確認する必要がある。
