# Phase 2-B — 処理構造の単純化・性能改善

基準は PR #584 マージ後の main `d69a0f13aa68d647e33b5ea6442b45a36f0dd40f`。
取得時と実装時の remote main は一致し、開始時の未マージPRは0件。
Phase 2-Aの[測定・見送り理由](../phase2a-resource-efficiency/README.md)を確認した。
一般annual公開OFF、schema1 / DB5、既存保存形式を維持する。

## 原因と設計

`advanceOffseasonTurn` は台帳だけを不変化していた。CPU整理後には946件の解決済み提示があり、人の回答ごとに `reduceEconomyCommand` → `toAnnualState` / `fromAnnualState` → 共通支出審査へ戻る。同じ解決履歴の正規化・受諾台帳照合を繰り返していた。

既存 `snapshotAnnualSpendingProposals` をターン入口でも利用する。既存のprivate WeakMapによる不変データの証明と、変更されていない提示・解決履歴・台帳recordを再利用する。新たなcache、更新通知、revision信頼、並行取引基盤は追加しない。回答の順序、個別支出審査、乱数、revision、失敗時の元world返却、公開/保存境界を維持する。mutable/cold/Worker/CAS入力は証明を持たず再検証する。

既存snapshotは保存されたproposalも正規化していたため、そのままターンに使うと旧セーブの未知フィールドを落とし得た。保存用のraw frozen copyと、検証用のnormalized viewを既存のprivate map内で区別する。native command用の `snapshotAnnualProposal` は従来どおりcanonical termsを返し、そのidentityを再利用する。元の保存済み履歴のキー順と未知フィールドを保全し、通常の回答確定が行っていた正規化は変更しない。

### 候補の比較と範囲

| 候補 | 効果・単純化 | 範囲 / リスク | 判断 |
|---|---|---|---|
| 回答ターンに既存支出snapshotを接続 | 同じ提示の正規化・照合を再利用、既存基盤へ統合 | production 2ファイル。旧proposal原文の保持とcold再検証が重点 | 採用・同一入力で測定 |
| 回答をまとめて別取引基盤へ移す | projection・clone削減の可能性 | 個別審査・順序・失敗fallback・保存境界の変更が大きい | 今回見送り |
| 名簿枠検査の重複走査を統合 | 同一inspect内の再計算候補 | 代表入力のprofileで支配率を確認してから選定すべき | 今回見送り |
| 過年度台帳を年度archiveへ移す | 現年度走査を減らせる可能性 | 保証債務・旧年度の証跡と相互参照する。保存形式/正本変更が必要 | 今回対象外 |
| セーブ検証・CASの省略 | 高速化し得るが境界の安全性を失う | 異なる時点の状態を検査している | 不採用 |

`careerGenerations.prepareCareerData` は同じ正式世代でpatchなしなら既存参照を再利用済み。打球は `battedBallArchive` のsave/year別参照とreceiptで管理される。契約台帳とは責務が異なる。今回の結果だけで履歴をarchiveへ移したり、全履歴削除・展開省略を導入しない。保存のwriter入力、CAS候補、readback、旧世代復元の検証回数は維持する。

## 測定方法

Node v24.22.3 / Linux / Intel Xeon Platinum 8573C / cgroup 8GiB。
既存 `benchmark-phase2a.mjs`、`scripts/phase2a/input.js`、`scripts/phase2a/summarize.mjs` を再利用。
同じ入力JSONをbaseline/final別processで順番に実行し、組ごとに順序を反転する。
CPU整理は各mode 2 process × 3回、回答は各mode 3独立process × 1回。
投影・春移行は各mode 3 process × 6回。保存は各mode 3 process × 初回/後続2回、各回正式loaderで照合する。

時間は操作部分、最大RSSはVite起動・入力検査・全反復・結果照合を含むprocess全体の高水位であり、単独操作のpeak heapやiPhoneのメモリではない。保存容量は全5storeの論理JSON byteとlocalStorage UTF-16 byteで、LevelDB物理容量やquotaではない。

### 入力の区別

- 合成1/3/5/10年: Phase 2-Aと同じ実名簿生成seed20261129を基に、過年度の単年契約1059件/年と成績を複製。現年度2026は固定。試合・打球・取引・退団・引退の実多年度蓄積を含まず、連続プレイでも上限予測でもない。
- CPU整理: 同じ1年相当のworldを既存CPU reducerへ渡す。結果は981行（946更改/35継続）。
- 多数回答: そのCPU結果へ既存の人の提示producerで74件を追加したworld。入力生成時間は回答処理の時間に含めない。
- 少数回答: CPU整理前の実名簿に12件を提示したworld。
- 空ターン: 上記1年相当のworld、未提示・CPU整理未実施。
- 春移行: 既存 `readySpringFixture` の小規模12球団・14契約。正式spring reducerの局所境界測定であり、実143試合からの年度進行測定ではない。
- 保存: 各履歴量world、隔離したfake-indexeddb/localStorageのみ。ユーザーのプレイセーブへ操作しない。

### 証跡と再現

測定値・比較表・入力/結果/source hashは本ディレクトリのJSONを参照する。入力生成、CPU profile、操作後world、大型logは `/workspace/phase2b/` に保存する。このCloudディスクが存続する間のみ保持し、環境消失後は下記producerで再生成する。

```sh
# BASE は同一lockfileの依存を備えた d69a0f13 のcheckout
node scripts/benchmark-phase2a.mjs "$BASE" generate /workspace/phase2b/inputs
PHASE2A_WRITE_WORLD=/workspace/phase2b/inputs/cpu-result.json node scripts/benchmark-phase2a.mjs "$BASE" cpu /workspace/phase2b/inputs/history-1.json /workspace/phase2b/cpu.json
node scripts/benchmark-phase2a.mjs "$BASE" generate-replies /workspace/phase2b/inputs/cpu-result.json /workspace/phase2b/inputs/replies-cpu.json
node scripts/benchmark-phase2a.mjs "$PWD" generate-spring /workspace/phase2b/inputs/spring.json
# OP: cpu / replies / projection / save / spring
node scripts/benchmark-phase2a.mjs "$BASE" replies /workspace/phase2b/inputs/replies-cpu.json before-replies-heavy-1.json
node scripts/benchmark-phase2a.mjs "$PWD" replies /workspace/phase2b/inputs/replies-cpu.json after-replies-heavy-1.json
# --counts は別実行。時間比較には混ぜない。
```

## 最終修正後の再測定

凍結範囲を限定した `6be6c35b` を、基準mainと同一の入力JSON・同じrunnerで再比較した。[18独立process / 3比較group](./final-performance.json)。各3組で順序を反転し、全world JSON hashが前後および初段の対応groupと一致した。Node/CPU型は同じだが実行期間/ホスト状態が異なるため、初段と合算した中央値や初段→最終の絶対時間比較は作らない。

| 操作 | 前 ms 中央値（最小–最大） | 後 ms 中央値（最小–最大） | 判定 |
|---|---:|---:|---|
| CPU履歴946件 + 74件回答 | 146766.7 (140057.4–149001.3) | 86912.9 (81849.7–87637.2) | **40.8%短縮**、全3組で範囲非重複 |
| 履歴なし12件回答 | 2923.3 (2333.9–2935.3) | 2278.9 (2176.8–2486.3) | 中央値22.0%減だが範囲重複、安定した改善とはしない |
| 未提示の空ターン | 83.4 (77.0–125.7) | 84.1 (61.5–92.1) | 範囲重複、差を確定しない |

最終の[別計装](./counts-after-heavy-fixed.json)でも実正規化2,905,038→1,020回、viewsFor 5,956,298→16,367回、rowsFor 3,014,364→11,424回で初段の実行回数と一致した。prepare969→970、world審査154/233回、最終保存検証1回を維持し、結果hashも一致する。

多数回答のprocess最大RSSの最大値は 784.7→762.7MiB。このprocess標本をゲーム全体/実機のメモリ改善へ外挿しない。最終版の主たる採用根拠は、多数回答の時間が初段・修正後の両比較で約40%短縮し、実計算回数と全結果一致でも裏付けられること。CPU整理・春・保存・メモリ/容量の全体改善は主張しない。少数/空ターンの中央値の傾向は組により変わる。

## 初段の実測結果（凍結回帰修正前）

実装 `c94204c3`（productionは `c69a6aa0`、追加は説明commentのみ）。[全76 process・13比較group](./performance.json)で入力と対応する結果hashが前後一致した。CPU/回答/春移行は全worldのJSON hash、投影は返却stateのJSON hash、保存は既存の復元fingerprintで照合する。計装やprofile、生成中に競合した初段trialは時間比較へ混ぜない。以下は中央値（最小–最大）、単位ms。

| 操作 | 前 | 後 | 評価 |
|---|---:|---:|---|
| CPU契約整理981行 | 12657.1 (12233.8–13139.7) | 12569.5 (12054.7–13018.6) | 差は範囲内 |
| CPU履歴946件 + 74件回答 | 96357.5 (95381.2–96867.6) | 57348.8 (57082.8–61269.7) | 40.5%短縮、全3組で範囲非重複 |
| 履歴なし12件回答 | 1703.1 (1571.3–2021.9) | 1694.3 (1373.4–1715.9) | 範囲重複、改善未確認 |
| 未提示の空ターン | 36.8 (34.2–39.3) | 42.9 (37.5–43.6) | 約6.2ms増。snapshot準備費用 |
| 小規模の正式翌春移行 | 40.7 (31.3–93.9) | 40.8 (30.7–89.8) | 範囲重複、改善未確認 |

多数回答のprocess最大RSSの最大値は770.7→728.9MiB。これはprocess全体の少数標本であり、ゲーム全体・端末のメモリ改善とはしない。CPU整理、少数回答、保存容量について安定した改善は示せない。

### 履歴量と保存

保存は初回と後続が異なるため、その合算中央値を安定した短縮率として扱わない。初回/後続ごとの全標本はJSONに残す。以下は各9回の保存/復元、投影は各18回。

| 合成年数 / 契約数 | world JSON byte | 投影ms 前→後 | 保存ms 前→後 | 復元ms 前→後 | 保存process最大RSS MiB 前→後 | 全5store JSON byte 前→後 |
|---|---:|---|---|---|---|---|
| 1 / 1059 | 10,752,224 | 36.6 (31.6–43.8) → 35.2 (30.1–84.4) | 831.5 (752.1–1094.5) → 770.9 (637.9–1074.2) | 195.1 (160.2–203.8) → 196.5 (165.4–214.9) | 850.1 → 854.2 | 1,864,094 → 1,864,094 |
| 3 / 3177 | 13,925,191 | 88.9 (81.6–102.9) → 88.8 (83.7–114.5) | 1306.8 (1175.2–1732.2) → 1204.7 (1071.3–1800.4) | 310.3 (293.8–362.5) → 322.3 (268.5–431.5) | 882.2 → 890.7 | 2,087,982 → 2,087,985 |
| 5 / 5295 | 17,098,511 | 155.1 (116.7–186.1) → 134.6 (115.0–192.8) | 1887.7 (1442.2–2136.1) → 1659.8 (1358.1–2306.1) | 443.3 (390.4–622.1) → 453.6 (395.0–525.0) | 908.5 → 929.5 | 2,284,638 → 2,284,638 |
| 10 / 10590 | 25,031,811 | 266.8 (249.2–423.0) → 296.3 (241.1–497.5) | 2544.1 (2281.6–3466.0) → 3337.1 (2267.7–4576.4) | 702.2 (642.9–832.0) → 731.7 (693.8–1186.2) | 1026.4 → 1034.2 | 2,761,017 → 2,761,017 |

容量表は各modeの最初のprocessの代表値で、全processの値はJSONのrecordsに残す。世代metadataにより数byteの揺れがある。全体メモリ・保存容量の削減はない。数byteの保存容量差は世代metadataの論理表現による。過去成績閲覧用careerや年度archiveは維持する。10年相当の初段保存は中央値31.2%増と悪化しており、改善へ読み替えない。変更したsnapshot生成はこのsave/load入力の経路で使われない。[別組の再測定](./followup-save10.json)（再開後、同じCPU型/Node・同じ入力/source、各3 process × 3保存）では保存 3741.8 (2806.3–5350.5) → 3769.0 (2706.2–5095.3) ms、復元 1115.5 (1063.2–1229.4) → 1109.1 (975.2–1188.3) ms。保存中央値差は0.7%増で範囲が重なる。初段の悪化を消さず、ホスト/GCの変動を含む保存全体に安定した改善・回帰の率を確定しない。再開前後を合算した中央値は作らない。

### 多数回答の実計算

74件回答の[別計装](./counts-before-heavy.json) → [変更後](./counts-after-heavy.json)では実正規化 2,905,038→1,020回、viewsFor入口 5,956,298→16,367回、rowsFor 3,014,364→11,424回。prepare 969→970回、toAnnualState 154→154回、inspectEnvelope 233→233回、結果検証1→1回で、審査境界は維持する。時間比較とは別実行（ターン + 最終結果検証）であり、計装の時間/RSSを改善値に混ぜない。

### 重複処理の回数

12件回答の別計装実行（各1ターン + 最終validateEconomySave）。[前](./counts-before-small.json) / [後](./counts-after-small.json)。関数入口の回数と実際の正規化実行を区別する。

| 対象 | 前→後 | 意味 |
|---|---:|---|
| normalizedProposalの実計算 | 4248→12 | 変更のない不変提示は既存証明を再利用 |
| viewsFor入口 | 12790→815 | 同じ提示を単独台帳に戻す反復を削減 |
| rowsFor | 8181→1317 | 同じ提示の給与行の再生成を削減 |
| prepare | 161→162 | 集計自体を免除せず、入口のsnapshot生成が1回増加 |
| toAnnualState / inspectEnvelope | 28 / 43 → 28 / 43 | worldの審査境界を維持 |
| validateEconomySave | 1→1 | 結果保存検証を維持 |

正規化と項目検証を終えたprivate immutable proposalの実計算だけを再利用し、台帳全体・他の提示との関係・日付・全年度予算は候補ごとの既存審査を維持する。単なるObject.freeze、同じrevision、unknown保存データを信用するcacheにはしない。

## CIで検出した凍結回帰と修正

初段 `e9b3ba00` の [CI #843](https://github.com/shotaro-hue/baseball-manager/actions/runs/50546863247) で、`annual-journey.spec.js:392` が両browserで失敗した。既存 `historicalCompensationWorld` が翌年度予算を追加する際、全snapshotのoverlayで新たに凍結したauthorizations配列へpushできなかった。既存の `annualFaCompensationReview` にも、ターン後のresolvedReservationsへ過年度行を追加する合法な経路がある。

`6be6c35b` では、snapshotから共有する範囲を台帳と不変の提示/回答recordに限定した。reservations/resolvedReservationsの入れ物は浅くコピーし、予算・費用・計画・補償・拡張metadataは元の参照/可変性を維持する。派生planに全体の証明は登録せず、毎回の集計/相互参照/metadata審査を継続する。

初段CIは17/20成功。失敗は上記E2E2件、同じ凍結原因の単体3件（FA審査2件・保存Hook1件）と集約jobだった。既存FA審査の2件と新しいcontainer回帰4件のREDを確認し、修正後はFA審査21件・ターン20件・保存Hook5件の46件が成功した。fixtureや既存assertを変更せず、失敗保存/再試行/cold reloadも確認する。独立レビューで修正差分にP0〜P2残件なし。

回答ターンに影響するheavy/small/emptyの時間は修正後に3組ずつ再測定した。初段のJSON・profile・失敗記録は保持し、最終結果として混ぜない。CPU整理・投影・春移行・保存の操作ではこの修正関数を実行しないため、影響しない既存の同一入力測定と全球歴監査を再利用する。

## 同等性・保存安全性

既存の検証と個別審査を維持する。入力不変と操作後の全world JSON hashを前後で照合し、保存は既存 `fingerprintWorld/assertSameWorld` による正式save/load照合を利用する。このfingerprintは世代/transport metadataを除外し、成績表示・recent careerを既存の保存仕様へ正規化するため、保存byte列そのものの一致とは区別する。新しい回帰では旧proposal/contractの未知フィールド保持、原文とcanonical commandの区別、入力非凍結、coldコピーの改変拒否、空ターン後のCAS履歴保全を検査する。

さらに[保存結果の全過年度球歴照合](./career-audit.json)を別実行した。各mode/履歴量で3回の正式load後、`readCareerGeneration` の全players/行を `captureInlineCareerLogs` の合成入力全履歴とJSON全一致で検査した（1年相当 3,725行 / 3年相当 7,192行 / 5年相当 9,721行 / 10年相当 15,021行）。前後の全球歴hashも一致する。これはrecent表示への正規化とは独立した、過年度の欠落を検査する監査である。

`--verify-careers` はこの合成inline入力用の任意検証で、初段性能比較後にrunnerへ追加した。初段時間標本のrunner SHAは記録どおり `415ead5...`、最終の回答時間標本は `cc1e4abc...`（監査flagなし）、全球歴監査も `cc1e4abc...`（監査flagあり）。任意監査は時間測定の外で実行し、監査processの時間/RSSは比較へ使用しない。

```sh
node scripts/benchmark-phase2a.mjs "$BASE" save /workspace/phase2b/inputs/history-10.json /workspace/phase2b/before-careers.json --verify-careers
node scripts/benchmark-phase2a.mjs "$PWD" save /workspace/phase2b/inputs/history-10.json /workspace/phase2b/after-careers.json --verify-careers
```

## 検証・レビュー

- 初段productionは `c69a6aa0`、`c94204c3` はキー順保全の説明commentのみ。関連6file123件とsnapshot/回答関連6file60件が成功した（重複は合計しない）が、全CIで上記凍結回帰を検出した。最終productionは `6be6c35b`。修正後のFA審査・ターン・保存Hookの3file46件が成功し、既存の失敗経路と追加4件を確認した。全既存テストはPRの最終HEADのCIで確認する。
- 独立コードレビューはこのproduction/test/測定runnerにP0〜P2残件なし。初段で検出したcanonical proposalの証明登録漏れは修正し、identity再利用の回帰を追加した。
- 全件build/test・ストレス/物理・保存世代/CAS/失敗/旧セーブ・Chromium/WebKitの必須CIは、PRの最新HEAD結果を正本とする。CI待ち・未実行を成功として扱わず、全成功までDraftを維持する。assert/期限/retry/既存テストは変更しない。
- UI変更はなく、今回のNode合成測定・自動テストは実iPhone Safariや実3年連続運営の受入ではない。

## 残課題・次工程

Phase 2-Cは、実3年の資源監視で残存ボトルネックが進行を妨げる場合のみ行う。契約台帳全件の内容検証、名簿/年度予算/CPU親証跡、world投影とcloneは残る。今回は保存方式、UI/Worker転送、ゲームバランスを変更しない。
Phase 2-DでGM方針を開発者が決定し、Cloud上の実3年連続運営を年度末・翌春・翌年初戦の正式保存/完全終了/復元とともに検証する。Phase 2-Eの5/10年への拡大は実3年の結果から判断する。Phase 3のiPhone Safari実機・完全バックアップ・一般有効化は別ゲートとし、自動テストで代替しない。
