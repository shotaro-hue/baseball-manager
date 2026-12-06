# Phase 1-B 検証結果（2026-12-06）

基点はmain `42e27c4e8b16e255515f760f50b9151b419f4a33`（#573）。親目標「Phase 1 年間サイクル」のうち、正式年度の候補準備→会議→人/CPU新人判断→翌春加入待ちまでを接続した。実加入・年度切替・年齢/成績更新・翌年試合は1-C、通常annual Workerは1-Dへ残す。annual一般公開OFF、schemaVersion 1、DB5、legacyを維持する。最終HEAD・PR番号・exact HEADの必須CI・最終独立レビューは、循環する文書commitを避けるため提出PR本文を正本とする。

接続調査・責務・再利用範囲・Phase 1-Cへの注意は [README](README.md)。プレイヤーは保存済み候補/観測/自球団状況を確認し、手動指名・終了・明示委任を選び、結果/抽選/拒否を確認し、新人ごとに留保/辞退を保存できる。留保は春の受諾・加入と区別し、未判断は引き渡しを止める。

## ローカル最終検証

| 検証 | 結果・対象 |
|---|---|
| 関連Vitest | **93 files / 1,920 tests PASS**。正式契約/財務/市場/FA補償/枠/保存、既存ドラフト/legacy、hook、実年間CLIの回帰を含む |
| 関連ブラウザ | **12 tests PASS**。Chromium + mobile WebKit、既存新人保存8ケース、新会議/春待ち4ケース |
| 表示/操作 | 360px・390px・1440px、同一保存状態のmain/変更後比較、候補・指名条件・結果/加入待ち。360/390で実指名・確認・保存失敗・再試行、横溢れなし |
| build | `npm run build` PASS（既存の500kB超chunk警告あり） |
| 差分 | `git diff --check` PASS。既存テスト削除/skip/緩和なし、CI/timeout/retry変更なし |

関連単体は `annualDraft.test.js`、`annualSpending.reservationSnapshot.test.js`、`useOffseason.annualDraft.test.js`、`AnnualRookieContracts.phase1b.test.js` を追加。69+1/69+2、70+育成、加入待ちFA/人的、複数予算、旧年度除外、辞退の解放、無効給与/区分/期間、未判断、0人/10人、旧6巡、重複指名、抽選上限、失敗/冪等/stale、候補/観測/proofの破損拒否を確認した。join-rookieの既存契約/加入回帰も維持した。

Cold保存/復元は準備・抽選途中・後半指名・結果・新人判断途中・春待ちを対象とする。hook/E2Eでは正式保存失敗時にworld/revisionを採用せず、明示再試行で同じ指名を保存すること、公開後の応答復旧で二重留保しないことを確認した。CPU処理で人間の未確定確認を消さない。旧announce/保存済み当選/後半戦/旧view内観測を維持し、不足候補を再生成しない。

実行コマンド（詳細ログは本Cloud作業領域の `/tmp/phase1b-final-related.log`、`/tmp/phase1b-final-browser.log`、`/tmp/phase1b-final-build.log`）：

```sh
npx vitest run src/engine/__tests__/annual src/engine/__tests__/contractLedger \
  src/engine/__tests__/contractEconomy src/engine/__tests__/economyPersistence \
  src/engine/__tests__/rookieContracts src/engine/__tests__/roster src/engine/__tests__/draft \
  src/components/draft src/components/variableDraft.test.js src/components/AnnualRookieContracts \
  src/hooks/useOffseason.annualDraft.test.js src/hooks/useOffseason.economyRookies.test.js \
  src/hooks/useGameState.economyCommit.test.js scripts/annual-played
npm run test:e2e -- annual-journey.spec.js save-generations.spec.js \
  --grep 'annual journey formal|human rookie' --workers=1 --retries=0
npm run build
git diff --check
```

CloudではPlaywrightのブラウザを `/workspace/pw-browsers`、必要な公式Debian13共有ライブラリを `/workspace/pw-libs` に配置し、ローカル実行時だけ `PLAYWRIGHT_BROWSERS_PATH` / `LD_LIBRARY_PATH` を指定した。ldconfig外配置のためhost事前検査だけ省略し、実際の両ブラウザ実行/テスト条件は維持。CIの通常依存インストールと設定は無変更。

画面証跡は [browser](browser/) の26枚。`*-before/after-same-rookies-{360,390,1440}.png` は同一保存fixtureの比較12枚、`*-formal-draft-preview-*` / `*-formal-nomination-terms-360` / `*-formal-rookie-handoff-*` は最終E2E14枚。mobile WebKitは実iPhone Safariの実機検証を代替しない。

## 実12球団・実試合からの到達

seed **20261129**、実在12球団の既存 `createInitialTeams` → 正式annual初期生成 → **公式戦858試合 / 二軍858試合 / PO20試合** → 閉幕/翌年度予算/引退/成長/CPU更改 → 正式市場37ターンの既存CLIを再実行した。手作り新人fixtureを実データ実績へ混ぜていない。候補準備を更改へ接続したため、市場供給は未接続時27人から61人へ変わった。候補を考慮する既存編成判断の結果であり、名簿/予算/能力/給与を手動補正していない。

同じmarket37 checkpointから最終sourceで既存候補160人をそのまま使用し、正式会議→CPU新人処理→人間個別判断→`ready-for-spring` に到達した。

- 留保 **96人（人5 / CPU91）**。球団ID順は `5 / 8 / 9 / 9 / 8 / 9 / 9 / 8 / 6 / 9 / 7 / 9`。全員支配下、保証付き単年、翌2027-02-01効力、年俸420〜2,000万円。
- 自然な指名拒否2、保存済み競合抽選3。CPUの終了理由はnormal-target / no-upgrade / rookie-budget、人間の明示委任結果はroster-full等。全球団に同数指名を強制しない。
- 受諾済みFA加入待ち4、人的加入待ち0。このseedではCPU新人契約の辞退/育成は発生しなかった。人的枠競合、育成、CPU無効給与/予算辞退は合成回帰で検証し、実データ発生とは区別する。
- **現在名簿のID/順序・正式雇用ledgerはmarket37と同一**。新人IDと現在所属IDの交差0、年2026のまま。候補内容の変更は既存 `_drafted` / `_r1winner` の会議マークだけ。未判断0、春待ちを保存/復元。
- 準備・開始・委任・CPU契約は同じ元worldから2回実行し、候補/観測/会議/契約を完全一致確認。保存成功後の同じrequest replayは既存receiptで一回扱い。各操作と人間各新人判断後に正式saveGame/loadGameでcold照合。

検証専用の人間方針は「ドラフトの明示一括委任」「各新人を正式審査が通れば留保、拒否なら明示辞退」。本番で自動適用する方針ではない。自球団更改/FA等の従来CLI方針や不足は [実試合検証](../annual-played/README.md) を継承し、この1seedでゲーム全体のバランス/長期健全性は断定しない。

要約は [actual-prefix.json](actual-prefix.json)、操作/保存計測と96人明細は [actual-final.json](actual-final.json)。prefixのstopReasonは元CLIのmarket37での停止説明であり、新suffixの到達状態とは別の記録。

## 性能・論理容量

Node **v24.22.3** / Vite SSR / fake-indexeddb / 圧縮省略。同じマシンでmainと変更後を交互に別プロセスで3回ずつ測定した [baseline.jsonl](baseline.jsonl)。同seedの実初期12球団/160候補を使用し、候補・観測・全球団指名評価のSHA-256が6標本すべて一致した。少数標本の生値で、改善率や目標は設定しない。

| 処理（ms、3標本） | 基点main | 最終source |
|---|---|---|
| 候補160生成 | 3.445 / 2.067 / 2.648 | 2.802 / 2.465 / 2.206 |
| スカウト観測 | 29.633 / 23.172 / 32.621 | 28.866 / 26.477 / 30.528 |
| 12球団の候補評価 | 618.815 / 574.995 / 585.904 | 652.049 / 565.905 / 640.407 |
| プロセス最大RSS（bytes） | 736108544 / 738996224 / 741261312 | 721301504 / 729755648 / 732278784 |

mainには正式annualの会議一括経路がないため、その全体時間をmainとの改善比較には使わない。実装途中に全留保の再展開で約19分かかる具体的な問題を確認し、不変費用証明・native CPU batch・操作内投影共有に限定して対応した。同一実試合checkpoint/同一requestを2回ずつ測った結果：

| 処理（ms） | 初期統合版（性能対応前） | 不変snapshot/native batch | 最終source |
|---|---|---|---|
| 正式会議の一括委任 | 1166199.6 / 1134429.5 | 191272.9 / 194605.8 | 39692.9 / 37726.2 |
| CPU新人契約 | 1168910.8 / 1178678.5 | 8170.1 / 7752.8 | 7870.2 / 7352.0 |

初期版/中間版はPR内の開発途中計測で、別リリースやmain比較ではない。計測時間帯/GC/同時検証負荷を完全統制しておらず、割合の性能保証にはしない。最終sourceでは準備（既存160人の確認）2315.4 / 2002.3ms、開始2906.0 / 2843.3ms。会議の有限順位列を操作内で共有し、同じ全選手評価の無制限反復を避けた。

3版の最終worldを全フィールド比較し、差分は保存ごとの `saveManifest` のUUID/参照keyだけ。これだけを除き、キー整列・配列順維持の全ゲームworld SHA-256は共通 **`5b5ec7238962700475201038c588cb75cdce4ef6d22a2c734dddaa0c7ce55f0c`**。独立レビュアーも旧19分版と最終版をdeep比較した。[比較](actual-comparison.json) / [初期版](actual-before.json) / [中間版](actual-snapshots.json)。最終実行のproduction source hashは **`1f484bb9937195e2a457551f189ab5637c3a1c8deaacfff69c55f099fcc226bf`**（srcのproduction js/jsx/json、path+内容、test除外。検証script参照）。

最終worldの境界検証は573.2〜708.0ms、saveは3841.8〜5648.5ms、restoreは1407.3〜2658.9ms。root本文はmarket37 **33,555,818 bytes** → 春待ち **34,112,681 bytes**（+556,863）。localStorageの109〜110 bytesは本文を指すcontrol recordで、保存全体の容量ではない。最終IDB全storeの論理JSON合計 **95,986,750 bytes**、最大RSS **2,436,366,336 bytes**。Node/Vite/fake-IDBを含む非圧縮量で、実機物理容量/ブラウザ最大メモリではない。初期版IDB143,913,819/RSS2,793,562,112 bytesとは保存世代・GCが異なるため容量削減率を主張しない。実iPhone計測/通常Workerは後続。

## 独立レビュー

AGENTSの許可に基づく別コンテキストのread-onlyレビュアーがコードと共通取引を読み、144件の関連回帰、公開経路10条件、cacheの全体審査oracle/所有者・区分・重複・途中context、cold/旧会議を独立検証した。旧会議形式、育成枠、給与証跡、revision、合算審査、raw FA待ち、floor二重控除、旧proof、スタッフ費/表示、入力保持の具体的指摘を再現して修正済み。主な条件と修正は [README](README.md) に記録した。最終SHAに対するレビュー結果はPR本文へ記録する。

## 再現・証跡の保持

```sh
node scripts/validate-annual-played.mjs --out /tmp/phase1b-played --seed 20261129
node scripts/validate-phase1b.mjs /tmp/phase1b-played/20261129.checkpoint.json /tmp/phase1b-final
# 同時に重い検証を動かさず、各プロセスを順に実行
for sample in 0 1 2; do
  NODE_ENV=production node scripts/benchmark-phase1b.mjs /workspace/baseball-main-base "$sample"
  NODE_ENV=production node scripts/benchmark-phase1b.mjs /workspace/baseball-manager "$sample"
done
```

baseline worktreeは基点mainを別pathへcheckoutし、同じnode_modulesを使用する。raw（約128MB checkpoint、final world等）はGitへ入れず、このCloud作業領域 `/tmp/phase1b-played-fixed` / `/tmp/phase1b-final-real` / `/tmp/phase1b-fast-real` / `/tmp/phase1b-final-source` に保持する。取得は当該作業領域のファイル読出し、保持期間はCloud環境の存続中のみで永続保管は保証しない。恒久証跡はGit内の小さなJSON要約・source/domain hash・再現script・PNG。rawを恒久外部保存したとの主張はしない。

未解消の既知P1/P2は最終レビューで確認する。未検証は実iPhone Safari、物理的強制終了、複数seedの長期運営、初期/財務係数の校正、正式春builder。今回の受入は春待ちまでであり、annual一般有効化やPhase 1全体完成を意味しない。必須CI成功/最終独立レビューを条件にPhase 1-Bとしてマージを推奨し、開発者本人の判断を待つ。
