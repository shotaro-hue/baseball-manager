# Phase 1-D-3 — 特殊日程・最終戦・PS・オフ開始

PR #580の[追加レビューB〜D・原因判定・延期上限・オフ以降の検証](./review-followup.md)。課題Aは2026-12-13の仕様承認後に実装し、課題Eも正式なGM操作から59人で翌年初戦/次戦の保存・cold再開を確認した。[A/E最終対応](./final-followup.md)を実装・受入記録の正本とし、最終HEADのCI・Draft解除/マージ判定は[PR #580](https://github.com/shotaro-hue/baseball-manager/pull/580)を参照する。

起点mainは `667290f53a9f8e06a488c66777827eb45aa56783`（#579）。専用ブランチ `feat/phase1d3-annual-progression`。一般annual公開OFF、schemaVersion 1 / DB5、legacy、既存必須CIとブラウザ条件を維持。

通常公式戦は、既存の合法修復後に片側不能なら不能側0–9、双方不能なら勝敗・引分・得失点なしの日程消化とする。未開催の個人成績/打球/人気/興行変動収支を加算せず、固定契約と必要支出・日次・二軍を維持する。双方不能は既存の143日程の審査へ接続し、通常の引分と区別する。選手・能力・契約・予算の強制補填はしない。仕様判断・関連テスト・E成功の根拠は[最終対応](./final-followup.md)。一般公開・通年実機受入の完了とは区別する。

## プレイヤーの操作と接続

- 内部annualホームの通常自動/現在の編成でのまとめから、最後の前半公式戦→既存AS選出/2試合→休養日の契約回答→通常公式戦へ復帰。AS後に一度停止し、通常の試合結果と既存AS結果画面を確認する。日程144/145は7月の展示試合で、公式戦round144へ変換しない。
- 第143戦も既存の全12球団・二軍・個人成績・収支・履歴処理を使用。最終順位の既存同率判定からdated PS計画を同一候補に作り、実日付のPS開始位置を保存する。
- ホームの「ポストシーズンに戻る」→次の1試合/残りまとめ→既存CS/日本シリーズの試合・勝ち上がり→正式CAS保存。途中のcold load後も同じ位置から次の操作へ進む。
- 日本一履歴とオーナー評価を完了候補へ一度だけ記録。既存引退画面の「閉幕と翌年度予算を保存してオフを開始」から既存open-offseasonへ接続。成長・引退・契約整理・翌春をここで再実行しない。
- 旧財布/旧PS画面の直接setTeams/setPlayoffへannualを流さない。戦術・全委任・人向けCPU新規提案等の対象外は継続して未接続。

## 設計と保存

既存PSはセCS→パCSの逐次計算で、途中保存時計は未対応だった。新annualだけ既存calendar内の任意属性 `progression: 'date'` を持ち、同じadvancePlayoff/recordSeriesGame/nextPlayoffFixtureを実日付順に使用する。旧dated/undated PSの順序・保存互換は維持する。新しい保存schema/DBは導入しない。

日付は次の実行可能fixtureから導出する。日次契約resolverは試合のない日も順番に実行。休養による負傷回復を日付跨ぎで一度適用し、成立不能で傷病が残るPSは同一試合のdelayDaysを1日延期して再検査する。0–0や不戦勝をシリーズへ捏造しない。回復しても合法な編成が成立しない場合は明示エラー、元world保持。

Workerは候補計算のみ。既存protocol/session/baseRevision照合、chunk受領/seal、候補審査、CAS/+1revision、保存後採用/ack/recoverを共有。receiptのstepsを既存シリーズエンジンで再生し、要求数、試合/延期数、実行順、開始/終了位置、日付、既存履歴の保持を照合する。最終公式戦候補でPSを先行消化する候補は拒否。通常公式戦成績・収支・二軍・AS結果をPSで変更しない。

PS途中のローカル編成編集を妨げないよう、永続proofはID順のPS成績・傷病・シリーズ・日本一履歴に限定し、候補審査で先発進行位置と能力/契約/通常成績の不変も確認する。変更scopeは既存matchHistory/seasonHistory/mailbox/news。履歴resourceの保存境界所有権と復旧待ちのbarrierを維持する。

## 検証の責務と再現

```sh
# 長い実名簿の試合進行は製品共通producer。raw CLIの年度経路を使わない。
NODE_ENV=production node scripts/validate-phase1d3.mjs /tmp/phase1d3-acceptance
# ブラウザ用の実名簿境界生成。選手/順位/日時の直接補正をしない。
NODE_ENV=production node scripts/phase1d3-fixtures.mjs /tmp/phase1d3-fixtures
PHASE1D3_FIXTURES=/tmp/phase1d3-fixtures npm run test:e2e -- annual-formal-progression.spec.js --workers=1 --retries=0
npx vitest run src/engine/__tests__/annualSpecialSchedule.test.js src/engine/__tests__/annualPostseasonProgress.test.js src/hooks/useGameState.annualPostseason.test.js --maxWorkers=1 --minWorkers=1
node scripts/ci/verify-progression-e2e.mjs
```

ブラウザケースは通常CIの新しい必須annual-formal-progression群へ追加し、#579の既存116件/2群を変更せず、Chromium/WebKit各360/390/1440pxで実ホーム→正式Worker/CAS→結果→cold load→次操作を確認する。会見が残る実セーブは、検証方針として画面から「冷静分析」または「バランス」で回答する。未判断stateの直接消去ではない。一般Appのannual公開ゲートは維持し、既存内部phase1dハーネスを使用する。

PS保存試験は書込失敗→元world保持→同一結果の再試行、publish/ack中断→既存復旧→root再書込なし、cold load→次の操作を検査する。手作りの境界fixtureによる単体/Hook検証と、全試合を共通producerで進めたブラウザ/任意CLIを区別する。

A/Eの結果・性能は最終対応記録、最終HEAD/CI・独立レビューはPR本文を参照。Node値とブラウザ/実iPhoneは別。旧14人は以前のCLIが人間更改を行わなかった結果であり、今回はPS完了checkpointから更改を行い59人で開幕した。既に14人となった翌春からの救済、複数年バランス・実iPhoneは検証していない。

raw JSON、root/IDB、ローカルログ・traceは `/tmp/phase1d3-*` と `test-results/` に保存（Cloudタスクの一時ディスク存続期間）。Gitに巨大worldは含めない。CI artifactは既存14日保持、上記コマンドで再生成可能。外部JSONのarchive receiptだけを新しいIDBへ移す補助実行は履歴復元の成功証拠に数えない。正式受入は生成したroot/全IDBを保持し、同一processのcold load、またはlossless全DB checkpointの別process復元を使用する。

## A承認前の接続検証（当時の記録）

以下の通常不能の候補拒否は仕様保留時点の結果。承認後の不戦/双方不成立の受入と健全な翌年開幕は最終対応記録に分けている。

- 実名簿seed20261129・共通producerの全143round/858試合→AS2試合→CS/日本シリーズ→正式open-offseason。最終戦前後・PS最初/途中/終了・オフ開始のCAS保存→cold loadでteams/契約全体/PS計画/年次履歴/二軍/試合履歴が一致。保存済み打球receiptを実読込し15,655レコード/49,077イベント。初期factoryのreceipt未設定に由来するcoverage `legacy_unverified`は保持し、完全coverageへ書き換えていない。全roundのchunkをこのプロセス内で生成し参照先を検査した。
- Chromium390pxでAS→保存→cold load→次の公式戦、最終戦→PS1試合→cold load→残りPS→正式オフ開始が成功。PS終了後のcold再開も専用シナリオへ追加し、最終CIで全3幅/両ブラウザを確認する。最初の画面試験は未回答の会見に遮られ失敗。通常画面から回答するテスト方針を明示した。別の実会見に「冷静分析」がなかった失敗も保持し「バランス」に対応。timeout/retryの緩和はない。
- Node/Hookの関連184件は初回183成功・不出場球団fixtureの視点切替で1件失敗。共通結果から自球団視点の履歴も投影して修正し、PS8件が成功。PSの書込失敗/同一結果再試行、publish後復旧/root再書込なし、cold load/次操作を含むHook・画面25件も成功。これらの境界fixtureは正常成績を合成した単体/Hook検証であり、上記実143roundの証拠と分ける。
- 通常公式戦の自球団のみ/CPUのみ/双方不能は、30日負傷のfixtureで候補拒否・元world不変を確認。不戦結果の受入成功とは数えない。
- #579の既存進行E2Eは元の116=36+80件、欠落/重複0を維持。新annualテストは別の必須CI matrix群へ追加し、新18ケースを専用必須群へ分離し、全既存suite・assertion・30分上限・workers=1/retries=0・artifact14日保持を維持する。
- build成功。最終HEADのCI結果・追加ブラウザ検証・独立追認はPR本文を正本とし、未完了を合格扱いにしない。

## 初期接続時のNode性能（当時／ブラウザ・iPhoneとは別）

Node v24.22.3、Vite SSR、fake-indexeddb、実名簿、同一プロセス。通年約188.15秒、累積最大RSS 2,048,460KiB（約1.95GiB）。Worker専有メモリの測定ではない。[小型raw](performance.json)。

| 境界 | 候補計算 | CAS保存+cold load等 | world JSON |
| --- | ---: | ---: | ---: |
| ASを含む1公式戦 | 2.02秒 | 11.87秒 | 25.15MB |
| 次の通常公式戦 | 1.92秒 | 11.26秒 | 25.26MB |
| 最終公式戦 | 2.13秒 | 10.23秒 | 29.84MB |
| PS最初の1試合 | 1.37秒 | 11.38秒 | 29.89MB |
| PS5操作 | 1.42秒 | 12.02秒 | 29.98MB |
| PS残り完了 | 2.95秒 | 9.90秒 | 30.02MB |

保存列はseal/正式CAS/採用/cold検査/JSON証跡出力を含み、純粋なIndexedDB書込時間ではない。JSONは復元worldの論理表示量で、圧縮IDB容量やlocalStorage root参照サイズではない。IDB総容量、実iPhone、ブラウザUI応答性の定量値は未測定。

#579の開幕Node Worker値と長期履歴の上表は条件が異なるため直接比率を作らない。別途、起点mainと現差分で同じ実名簿・seedの開幕1/5試合候補を各3回・交互に計算し、nextState全体の同値を確認。[比較raw](opening-comparison.json)。中央値は単日760.17→762.02ms、5試合1904.02→2000.46ms。少数sampleの約0.2%/5.1%差で、転送/保存を含まない。AS/PSは前工程で未接続のため同じ製品操作の旧性能値はない。

```sh
git worktree add --detach /tmp/baseball-phase1d3-baseline 667290f53a9f8e06a488c66777827eb45aa56783
ln -s "$PWD/node_modules" /tmp/baseball-phase1d3-baseline/node_modules
NODE_ENV=production node scripts/benchmark-phase1d3-opening.mjs /tmp/baseball-phase1d3-baseline /tmp/phase1d3-opening-comparison.json
```

## 初期接続時の独立レビュー（当時）

AGENTS.mdに従い別コンテキストでレビュー。AS結果/証跡の省略による次操作停止、PS要求数の迂回、先発順改変、PS判断停止理由、PS全receipt削除のcold受理、annualに効かない中断ボタン、不出場球団の負の成績を再現して修正。対応する改変拒否回帰を追加。既存正規planの順序は維持し、新annualだけ日付順とする設計を独立確認した。製品コードSHA `67b4fca6`の正常PS候補と5種類の既知不正候補を独立に実行追認し、接続済み範囲に残る確定P0〜P2なし。以後の追加審査・最終HEAD追認はPR本文に記す。

## 後続工程

通常不成立Aと健全な翌春初戦Eの実装受入は[最終対応](./final-followup.md)で確認した。最終HEADのCI・Draft解除/マージ判定はPR #580を正本とする。戦術/全委任、人向けCPU新規提案、既存経営全面統合、複数年バランス、実iPhone、一般公開、PS日程上限時の最終開催/不成立ルールは後続とする。

AS/CPU取引の順序を修正後、通年実行を再生成して同じ保存境界・履歴読込を成功確認した。上表はこの最終実行の値。AS選出に存在しないIDを入れてchecksumを再計算する候補も拒否する。AS3件/PS Hook4件の最終関連7件が成功。PS cold再開と次操作のテスト責務は分け、各10秒の既存期限を維持した。

### 初期接続時の追加検証（当時）

- ローカルWebKit390pxのAS/最終戦・PS途中再開/PS完了cold再開・オフ開始は計3件成功。会見の遅延import後にmodalが現れる競合を再現し、保存データ上で会見予定があるときは表示を待って通常回答するテストへ修正。期限・retryは維持。ローカルだけ不足Debian依存を/tmp内の同一公式bundleへ追加しhost事前検査を省略した補助検証であり、CIの通常環境とは分ける。
- [AS結果](browser/allstar-390.png) / [PS途中・保存済み](browser/ps-resume-390.png) / [正式オフ開始](browser/offseason-390.png)。長い球団名の折返しと横幅内の操作を目視確認。360px/1440pxの最終判定は必須CIの画像・操作結果へ委ねる。
- 日本シリーズ第8戦の両球団傷病fixtureで、7引分後→スコア/試合数を増やさず休養延期→cold load→同じ第8戦を合法再実行する回帰が成功（対象1件5.70秒、既存10秒期限）。CS結果/最初の7引分と、通常公式戦の順位・収支を保持する。fixtureの傷病注入は単体試験限定で、製品で補充/能力変更はしない。
- 初回run 48305227582は会見待ち修正で旧HEADとなったため停止し、成功に数えない。最終HEAD/全必須CIと独立追認はPR本文/Checksを正本に記録する。
