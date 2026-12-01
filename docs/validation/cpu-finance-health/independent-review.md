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
