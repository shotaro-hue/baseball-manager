# 回帰観点と根拠

新規ケースだけで制度全体を再実装せず、既存正式処理の回帰と組み合わせる。必須全suite/ブラウザーCIの最終SHAと結果はPRを正本とする。

|要件|主な回帰|
|---|---|
|CPU単独・複数CPU・多数球団|annualCpuMarket.test.js（実prepare-cpu-contracts→11CPU提示→37ターン、受諾1/lost10）|
|人間とCPU・異期日・同条件・配列順|cpuAcquisitionCompetition.test.js（固定回答、後発待ち、順序・cold JSON不変）|
|敗北解放・別候補再評価|annualCpuMarket.test.js / cpuAcquisitionCompetition.test.js|
|現年・将来年度不足・単年fallback|annualCpuMarket.test.js / annualCpuReinforcement.budgetReview.test.js / annualCpuReinforcement.test.js|
|支配下枠・累積案・確定新人・留保|annualCpuReinforcement.test.js / annualAcquisitionPreview.test.js / annualAcquisitionSpending.test.js / annualDelayedFaTransactions.test.js|
|A/B補償・翌春加入禁止|cpuAcquisitionCompetition.test.js / annualFaCompensation.test.js / annualFaPersonnel.test.js / annualOffseasonAcquisitions.test.js|
|育成・外国人|annualCpuMarket.test.js / annualCpuReinforcement.test.js / acquisitionDecisions.test.js|
|全球団見送り・空市場|annualCpuMarket.test.js / 実データ5seed（結果別記）|
|30/31/37・旧期限後|annualCpuMarket.test.js / acquisitionDecisions.test.js / useOffseason.turns.test.js|
|競争保存・cold再開・保存失敗/再試行|useOffseason.economyAcquisition.test.js / annual-journey.spec.js追加内部市場ケース / 実データCLI|
|旧annual・legacy|既存economy-save-migration / economyMigration / useOffseason.turns / legacy CPU回帰を維持。CPU記録のない保存へ推定生成しない|
|人間無断代行なし|annualCpuMarket.test.js / cpuAcquisitionCompetition.test.js。human requestはteamIdを受け付けず、CPU入口はmyIdを拒否|
|旧revision・別save/epoch・再実行|cpuAcquisitionCompetition.test.js / acquisitionDecisions.test.js / 既存turn/save barrier回帰|
|CPU固定記録/lost履歴の改竄|cpuAcquisitionCompetition.test.js（score/回答消失/勝者不一致拒否）、economyOverwriteIssue検査|
|checkpoint改竄拒否|checkpoint.test.js / cli.test.js（別プロセスでhash不一致を保存前に拒否）|
|年俸0の旧市場|annualCpuMarket.test.js。保存を破棄せず候補適格で見送る（独立P2のRED→GREEN）|
|旧A/B根拠欠落・元CPU再獲得・正常候補混在|annualCpuMarket.eligibility.test.js（実契約整理/ターン・30〜37・cold・不正world拒否）|
|旧CPU名簿の年齢未記録|annualCpuMarket.eligibility.test.js（正式回答評価の記録不能を理由付き見送り）|
|競争による回答保留・確認no-op抑止|AnnualMarketTab/AnnualContractTab.test.js、annual-journey.spec.js（Chromium/WebKit・cold・360/390/1440）|
|不要な全CPU見送り再評価|annualCpuMarket.test.js（cold hit、mutable変更で再評価）。独立レビュー済み|

合成fixtureは実データの供給/獲得件数へ加算しない。ブラウザー追加ケースは公開OFFの内部実ビュー/hookを使う。通常annual Worker/年度完走/実iPhoneの検証とは区別する。

追加統合回帰: 複数CPUの自動提示が1revisionでGSへ採用され、保存失敗/再試行/cold hydrate後も同じ提示・回答・人間名簿を保持することを`useOffseason.economyAcquisition.test.js`で確認。`annualCpuMarket.test.js`は11CPUのGS採用、batch root固定/一意ID、最新request検査、旧連番CPU記録の維持を検証。合成規模CLIも公開revision差とGS採用をassertする。
