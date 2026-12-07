# Phase 1-D-2 通常annual試合・正式保存

基準: #576 / #578 merged、main `ce4d5ebce97bb59d51c51c279e5335f795ec1c4b`。開始時open PRなし。先行レビューHEAD `09a3169882c75f2573c0f11143b8af39a3cbb05c`、AGENTS/CONTRIBUTING/ROADMAP/SPEC/TEST_STRATEGY、A1計画、phase1d-worker-boundary、phase1c-annual-spring、annual-playedを現行コードと照合。

## プレイヤーの成果と範囲

内部annualセーブを正式load/hydrateしたホームの「試合へ進む」→オートシム、または現在の編成での「まとめてシム」から、全12球団の一軍/二軍・個人成績・収支・日次契約処理を一候補として正式保存し、保存後だけ結果画面へ採用する。再読込後も次の試合へ進める。一般Appのannual再開/新規公開ゲートはOFFのままなので、画面受入には既存の専用fixtureを使用する。schemaVersion 1 / DB5、既存セーブ・legacy・CAS/barrier/復旧は維持。

| 経路 | この分割の接続 |
| --- | --- |
| 通常自動・単日Worker | 共通annualGameProgress producer→commitEconomyOperation→commitEconomyCandidate→採用/ack |
| まとめ | 同じproducerで日次処理。イベント/人の新回答/未接続境界まで一候補、一revisionで保存。毎試合の全world保存はしない |
| シーズン一括 | 対応範囲までに制限。全季完走の証拠にはしない |
| 全委任まとめ | 未接続。明示拒否。編成の重要判断を暗黙委任しない |
| CPU間トレード | 既存発生頻度/選手評価→正式trade審査（通常支出、次に既存cashless例外）→編成審査→共通履歴。拒否時入力不変 |
| CPU→人の新規提案 / 外国人FA自動獲得 | 今回未生成。旧提案/旧財布へ迂回しない。人の既存正式補強/取引は維持 |
| 戦術・旧auto callback | #576の拒否を維持。正式producerへ未接続 |
| オールスター | 実日程から境界を導出し、イベントを実行する前に停止。保存側で欠落するhintや既定72を使わない |
| 最終公式戦/PS | 第143戦を実行する前に停止（day143は正式未実行位置）。既存clockは未完PSを保存できず、dated plan/休養/不成立の統合を次に残す |
| 編成不能 | 既存合法再配置が成立しなければ候補を破棄し元の正式セーブを保持。不戦敗/双方不成立は未接続。選手/能力/金銭/契約の直接補填なし |
| annual-played CLI | 旧raw全季検証を保持。特殊日程/PSも含むため今回の限定producerへの全面置換はしない。通常製品の正式経路として流用しない。性能CLIは正式Worker/CASへ移行 |

これは通常進行の統合分割であり、Phase 1-D全体/1-Fの完了ではない。特殊日程・戦術・不可避の試合不能は独立して残す理由があり、未接続境界で安全停止する。

## 正本と更新・採用

- 入力正本: 保存/hydrate済みworldのteams、contractEconomyのledger/承認/決定/乱数root、実日程、試合/二軍/打球履歴。
- 既存操作barrierを計算前に確保。Workerへそのbarrier下の正本を渡す。protocol1の全識別、session/progress/baseRevisionを応答・履歴受領・seal後に再照合する。
- annualはraw batchの一日分の既存試合/育成/怪我/FA日数/収支を再利用。旧CPUトレード/外国人FA/人向け旧メールは呼ばない。乱数は既存rng/rngf/uidに同期contextを与え、save/epoch/年度/round/purposeで固定する。task/archive IDや保存単位・revisionで試合を再抽選しない。Math.randomの差替なし。
- 実暦とroundを分け、休養日を含む各日付の既存更改/獲得resolverを共有する。未保存AnnualStateだけが中間日付を訪問し、製品world時計・保存validatorの例外は作らない。7/31当日受諾を許し、8/1に新規獲得だけ期限切れとして留保解放、更改は予定回答を保持して翌年契約を確定する。
- CPU取引は全試合終了後。正式取引の台帳/保証/全年度支出/所属/期限/receiptと、両CPUの合法編成を審査する。表示履歴は人の正式取引と共有する。候補不成立で部分更新しない。
- 全球団スコア相互整合・勝敗/rf/ra差分・一二軍位置・自球団/既存履歴・全日付の進行receipt・個人成績checksumとの結合・収支再計算・正式全world検査を通す。新receiptの保存後整合も既存economyPersistenceへ追加し、旧receiptなしセーブを排除しない。
- 変更したmatchHistory/news/mailbox/seasonHistory scopeを既存保存へ明示する。clean baseの旧chunk再利用で新結果が消失する問題を実保存テストで再現して修正した。
- 履歴seal後はresource所有を既存commit contextへ渡す。保存前の失敗/unmountはdiscard、公開成功/採用失敗は履歴を保持して既存recoverへ。保存成功後に同じ試合を再計算しない。同期WorkerのCANCELだけで中断できるとは扱わず、unmount時terminateと候補破棄を行う。

## 検証と再現

```sh
npm ci
npx vitest run src/engine/__tests__/annualGameProgress.test.js src/hooks/useGameState.annualGames.test.js --maxWorkers=2 --minWorkers=2
npx vitest run src/workers/__tests__/seasonProgressProtocol.test.js src/workers/__tests__/singleDayEconomyBoundary.test.js src/hooks/useSeasonFlow.protocol.test.js src/engine/__tests__/renewalDecisions.test.js src/engine/__tests__/acquisitionDecisions.test.js src/workers/__tests__/seasonBatchWorker.protocol.test.js src/workers/__tests__/singleDayCore.test.js src/workers/__tests__/cpuTradeRoster.test.js src/engine/__tests__/regularGameUpdates.finance.test.js --maxWorkers=2 --minWorkers=2
npm run test:e2e -- progression.smoke.spec.js --grep 'annual progress boundary' --workers=1 --retries=0
NODE_ENV=production node scripts/benchmark-season-worker.mjs /tmp/phase1d2-performance
```

新規producer: 実12球団入力不変、再試行同値、単日2回と2試合まとめのteams/履歴一致（revision等は合理的な差）、条件付き7/31→8/3休養日scheduler、CPU正式成立/拒否/期限、欠落receipt/改変score/収支拒否、ニュース満杯時の保持。期限fixtureとCPU交換fixtureは意図的条件であり、自然発生の実績ではない。

Hook実保存5件: 計算中の別操作/二重起動拒否、正式保存→採用→load/hydrate→次試合、write失敗時のroot/world保持、同一結果再試行で二重計上なし、seal後unmountのresource解放、publish後ack失敗→recoverでroot再書込/試合再実行なしを確認。既存正式保存18件、人取引43件、Worker/契約等116件も成功。

画面は既存fixtureで正式saveGame→loadGame→hydrateSavedWorld、実HubShell/ModeSelect/Result/BatchResult、実WorkerとIndexedDBを使う。単日→再読込→5試合→再読込→次単日、全12球団成績/二軍/保存済み履歴を照合する。拒否のみだった既存3幅のケースをこの強い実操作ケースへ置換したため、ケース予算を90秒（各実処理30秒、再試行0）としている。既存テストのskip/削除・CI設定/既存Worker異常系の期限緩和なし。初回ルータ不足と開発中HMRによる失敗を成功に数えない。

最終Chromium/WebKit結果・最新HEAD必須CIはPR本文を正本とする。ローカルWebKitは共有ライブラリ不足（環境にパッケージヘルパー/sudoなし）で未実行。CIのWebKit成功を実iPhone Safariの成功としない。

## 性能と容量

[性能JSON](performance.json)。Node v24.22.3 / worker_threads / Vite SSR、同じ初年度seed、単日/5試合を各3回。全試合後のcold readerとCASを含む保存である。fake-indexeddbの論理value JSONバイト数であり、実ブラウザのディスク使用量ではない。

| annual | 単日3回 | 5試合3回 |
| --- | --- | --- |
| 入力snapshot / protocol | 10,745,817B / 227B | 10,745,817B / 223B |
| postMessage同期 | 78.8〜180.7ms | 89.8〜103.4ms |
| Worker handler（正式候補生成を含む） | 1,474.5〜1,949.0ms | 2,784.8〜3,761.2ms |
| 往復 | 1,738.0〜2,453.1ms | 3,099.7〜4,046.0ms |
| 正式CAS保存/採用 | 3,241.0〜4,849.7ms | 3,011.8〜4,355.8ms |
| 履歴seal / projection | 1.6〜27.1 / 23.1〜144.0ms | 1.1〜2.3 / 156.6〜219.2ms |
| root参照 / IDB value全体 | 107〜108B / 約1.88MB | 107〜108B / 約3.12MB |

rootが小さいのは外部root-body/chunk参照方式による。容量をrootだけで評価しない。maxRSSは同一Node processの累積high-water約0.90〜1.07GiB（Worker専有値ではない）。snapshotのコピーと契約/保存審査が大きい。公開前の実iPhone・長期履歴での測定/必要な改善は残る。今回、保存審査/履歴/契約処理を性能のために省略しない。#576や今回legacyの条件差から改善/悪化を断定しない。UI応答性の定量評価と実iPhoneは未検証。

## 残受入と次優先

1. 特殊日程の正式実暦進行・不可避の不戦/双方不成立・dated PS/非試合休養tick・戦術結果の共通確定。
2. 人向け正式CPUオファーと期中FAの提案経路、全委任設定の明示接続。
3. シナリオE: Phase1-Cの正式春worldから健全な合法編成を維持/構成して翌年度初戦・保存・別process再開。#575の14人編成を成功証拠にしない。未達は1-D/1-Fの残要件として保持し、直接補填しない。
4. Phase1-Fの通年/長期・実iPhone・容量/メモリ/応答性。一般公開は最終受入と開発者承認までOFF。

大型rawは`/tmp/phase1d2-*`、ローカルログ`/tmp/phase1d-*.log`、画面traceはworkspace `test-results/`（Cloudタスク一時ディスク存続期間）。小型性能JSONと代表画像はGitへ保持。既存証跡は削除しない。CI artifactは既存保持期間を維持する。

開発中の新規Hookケースでは、1ケース内の2正式保存が競合負荷下で既定10秒を超えたため、初期化をbeforeEach、保存/復元と次試合の責務を別ケースへ分離した。実計算・正式保存・次試合のassertは維持し、timeout/skip/retry/CI設定は変更しない。producer末尾の全world審査は直後の候補審査でも同じ同期worldに行っていたため重複1回だけを除去した。

ローカル最終関連30件（producer7、Hook保存5、Hook protocol18）が2workerで成功。旧処理拒否/実Worker/契約/legacy財務等116件も成功。Chromium3幅は実操作3/3成功（代表画像は[browser](browser/)）。最終コードの全必須CIは別途PRで確認する。
