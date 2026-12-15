# Baseball Manager — アーキテクチャと設計判断

2026-12-15 / 照合基準 main `2ed9d39f`（#580 / 文書#582 マージ済み）と#581の経営統合差分。本書は実装先と責務を見つけるための索引・設計判断の原則であり、仕様や開発順序の新たな正本ではない。[ROADMAP.md](./ROADMAP.md)（目標・順序・受入）、[SPEC.md](./SPEC.md)（現行仕様）、[AGENTS.md](./AGENTS.md)（開発運用）を優先する。過去の詳細設計は参照資料とし、現行コードで照合する。

## 1. 変更の起点と共通境界

```mermaid
flowchart TD
    UI["App / 画面"] --> H["useGameState / useOffseason / useSeasonFlow"]
    H --> E["annual: world adapter / 共通取引 / 年間進行"]
    E --> D["契約台帳・支出審査・編成・試合のドメイン"]
    H --> W["Worker: 試合候補・履歴計算"]
    W --> E
    E --> C["候補検証・共通保存確定"]
    C --> S["IndexedDB / 保存世代・履歴"]
    C -->|"確定・復旧後の採用"| H
    H -.-> L["legacy: 既存処理（移行まで維持）"]
```

概念図であり、すべての呼出しを列挙したものではない。annual と legacy はセーブ単位で区別される。現時点の一般annual公開はOFF。annual側の未接続機能が旧方式へ黙ってフォールバックすることを許さず、legacyの既存動作は保全する。

| 責務 | 現行コードの入口・利用先 | 設計時に守る境界 |
|---|---|---|
| 操作・表示 | [App](./src/App.jsx)、[useGameState](./src/hooks/useGameState.js)、[useOffseason](./src/hooks/useOffseason.js)、[useSeasonFlow](./src/hooks/useSeasonFlow.js) | UIは入力・表示、Hookは操作制御。画面独自の取引ルールや永続正本を作らない |
| 契約と取引 | [contractEconomy](./src/engine/contractEconomy.js) の toAnnualState/fromAnnualState・quote/reduce、[annualTransactions](./src/engine/annualTransactions.js) | 契約の正本は engine.spending.ledger（[contractLedger](./src/engine/contractLedger.js)）。給与・期間・効力日・保証は台帳から扱う |
| 予算と収支 | [annualSpending](./src/engine/annualSpending.js)、[annualBudgetPolicy](./src/engine/annualBudgetPolicy.js)、[clubFinance](./src/engine/clubFinance.js) | 年度別支出許可と実際の収支を分離。annualの team.budget は残余力の投影であり、独立財布ではない |
| コーチ・球場投資 | [annualStaff](./src/engine/annualStaff.js)、[coachPolicy](./src/engine/coachPolicy.js)、[annualClubCosts](./src/engine/annualClubCosts.js)、annualSpending | コーチ正本は既存contractEconomy.staffContracts、球場費は既存oneOffCosts。年度担当/費用/球場Lvを同じ正式候補で保存し、teams.coachesとbudgetへ投影。解任で確定年俸を消さず、旧未確認データは保留する |
| 所属・登録枠 | world.teams / faPool、[rosterCapacity](./src/engine/rosterCapacity.js)、共通取引 | 現在の配置はteams、雇用・区分・効力日は契約台帳。加入待ちも含め共通審査し、両者を同じ候補で照合する |
| ドラフト・市場 | [annualDraft](./src/engine/annualDraft.js)、[economyDecisions](./src/engine/economyDecisions.js)、[annualCpuMarket](./src/engine/annualCpuMarket.js)、[annualFaCompensation](./src/engine/annualFaCompensation.js) | ドラフト結果の正本はoffseasonPlan、契約回答はcontractEconomy.decisions等の正式記録。画面・通知・CPU用に別の確定台帳を設けない |
| 年間進行 | [annualGameProgress](./src/engine/annualGameProgress.js)、[annualPostseasonProgress](./src/engine/annualPostseasonProgress.js)、[annualOpenOffseason](./src/engine/annualOpenOffseason.js)、[annualSpring](./src/engine/annualSpring.js) | clock/cycle・年度境界・receiptを利用。通常/まとめ/自動で処理の意味を揃え、成長・加入・成績保存を重複実行しない |
| Worker | [seasonBatchWorker](./src/workers/seasonBatchWorker.js)、[seasonProgressProtocol](./src/workers/seasonProgressProtocol.js)、[annualGameProgress](./src/engine/annualGameProgress.js) | Workerは候補計算。saveId/epoch/revision/session等の照合を迂回せず、古い・別セーブの応答を採用しない |
| 保存・復元 | useGameState の commitEconomyOperation、[economyPersistence](./src/engine/economyPersistence.js)、[saveload](./src/engine/saveload.js) の commitEconomyCandidate・recover・load | 関連する変更と履歴を同一候補として検証しCAS（期待する保存世代との照合）で確定。失敗時の元状態と確定後の復旧を区別する |
| 旧セーブ・履歴 | [economyMigration](./src/engine/economyMigration.js)、[careerGenerations](./src/engine/careerGenerations.js)、[persistentDataStore](./src/state/persistentDataStore.js) | 移行は規定境界で扱い、読込だけで不足情報を捏造しない。表示・通知の再生成で取引を再実行しない |

人間・CPU・自動操作で判断方針は異なってよいが、成立条件・予算・登録枠・保存の意味は共通にする。見積は状態を変更せず、確定は最新状態を再審査する。

## 2. 将来機能から逆引きする

以下はROADMAPのPhase 1〜5と現行責務の対応であり、追加実装の承認や新しい着手順序ではない。必要な拡張は機能着手時に確認し、使う予定のない汎用基盤を先行実装しない。

| 機能・目的 | 最初に調べる既存基盤 | 設計段階の注意点 |
|---|---|---|
| 年間完走・戦術/委任 | annualGameProgress、annualSpring、Worker境界 | 別の進行エンジンを作らず、入力選択の差と確定ルールを分ける |
| 長期運営・CPUのバランス | annualSpending、annualBudgetPolicy、[annualCpuRenewalPriority](./src/engine/annualCpuRenewalPriority.js)、[annualCpuReinforcement](./src/engine/annualCpuReinforcement.js) | 共通審査を弱めず、実データの複数年運営で供給・費用・編成を校正する |
| 保存・実機・復元 | saveload、economyPersistence、careerGenerations | rootだけで完全復元とみなさない。候補・履歴・保存世代・性能をまとめて評価 |
| 中長期編成・再建 | 契約台帳、年度予算、[rosterPlanning](./src/engine/rosterPlanning.js)、[organizationNeeds](./src/engine/organizationNeeds.js) | 計画値と確定契約を分離。新しい編成方針で給与や人数を直接書き換えない |
| スカウト・ドラフト | [draftReports](./src/engine/draftReports.js)、annualDraft、offseasonPlan | 情報精度と選手の真値を区別。再読込で再抽選しない。獲得・加入は共通取引へ |
| 育成・コーチ | [annualYearEndGrowth](./src/engine/annualYearEndGrowth.js)、[farmProgression](./src/engine/farmProgression.js)、既存スタッフ・予算 | 年度・選手・実戦機会・費用を対応させる。成長の二重適用を防ぐ |
| 選手心理・球団との関係 | [player](./src/engine/player.js)、[salaryDemand](./src/engine/salaryDemand.js)、既存通知・契約回答 | 同じ心理指標を複製しない。契約の成立条件と評価・選好を分ける |
| トレード・外国人補強 | annualTransactions、[tradeTransaction](./src/engine/tradeTransaction.js)、[annualAcquisitions](./src/engine/annualAcquisitions.js) | 評価・交渉の高度化と成立審査を分離し、CPU/人で別の台帳を持たない |
| 施設・球団史・人気・オーナー | clubFinance、年度予算、[fanSentiment](./src/engine/fanSentiment.js)、careerGenerations | 施設効果と費用を同一操作で扱い、過去の記録を消さない。独立財布・重複履歴を避ける |

## 3. 現在の構造的リスクと扱い

- **二重経路:** annual/legacy併存が最も明確な移行コスト。#580で通常自動・まとめ・特殊日程・PSから翌年度初戦を内部接続したが、戦術/全委任・人向けCPU新規提案・一般有効化等は未完。移行・互換性を確認する前に旧経路を削除しない。
- **経営操作:** #581のコーチ・球場投資は既存正本/審査/CASへ統合する。旧スタッフ給与が未確認のannual保存は元情報を残して変更保留。新規CPU採用戦略や施設/能力追加は別工程であり、既存の年度支出・効果・保存境界を再利用する。
- **変更集中:** useGameState/useOffseason/useSeasonFlow/annualTransactionsは複数の責務境界に接する。修正漏れや重複・性能悪化の具体的証拠があるときに該当範囲を改善する。ファイル行数だけで分割しない。
- **長期・性能:** 翌年初戦の検証と10年連続運営/実iPhone/完全復元の受入は別。年度進行や保存の共通処理を変えるときは代表実データ経路・失敗・再開を確認し、性能のNode値を実機値とみなさない。

この節は静的な構造・既存報告に基づくリスクであり、新規バグの確定や追加リファクタリングの指示ではない。

## 4. 設計の分岐点で判断する

新機能・主要仕様変更を始めるときは、AGENTSの実装前調査の一部として、次の観点を既存の計画/PRに短く残す。

1. **価値と境界:** 何を実現するか。変更対象の正本・更新元・参照先・人/CPU/年度/保存への影響は何か。
2. **再利用と依存:** 既存APIを使えるか。ROADMAPにある具体的な後続機能も同じルールを必要とするか。例外経路や重複正本を増やさないか。
3. **代替案:** 既存機能の直接再利用、既存基盤の小さな拡張、機能内の局所処理を比較し、今回の実装・将来の移行/維持コストに見合う方法を選ぶ。共通化の根拠がなければ局所処理を選び、未確定の将来機能は実装しない。
4. **検証と更新:** 代表的な実際の利用経路から早期に確認する。責務・正本・主要境界が変わるときだけ本書の該当箇所を更新する。

重要な新規境界や正本変更は、高リスク変更に対する既存の独立レビューを設計段階にも利用する。単なるUI調整・局所修正・文書には追加の設計書やレビュー工程を課さない。既存CI・保存互換・実機受入を弱めない。

詳細参照: [GM-01接続設計](./docs/superpowers/specs/2026-10-30-gm01-a1-integration-design.md)、[全体改革青写真（履歴）](./docs/REFORM_BLUEPRINT_V1.md)。本書を根拠に未依頼の改修を開始しない。
