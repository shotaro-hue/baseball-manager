# CPU reinforcement implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline; independent whole-branch reviewer at finish.

**Goal:** CPU来季補強需要と実行可能な契約案をread-onlyで返す。
**Architecture:** annual正本→来季名簿→既存比較→共通quote→球団内仮想計画。派生結果は永続化しない。
**Tech Stack:** JavaScript / Vitest / existing annual engine.
**Spec:** docs/superpowers/specs/2026-11-29-cpu-reinforcement.md

## Global constraints
schemaVersion1 / DB5 / gate OFF、main直接push/merge禁止、既存テスト削除/緩和/skip禁止。

## Review focus
- 確定加入と留保の混同、旧台帳の未記録区分
- 副位置の人数重複と外国人の即戦力過大評価
- 保証残債・将来年度・既存留保の欠落
- 全候補と同時獲得計画、追加後の捕手過剰
- mutable/cold入力の非変更、実データでの計算量

## Task 1: 来季編成と需要
Files: src/engine/annualCpuReinforcement.js / __tests__/annualCpuReinforcement.test.js
Interface: evaluateCpuReinforcements(state,{humanTeamId}) -> {ok,season,teams}; team report roster/needs/candidates/plan.
- [x] RED: 継続/満了/加入/未確定/重複/育成の正式台帳fixtureと人間除外。
- [x] 来季雇用索引、既存人数と能力比較、主位置の人数と副位置単一評価を実装。
- [x] GREEN: npx vitest run src/engine/__tests__/annualCpuReinforcement.test.js。

## Task 2: 候補・契約・計画
Files: same; shared annual quote implementation only if measured performance requires it.
Interface: candidate playerId/teamId/proposal/annualCosts/compensation/priority/status/reasons; plan distinct selected IDs.
- [x] RED: 先発対外野、捕手6、充足時改善、若手/年齢/期間、空市場/見送り。
- [x] RED: 当年/将来予算、70枠、新人/留保、A/B/C、同時候補。
- [x] 既存市場年俸/最低額、共通quote、金銭補償、非金銭人的リスク、仮想計画を実装。
- [x] GREEN: focused tests + annual acquisition/compensation/CPU regression。

## Task 3: 保存・実データ・文書・review/CI
Files: new integration test, docs/validation/cpu-reinforcement/*, ROADMAP/SPEC.
- [x] RED: 保存復元、旧annual、順序不変、入力非変更、通常12球団producer経路。
- [x] 実11球団の人数/需要/上位/条件/制約/見送りを記録。係数はこの結果で確認。
- [x] GREEN: focused tests + build。既存必須全セットは最終HEAD CIで確認。
- [ ] 専用branch push→PR→最終HEADの全14 checks確認。マージせず停止。
- [x] 独立reviewのP2 4件を作者側でも再現→回帰修正。

Ruling: 通常quoteの候補ごとの全状態検査は実データで100秒超。隔離済み状態の検査を共有し、同じ獲得/全年度審査を実行するpreviewを共通取引内に追加した。費用計算や保存正本は増やさない。
Ruling: 初期データの外野主位置は左翼へ集約されるため外野の共有層6人と3番手能力で比較する。位置別の精密な同時割当最適化は次工程の長期校正へ残す。

## Execution record
依頼とAGENTS.mdは合意済み範囲を再承認せず一括実装する指示。追加承認は挟まない。新規専用checkout/branchで作業。

## PR #567 予算レビュー修正
- [x] 両指摘を実行確認。新規8件中4件RED→GREEN。
- [x] 予備費を共通rows前後差へ限定、個別/計画の期間生成・審査・単年fallbackを共用。
- [x] 10ファイル244件・実11球団保存復元・旧HEAD同一入力比較・全計画の正式提示整合・build。
- [x] 別コンテキストの独立レビュー35件＋324境界、確定指摘なし。
- [ ] 最終HEADの必須CI全14チェック確認と既存PR本文更新。結果はPR本文を正本とする。

実データの補強人数/見送り理由は11球団とも同じ。中日の松本晴は先行補強後の追加価値で2→1年へ変更し、2028余力が3180万円増えた（留保3600万円減・最低人数費420万円増）。他の条件/予算は同じ。41/21/62人の球団は来季余力2/66/163万円で共通審査から拒否される。年度運営の不足は年度完走接続前の必須課題だが、今回の2修正とは切り分ける。
