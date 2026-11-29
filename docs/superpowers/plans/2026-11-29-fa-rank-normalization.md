# FA Rank Normalization Implementation Plan

> Execute inline with superpowers:executing-plans and TDD; independent final review.

**Goal:** 同額年俸でも安全にFAランク確定とCPU契約整理を進める。
**Architecture:** 既存annualFaDeclarationsへ任意の版付き順位根拠を追加。旧証跡は旧方式で検証する。
**Tech Stack:** JavaScript / Vitest / existing annual persistence / GitHub Actions.
**Spec:** ../specs/2026-11-29-fa-rank-normalization.md

## Global Constraints
保存互換最優先。正式台帳が唯一の正本。schema1/DB5/公開OFF/legacyを維持。main push/merge禁止。テスト削除/skip/timeout/retry緩和禁止。

## Review Focus
- 旧contextが存在する当年への追加宣言は旧rank/receiptを変更しない。
- 残高ではなく累積日数を比較し、年齢表示の変更で順位を変えない。
- 退団/更改/複数年/外国人/育成を含む締め年度台帳から同じ母集団を作る。
- cold入力と壊れたsnapshotで推計の再生成や検証省略をしない。
- CPU後半の不正データも全体を未変更で拒否する。

## Task 1: 順位と旧証跡
- [x] 旧mainで実際に作成した版なしFA証跡fixtureを保存する。
- [x] 境界/3人以上/並替/日数/年齢/ID/複数宣言/異常/旧証跡の回帰を追加しREDを確認。
- [x] annualFaDeclarationsのruleVersion:2 snapshot作成・検証・共通順位判定を実装。
- [x] 対象テストGREEN、旧保存のdeep equalityとoverwrite保護を確認。

## Task 2: CPUと保存
- [x] 既存境界拒否ケースを成功回帰へ更新し、別の異常ケースで一括原子性を維持。REDを確認。
- [x] 保存失敗/retry/reload/replayに同額を含め、実12球団整理と自球団不変を確認。
- [x] 変更前後の同一入力を計測し、保存検証の性能影響を記録。

## Task 3: 検証と提出
- [ ] 関連テストとbuild、既存E2E/全単体統合は同一HEADの必須CIを使用。
- [x] 別コンテキスト独立レビュー、再現可能な指摘のみ回帰と修正。P1/P2計3件をRED→GREEN。
- [ ] ROADMAP/検証記録/PRへ出典、互換、性能、限界を記載し全必須CIを確認。マージしない。

## 実行判断
- ユーザーは合理的な実装方式の選択と独立レビューまで一括委任。追加の設計承認は要求しない。専用clone/feature branchでinline実装し、別コンテキストの最終レビューを使用。
- 枠免除外国人のFA分類は公式規約と実データの再現に基づく限定追加。市場検査の互換分岐だけを追加し、登録枠/人的候補ルールまで拡大しない。
- 現行制度改定全体は本件へ無条件に拡張せず、既存債務を壊さない年度別policyの課題として記録。
- 既存テストの制限時間/retry/skip/対象は維持。検証の最終結果と最新HEADは提出PRが正本。
