# CPU編成健全性 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** CPUの正式契約整理で必要な戦力の前に先着順で予算を消費しない。
**Architecture:** 選手側条件と共通審査を維持し、確定来季名簿から審査優先度を導出する。新台帳や予算変更なし。
**Tech Stack:** JavaScript/Vitest/Vite、既存annual reducer。
**Spec:** docs/superpowers/specs/2026-11-30-cpu-roster-health-design.md

## Global Constraints
schema1/DB5/公開OFF、70枠、保証・留保・正式審査を維持。既存テスト/CI設定を緩和しない。main直接push/merge禁止。

## Review Focus
既存future契約の役割計上、外野の共有、審査拒否時の架空人数加算、育成満了/FA資格、receipt再読込。

### Task 1: 更改審査順序
- [x] 実reducerの回帰で高額ID先着/育成先着が必要支配下を失わせるREDを確認。
- [x] `annualCpuContracts.js`の候補条件生成を共用し、`annualCpuRenewalPriority.js`で確定名簿/役割/受諾可能費用から次の対象を選ぶ。正式提示/受諾は既存子取引。
- [x] 関連CPU契約/補強/予算/保存回帰でGREEN。旧receipt replay非変更、人間非変更。

### Task 2: 実データと記録
- [x] `docs/validation/cpu-roster-health/audit.js`で5seed修正前後、全段階・全CPU・個別選手/8年負担を取得。実データ保存テストも実行。
- [x] 設計/ROADMAP/CHANGELOG/検証README更新。
- [ ] 別コンテキスト独立レビュー、確定指摘のRED/GREEN、build/最新HEAD必須CIを確認。PRを作成しレビュー待ちで停止。

## Progress / rulings
調査済: #567と同じ11球団結果を再現、初期関連14件成功。作業専用clone/branchで既存作業に干渉しない。依頼書の明示自律実装に従い選択/設計再承認は求めない。

Task 1: complete — 3件RED→GREEN、関連151件成功、共通名簿抽出後の実11球団/cold保存と関連50件成功。追加の上限/年齢/保証赤字を含む13件成功。build成功。
Ruling: 50の絶対優先は試行でロッテ62→54へ悪化したため、50未満の価値0.5倍の費用比較へ変更。50の境界をまたぐ高額先行を防ぎ、品質と費用を両立する。将来の長期校正は未完了。

Task 2監査: complete — 5seed55CPUの上流/選手入力同一をcompare.pyでassert、人数悪化0。平均+2、保証赤字SB7人×2/19人は残る。独立レビュー61件/旧receipt実生成/保存replay成功、製品SHA256を照合し一致。PR/最終HEAD CIは提出後に確認する。
