# CPU Finance Health Implementation Plan

> 実装は本コンテキストで実施し、別コンテキストで独立レビューする。ユーザーの自律実装指示を優先する。

**Goal:** 同じ運営原資で初年度/翌年度を審査し、検証用50%policyによる編成不能を切り分ける。
**Architecture:** 既存annualBudgetPolicyの承認式を共用する初年度quoteと、既存profile収支を使う明示的producer。保存・通常進行の既定動作は変更しない。
**Tech Stack:** JS / Vitest / Vite-node
**Spec:** ../specs/2026-12-01-cpu-finance-health-design.md

## Global Constraints
schema1/DB5/公開OFF、保証/要求/受諾/留保審査維持、既存履歴不変、main push/merge禁止。

## Review Focus
不正/欠損入力拒否、初年度と翌年度の丸め/収益差、赤字保証保持、旧保存/receipt不変、profileは推定であること。

## Task 1: 同一承認式の初年度producer
- [ ] 初年度生成/翌年度整合/赤字と保証/正式支出拒否の回帰を追加しRED確認。
- [ ] annualBudgetPolicy.jsにquoteInitialAnnualBudgetPolicyを追加。既存approval計算と範囲生成を共用。
- [ ] annualBudgetForecast.jsにforecastInitialAnnualBudgetを追加。既存forecastClubFinanceから給与前差額を生成。
- [ ] 新候補の明示選択APIを追加。既存constructor・旧保存に自動適用しない。
- [ ] 対象テストGREEN、既存予算/更改/保存テスト確認。

## Task 2: 実データと拒否例の検証・提出
- [ ] 5seedのbefore/after比較、初期契約根拠と財務経路表、将来3/5/10年の検証限界を記録。
- [ ] 独立レビューで指摘を再現し修正。設計/SPEC/ROADMAP/CHANGELOGを更新。
- [ ] build/関連テスト、専用branchへpush、PR作成、同一最新HEADの必須CI確認。マージせず判断を待つ。
