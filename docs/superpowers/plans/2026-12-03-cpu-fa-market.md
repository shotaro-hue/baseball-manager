# CPU FA Market Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans; independent CLI/report work may use dispatching-parallel-agents.

**Goal:** CPUと人間が共通正式市場で競争し、ターン/契約/予算/保存が整合する。
**Architecture:** 既存offer-fa/accept-fa/lost留保処理と固定回答記録を拡張。ターン内でCPU提示→共通回答を一candidateへ集約。
**Tech Stack:** JavaScript/Vitest/React/IndexedDB/Vite CLI.
**Spec:** docs/superpowers/specs/2026-12-03-cpu-fa-market-design.md

## Global Constraints
schemaVersion 1 / DB5 / annual公開OFF。legacy維持。既存テスト/CI/timeout/retry不変更。人間判断を代行しない。main push/merge禁止。

## Review Focus
- 競合自動lostとdecision履歴/保存extensionの一致
- 異なる回答期日・差替・取消時に先着順が勝たない
- pending/新人の累積予算・枠と正式再審査
- 旧annual回答の固定値と新CPU記録の改竄検知
- 空市場/見送り時の反復と長期性能

### Task 1: 共通市場回答
- [ ] acquisitionDecisionsのCPU提示入口と共通回答をRED→GREENで実装。renewal validatorにCPU種別互換。lostは勝者受諾receipt根拠、メールは人だけ。
- [ ] 複数CPU/人・異期日・順序変更・取消・補償・cold JSONの回帰を確認。

### Task 2: ターンCPU producer
- [ ] annualCpuMarket.jsのCPU評価→正式提示をRED→GREEN。evaluateCpuReinforcementsの対象filterと既存plan再利用。
- [ ] economyDecisionsの回答前接続。30/31/37、空市場、再評価、自球団非代行、予算/枠回帰。

### Task 3: 保存/UI/実測
- [ ] 既存barrier経由の保存失敗/再試行/冷再開と人lost表示を検証。
- [ ] CLI市場ターン/report/checkpoint hashを回帰追加。5seedと途中別プロセス再開を実行、供給原因・#570比較を記録。

### Task 4: 独立レビューと提出
- [ ] SPEC/ROADMAP/CHANGELOG/検証資料を更新。
- [ ] 独立レビューの確定P0-P2を回帰で修正。build/関連テスト、最新HEAD必須CIを確認してPR提出。停止。
