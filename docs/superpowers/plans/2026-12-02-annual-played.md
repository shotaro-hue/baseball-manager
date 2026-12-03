# Annual played validation Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 実試合から到達可能な正式年度末まで再現可能に検証する。
**Architecture:** 既存batch/playoffを再利用するCLIと集計を分離。batchのannualにおける旧財布/取引経路を遮断する。
**Tech Stack:** JavaScript, Vite SSR/vite-node, Vitest, fake-indexeddb.
**Spec:** docs/superpowers/specs/2026-12-02-annual-played-design.md

## Global Constraints
schemaVersion1 / DB5 / 公開OFF、既存テスト維持、mainへのpush/マージ禁止。既存正式台帳/正式予算/要求/受諾を維持。

## Review Focus
- annual batchでlegacy移籍が台帳を迂回しない。
- home/away両球団の収支と給与前原資が二重計上されない。
- 成績/二軍欠場/登板負荷を隠さない。
- cold保存後の段階/乱数/replayが一致する。
- 未接続の翌春やCPU正式市場競争を完成扱いしない。

### Task 1: batchのannual安全性
- [x] 回帰: 旧移籍generator非呼出、給与余力維持、収支更新、legacy正常、入力非変更。
- [x] REDを実行し、最小修正して関連回帰GREEN。
### Task 2: 実行経路と集計
- [x] scripts/annual-played/へ検証経路・集計、scripts/validate-annual-played.mjsへCLI。
- [x] 初期生成/明示policy→143round→正式playoff→open→引退→成長→posting→CPU整理。各保存境界でcold/replayを検査。初期/期中再開も検査。
- [x] 代表seed、成立後同5seed。全12球団/費用分類/名簿/FA判断/計測をJSON出力。
### Task 3: 提出
- [x] 接続表/前回差分/優先順位/未実施を報告しSPEC/ROADMAP/CHANGELOG更新。
- [x] 独立レビュー、指摘再現/修正、buildを完了。

提出ゲート: 最新HEADの必須CI結果はPR本文に記録し、確認後はマージせず停止する。

進捗/実装判断は検証READMEへ記録。ユーザーの自律実行指示とAGENTSに従い追加承認待ちは設けない。

### PR #570 review: comparison coverage
- [x] 保存契約・入力依存・正規化を照合し、旧signatureの12検出漏れを回帰で再現。
- [x] 検証専用worldComparison、root/team全永続情報、bucket分離、既存正規化とcomponent診断を実装。
- [x] 正規化正常例・実save/load回帰、代表20261129通し/regular-12別プロセス再開と球歴/replayを再検証。
- [x] 独立レビューと記録を完了。既存PRへ反映し、同一HEADの必須CI結果をPR本文へ記録して停止する（マージ禁止）。
