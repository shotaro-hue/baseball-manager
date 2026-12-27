# #586再統合 — 3年結果の継承判定

2026-12-27。#587の開発者によるマージ後、main `0699ee4fa4358e2e1682f6ccf60f0b496255cab6` を#586の `8cb897e4eb085f8d650817eab3ac74bb54ad604a` へ取り込む。#587の記録専用branch `docs/pr587-final-verification`（`bbe52dd1`）の最新ROADMAP・最終結果・診断source・hash、および `docs/pr587-structural-findings`（`a49126b3`）の不採用案記録も保持する。

## 統合範囲と競合解消

- 競合はCHANGELOG/ROADMAPのみ。CHANGELOGは#587と#586の両項目を残す。ROADMAPは3年結果と最新方針を残し、分離当時の待機条件を履歴と明示した。製品コードに競合・手修正はない。
- #586旧HEADとの差分となる製品は `annualGameEvidence.js` と `saveGenerations.js` の2ファイルだけで、両方ともmain `0699ee4` とbyte同一。追加の性能改善・方式変更はない。
- #586の契約関連5製品ファイル、runner/audit/checkpoint、元のsummary/evidence-manifest・画像は旧HEADのまま。既存テスト/assertion/timeout/retry、CI、package/lockは変更しない。#587の既存追加回帰をそのまま取り込む。
- 保存schema1/DB5、世代6/旧世代reader、全内容CAS/fresh readback/rollback、archive pin/lock/cadence、一般annual公開OFFを維持する。

## 影響分析

| 変更 | 利用先と重点 | 継承へ影響しない根拠 |
|---|---|---|
| 試合証跡checksumの4レーン展開 | 通常/最終公式戦、PS、保存済みreceiptの検証 | 同じcanonical JSON・UTF-16入力・32bit各レーン。保存済みproof値・結果・乱数・ID・順序を変えない。既存固定値回帰と同一実入力の全候補比較で確認 |
| cleanupの無関係key群のseek | 正式保存・復元、主予備世代、career/履歴chunkと打球archive | 削除allowlist/保護root・chunk/未知・非string key保持は同じ。archive collectorの呼出順・optionsは維持。seek境界回帰と正式保存/復元を確認 |

契約・予算・年度切替の処理本体や保存形式は、この再統合では変更していない。全30世代を読み直す代わりに、変更された保存境界とproofの互換性を既存実入力で確認する。旧3年runの結果を新しいrunや新しい測定値へ置き換えない。

## 必要最小限の追加確認

入力はCI847から既に回収済みの正式最終戦fixture。33,313,071byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`。生成し直さず、元入力を変更しない。実3年の境界profileの代用とはしない。

1. **既存Vitest 4ファイル57件成功。** `annualGameEvidence.test.js`、`save-generations.test.js`、`annualGameProgress.test.js`、`annualPostseasonProgress.test.js`。checksum固定値、cleanup保持/seek、最終戦・PS・cold継続・拒否の既存回帰をそのまま実行した。
2. **同一ゲーム候補の統合前後比較。** 旧8cb/統合後を別processで起動し、同じfixtureから最終公式戦1試合とPS初戦1試合だけを計算。既存seeded helperと同じ観測時刻を両側へ与え、比較からwall-clock差を除いた。各段階の全候補SHA・world SHA・proof・全576成分が完全一致。入力worldの非変更も確認。最終戦候補SHAは `1aa7adfa688f367a18ecc4cfe1453115cfcad73f7ecc8dd1f1ea41f5d3ad2a65`、PS初戦は `2e1628c992fef8828744764bbd10c709cb2686d9dbc4cd9ef52ded73d3a4d1dc`。
3. **正式保存・復元の統合前後比較。** 既存 `benchmark-phase2a.mjs save --verify-careers` を同じ入力で各1 process、各3回の正規保存/復元。fake-indexeddb・製品圧縮経路のNode確認で、ネイティブブラウザと区別する。全world roundTripHash `300803f59f8978127d8431162aff56d915849c010add4dfee4be0b05ddd59110`、全球歴3725行のSHA `b502ca8855461e7494419d7850f5b4b005ae620e8f7070c17d63e41e709e10b7` が前後で一致。全5storeの行数も同じ。値JSONの合計は旧42,704,131byte→統合42,704,126byte、LS値UTF-16は2758→2730byteで微差がある。原因を集計だけでmetadata/圧縮へ確定帰属せず、容量改善やbyte完全一致は主張しない。復元内容・全球歴の一致と区別する。
4. **統合後Chromiumの通常UI。** 公開OFF画面で会見に回答し、保存→新pageからcold再開、最終戦→保存/cold再開、PS初戦→保存/cold再開の3境界がそれぞれ575/577/576成分一致、pageerror 0。最終戦後は全12球団143試合・二軍nextRound 144、PSでrevision 17→18。会見の5000ms assertionは失敗として保持し、その後の独立60秒観測で完了を確認。click開始→消失は13,704.7msの単発観測で、5秒assertionの区間や実機値とは異なる。画面readinessは起動2,672.6ms、会見後3,138.4ms、最終戦後2,533.4ms、PS初戦後1,984.8ms。既存テストの期限変更ではない。
5. **独立レビュー。** source差分・削除/保護境界・checksum互換性・元証跡の保持と、上記候補/保存/career/browser結果を別担当が確認。追加P0〜P2問題なし。小さな容量差を容量改善と呼ばないよう記載を限定した。

## 継承判定とPhase 2-Dの扱い

**既存1seedの実3年の機能結果を継承できると判断する。** 保存・検証用proofの値を変えず、追加2製品ファイル以外の#586実装/検証コードが旧HEADのままだからである。変更された境界でも同じゲーム候補、復元内容、全career、通常UI継続の一致を確認した。最終HEADの保存/archive関連CIも合わせて評価する。

継承するのは、2026〜2028各143試合/AS/PS・3移行、9必須境界、2029年初戦復元後の次戦611/day3、10地点×主/予備2世代の既存監査による機能・データ保全結果。**3年連続運営・30世代監査を今回再実行していない。** 当時の時間/RSS/容量を新HEADの測定値や改善率へ継承せず、過去の観測値として維持する。複数seed・5/10年・実機・完全バックアップへ外挿しない。

元Cloudの3年閉profile・未push rawは本環境にはなく、再取得・再監査済みとは扱わない。元のsummary/manifestと公開済み記録を維持し、欠測値や未保持の初期runner本文を再生成して埋めない。旧実3年結果の証跡制約は[元README](./README.md)のまま。

## 統合HEADの必須CIと性能例外

統合commitのpushで既存の必須CIを実行する。**最終HEAD・run・件数・失敗箇所と最終判断は[PR #586本文](https://github.com/shotaro-hue/baseball-manager/pull/586)を正本とする。** 本文へCI完了後の結果を反映し、結果転記のためだけの追加commit/全体CI再実行は行わない。旧847/848の結果を統合後HEADの成功として流用しない。

既知の会見/読込遅延だけが残る場合、①統合前後の内容・proof互換、②遅延後の通常UI継続・正式保存・cold再開、③保存/契約/互換関連CIと新たな機能失敗の有無、を根拠に今回の例外適用を検討する。**失敗した既存CI/assertionは失敗のまま保持**し、性能例外によるPhase 2-D実3年工程の完了・マージを開発者に最終判断してもらう。#587で許容したことだけを根拠に自動承認しない。

追加性能改善は停止する。会見・読込、25試合操作の待機期限、長期負荷/メモリは既知課題としてROADMAPへ残し、一般公開前の実iPhone Safari等で再評価する。5/10年とPhase 3の別ゲートは未着手。マージ・自動マージは禁止し、一般annual公開OFFを維持する。

## 再現・保持

[小型集計・source対応](./reintegration-results.json)、[raw hash](./reintegration-raw-manifest.json)、[ゲーム候補比較script](./reintegration-game.mjs)、[独立ブラウザ診断script](./reintegration-browser.mjs)を本branchへ保全した。#587から取り込んだ診断scriptは旧HEAD/旧パスの履歴であり、新HEADの診断根拠には使っていない。

`/workspace/pr586-baseline` に旧8cb、`/workspace/pr586-integration` に統合source、`/workspace/pr587-evidence/final.json` に上記の既存fixtureを置く。`node reintegration-game.mjs ROOT OUT.json` を各rootで別process実行し、`stages` を完全比較する。保存は既存 `node scripts/benchmark-phase2a.mjs ROOT save INPUT OUT --verify-careers`。ブラウザは統合sourceのViteを3000番で起動して、`PLAYWRIGHT_BROWSERS_PATH=/workspace/pw-browsers node reintegration-browser.mjs chromium`。ローカル追加確認は3年runnerや30世代auditを起動しない。

大型world/trace/画像/logは `/workspace/pr586-evidence/`。今回Cloudディスク存続中のみの保持で、恒久外部バックアップとは扱わない。
