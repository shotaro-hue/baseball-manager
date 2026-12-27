# 共通基盤性能改善 — #586からの分離・引継ぎ

**最新:** #587はmain `0699ee4` へマージ済み。[#587最終検証](./final-verification.md)（match-history 80/80成功・CI全体failure維持）と[#586再統合](../phase2d-three-year-played/reintegration.md)を参照。以下の分離/継続調査時点の状態は履歴として保持する。

**継続調査の最終結果:** [対象データ量・保持期間・保存chunk](./structural-followup.md)。CI848は17成功/2失敗/1キャンセル。追加方式は不採用、#587の製品HEADは284b7236のまま。以下は引継ぎと既存採用差分の記録。

2026-12-26。開発者の分離指示に基づく。目的は年度・履歴の増加に伴う負荷を構造的に減らすこと。
**実装済みの局所改善と引継ぎ記録。会見5秒検査は未達であり、性能改善全体の完成・マージ可能を示さない。** 開発者の実装着手指示に従い、元Cloud限定データの未回収を明示したまま、回収済み最終戦fixtureで進めた。追加の実測・安全性確認は [implementation.md](./implementation.md) を参照。

## 起点と保持対象

- remote main: `30345e27204f532b302609e790faf4be094243ff`（#585マージ）。AGENTS.md、ROADMAP、ARCHITECTUREの保存/履歴/共通取引、Phase 2-A/Bの検証・不採用理由、既存archive-retention設計と現行コードを確認した。
- 独立ブランチ: `perf/long-term-foundation`。#586の製品差分を取り込まずmainから作成。今回の製品変更は本ブランチの独立PRでレビューする。#586のコードへ追加しない。
- [#586](https://github.com/shotaro-hue/baseball-manager/pull/586): Draft、未マージ、HEAD `8cb897e4eb085f8d650817eab3ac74bb54ad604a` を保持。製品コード/テスト/fixtureは変更しない。必須CI847は18/20成功という既存報告を引き継ぎ、合格へ読み替えない。
- [分離前PR本文](./inherited-pr586-body.md) を取得時のまま保全した。未push調査の公開済み要約を含むが、元ファイルの回収とは区別する。
- 3年の本体611、境界profile、30世代監査は操作/再実行していない。3/5/10年連続運営は今回の全工程で実施しない。

## 証跡の所在と回収状況

| 対象 | 状態・取得方法・保持期間 |
|---|---|
| #586の実装、runner、既存検証集計/画像 | Gitの `8cb897e4`。`docs/validation/phase2d-three-year-played/` は同PRのtreeを参照。参照checkout `/workspace/pr586-preserved/` も用意した |
| 未push `ci847-performance.md`、`common-foundation-attempt.md`、小集計JSON、README/ROADMAP差分 | **元Cloudのみ。未回収**。公開本文の要約は本ディレクトリへ保全。ファイル本文・未push差分の同一性は確認できない |
| 実3年の閉profile/保存世代、CPU実入力、旧不採用差分、計装raw・試作テスト/保存world/設計スケッチ | **元Cloudの `/workspace/phase2d/`・関連logのみ。未回収**。元Cloudを破棄/初期化/cleanupせず、別保存先へ退避後に件数・byte・SHA256を照合して引き渡す必要がある。新しい3年実行で代用しない |
| CI847 artifact | [run 50984890536](https://github.com/shotaro-hue/baseball-manager/actions/runs/50984890536)、artifact ID `17517896936`、name `progression-e2e-annual-formal-progression-report`。GitHub上の期限は **2027-01-05** |
| 回収したartifactとfixture、今回の診断raw | `/workspace/performance-evidence/`。**このCloudディスク存続中のみ**。元Cloud全体の回収・恒久バックアップ完了とは扱わない。大型rawをGitへ入れない |

artifact ZIPは94,801,280 byte、SHA256 `1eb388bd157eea3c6c81103111b53a560e59db2122cf9ecc526f60f2640817ce`。
Chromium 1440pxの `trace.zip` → `1-trace.trace` の `route.fulfill` に含まれる `params.body` からfixtureを復元した。
`final.json` は33,313,071 byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`。#586の既存報告と一致し、再生成していない。
上記artifactは1年目の最終戦直前の正式生成fixtureであり、実3年の境界セーブの代用ではない。

## 最新mainでの再現

```sh
PHASE1D3_FIXTURES=/workspace/performance-evidence npx playwright test \
  e2e/annual-formal-progression.spec.js --project=chromium \
  --grep 'formal final game and PS resume at 1440px' --workers=1 --retries=0 \
  --output=/workspace/performance-evidence/main-test-results
```

main `30345e27` の無変更srcで1ケースを実行し、会見の `expect(dialog).toBeHidden()` が既存 **5000ms** で失敗した。
最終戦計算の前、fixture起動後の会見回答での失敗。#586固有の回帰率や保存不能を示すものではない。
log: `main-reproduction.log`、trace/画像: `main-test-results/`。assert/timeout/retry/CIは変更していない。
最初のsandbox内実行はwebServer起動不能、次の呼出しはgrep不一致で0件だったため、どちらも再現結果へ数えない。上記の実際に実行した1件だけを根拠とする。

既存 `benchmark-phase2a.mjs` のsave操作でも同fixtureを使用した（[数値/source hash](./main-save.json)、[今回取得したrawのmanifest](./evidence-manifest.json)）。

```sh
NODE_ENV=production node scripts/benchmark-phase2a.mjs "$PWD" save \
  /workspace/performance-evidence/final.json /workspace/performance-evidence/main-save.json --verify-careers
```

Node v24.22.3 / AMD EPYC 9V74、fake-indexeddbの隔離1 processで、保存は初回3571.8ms、後続4563.1/6044.9ms、各回のloadは1079.6/999.8/1291.2ms。
既存fingerprintの3回roundtripと全career 3725行の一致を確認。process全体maxRSSは1,089,040KiB（入力/比較/全反復を含み、操作単独peakではない）。
全5storeの論理JSON計42,704,134 byte、localStorage UTF-16計922 byte。物理容量ではない。
save_chunksは16行、他4storeは空であり、実3年の打球archiveを含む量的評価へ代用できない。
これは無変更mainの1 process診断で、初回/後続の条件も異なる。安定した性能率、ブラウザ時間、メモリ/容量の改善、長期負荷削減は主張しない。

## 既知の計測と不採用案

詳細・限界・sourceは [分離前本文](./inherited-pr586-body.md) と #586既存記録を参照する。今回、以下の実験を繰り返していない。

- 同fixtureの旧main/PR比較は全標本が5秒超。約29.3M文字の全world canonicalが各7回で、別計装では会見完了の約42.5%を占めたという既存報告。現環境でその率を再測定したものではない。
- 同期preflight/準備済みdispatchと私有検証proofの試作はcanonical 7→5回、経済検証5→4回。3組中央値6335.8→5723.4ms、全試行5秒超のため撤回済み。メモリ非悪化も未確定。新しい根拠なしに再試行しない。
- serializer置換/キー整列再利用/同期区間の重複走査削減は十分な効果が未確認。raw比較はgetter/Proxy/組込み関数変更時の安全性が未成立。公開worldの不変化、root metadata信頼、fresh readbackの公開前world代用も不採用。
- 私有snapshot直接比較も信頼できるproducer/fallback/公開可変性を含む安全な製品実装は未成立。native JSONの楽観的Node試算を実装根拠やブラウザ改善率へ外挿しない。

## 構造調査の入口と判断

優先順位は ①保存/読込の対象データ量 → ②過年度と進行中データの処理範囲 → ③不要な複製/再読込/全件走査 → ④保存/採用の重複処理 → ⑤その他の計測上の主要因。
既存処理の単純化と不要処理の削減を優先し、新cache/framework/抽象化は追加しない。

同fixtureの各fieldをJSONへ直列化した診断では、teams約21.0MB、allTeamBoxScoresMap約5.09MB、gameResultsMap約3.45MB、allStarResult約1.74MB、farmCompetition約1.03MB、contractEconomy約0.69MB、seasonHistory約1.5KB。
これは元入力の量であり、保存後root容量や処理時間の内訳ではない。seasonHistoryの省略だけで十分な改善が得られる根拠はない。

| 既存経路 | 現行コードで確認したこと / 次の確認 |
|---|---|
| `careerGenerations.prepareCareerData` | 同一正式世代でinitial/patchなしなら既存参照を再利用済み。同じ改善を再実装しない。`readGeneration` はcareerをlive React stateへ戻さないが、完全性検査は実行する |
| `saveGenerations` / `matchHistory` | season/news/mailbox/match/careerの既存chunkと過年度archiveを利用済み。`matchHistoryForSave` は詳細結果の相手名簿を縮約済み。未知field/旧履歴を無断で落とさない |
| `sanitizeSaveState` → 保存root整形 | 選手とrecent careerを複数回整形する経路がある。単純な走査削減の支配率は未計測で、5秒/長期負荷の解決案とはしていない |
| `collectUnusedChunks` | save_chunks全体のkey cursorと、独立したarchive GCのcadenceがある。実3年のstore別件数/キー分布で支配性を測ってから範囲走査を検討する。現fixtureだけで長期効果を主張しない |
| `commitEconomyCandidate` / `adoptPublishedEconomy` | enqueue時clone、保存base照合、公開前検証、公開後のfresh root/chunk読込、採用前後の全内容照合を担う。別時点・公開可変stateを検査しており、単なる重複として削らない |

上表は実装着手前の調査記録。以降は回収済みfixtureを使用し、`collectUnusedChunks` の走査範囲と `annualGameEvidenceProof` のchecksumループを変更した。旧Cloudの未回収データを再生成せず、局所の固定キー負荷と既存の実producer由来入力で比較した。会見5秒へは未到達。全照合の弱化や履歴削除では解決しない。

## 受入と後続工程

schema1/DB5・保存形式・セーブ互換性を最優先し、CAS/rollback/保存確認/競合検知、ゲーム結果/乱数/ID/処理順序、公開結果の従来の可変性、一般annual OFFを維持する。
同一入力の前後で全処理結果、旧セーブ/主予備世代/全5store/履歴を照合する。時間/メモリ/容量と差分・複雑性を評価し、会見以外に通常試合・契約・年度処理の代表経路も測定する。
既存テスト/timeoutを緩めず、局所受入後に必須CIを実行する。必要な保存境界の独立レビューはAGENTSに従う。実施済みの局所検証・独立レビューと未達の5秒検査は [実装記録](./implementation.md) を参照。最新HEADの必須CI結果は独立PRを正本とする。

完了には既存5秒検査の安定通過、最新HEADの全必須CI成功、安全性/互換性と長期負荷削減の実測、複雑性に見合う効果を必要とする。改善不足なら原因・代替案を報告して実装を引き延ばさない。

開発者が性能改善PRをマージした後だけ、#586へ最新mainを取り込む。その差分の影響先を分析し、回収済みfixture/閉境界copyによる必要最小限の同一結果・保存復元・異常系と必須CIを行う。
成功済み3年結果を継承できる範囲/できない範囲と根拠を明示する。現時点ではその判断は未実施。3年/30世代監査の再実行や5/10年連続運営で穴埋めしない。
マージ/自動マージは行わず、すべてのマージ判断は開発者本人が行う。
