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

Hook実保存6件: 計算中の別操作/二重起動拒否、正式保存→採用→load/hydrate→次試合、write失敗時のroot/world保持、同一結果再試行で二重計上なし、seal後unmountのresource解放、publish後ack失敗→recoverでroot再書込/試合再実行なしを確認。既存正式保存18件、人取引43件、Worker/契約等116件も成功。

画面は既存fixtureで正式saveGame→loadGame→hydrateSavedWorld、実HubShell/ModeSelect/Result/BatchResult、実WorkerとIndexedDBを使う。単日→再読込→5試合→再読込→次単日、全12球団成績/二軍/保存済み履歴を照合する。拒否のみだった既存3幅のケースをこの強い実操作ケースへ置換したため、ケース予算を90秒（各実処理30秒、再試行0）としている。既存テストのskip/削除・CI設定/既存Worker異常系の期限緩和なし。初回ルータ不足と開発中HMRによる失敗を成功に数えない。

最終Chromium/WebKit結果・最新HEAD必須CIはPR本文を正本とする。ローカルWebKitは共有ライブラリ不足（環境にパッケージヘルパー/sudoなし）で未実行。CIのWebKit成功を実iPhone Safariの成功としない。

## 性能と容量

[性能JSON](performance.json)。Node v24.22.3 / worker_threads / Vite SSR、同じ初年度seed、単日/5試合を各3回。全試合後のcold readerとCASを含む保存である。fake-indexeddbの論理value JSONバイト数であり、実ブラウザのディスク使用量ではない。

| annual | 単日3回 | 5試合3回 |
| --- | --- | --- |
| 入力snapshot / protocol | 10,745,817B / 227B | 10,745,817B / 223B |
| postMessage同期 | 41.2〜69.9ms | 36.6〜53.5ms |
| Worker handler（正式候補生成を含む） | 828.2〜873.0ms | 2,009.4〜3,035.6ms |
| 往復 | 970.7〜1,092.9ms | 2,148.5〜3,258.3ms |
| 正式CAS保存/採用 | 2,332.9〜3,247.2ms | 2,448.5〜3,162.6ms |
| 履歴seal / projection | 0.9〜1.4 / 19.1〜46.9ms | 1.4〜1.6 / 147.3〜179.3ms |
| root参照 / IDB value全体 | 107〜108B / 約1.88MB | 107〜108B / 約3.12MB |

rootが小さいのは外部root-body/chunk参照方式による。容量をrootだけで評価しない。maxRSSは同一Node processの累積high-water約1.00〜1.11GiB（Worker専有値ではない）。snapshotのコピーと契約/保存審査が大きい。公開前の実iPhone・長期履歴での測定/必要な改善は残る。今回、保存審査/履歴/契約処理を性能のために省略しない。#576や今回legacyの条件差から改善/悪化を断定しない。UI応答性の定量評価と実iPhoneは未検証。

## 残受入と次優先

1. 特殊日程の正式実暦進行・不可避の不戦/双方不成立・dated PS/非試合休養tick・戦術結果の共通確定。
2. 人向け正式CPUオファーと期中FAの提案経路、全委任設定の明示接続。
3. シナリオE: Phase1-Cの正式春worldから健全な合法編成を維持/構成して翌年度初戦・保存・別process再開。#575の14人編成を成功証拠にしない。未達は1-D/1-Fの残要件として保持し、直接補填しない。
4. Phase1-Fの通年/長期・実iPhone・容量/メモリ/応答性。一般公開は最終受入と開発者承認までOFF。

大型rawは`/tmp/phase1d2-*`、ローカルログ`/tmp/phase1d-*.log`、画面traceはworkspace `test-results/`（Cloudタスク一時ディスク存続期間）。小型性能JSONと代表画像はGitへ保持。既存証跡は削除しない。CI artifactは既存保持期間を維持する。

開発中の新規Hookケースでは、1ケース内の2正式保存が競合負荷下で既定10秒を超えたため、初期化をbeforeEach、保存/復元と次試合の責務を別ケースへ分離した。実計算・正式保存・次試合のassertは維持し、timeout/skip/retry/CI設定は変更しない。producer末尾の全world審査は直後の候補審査でも同じ同期worldに行っていたため重複1回だけを除去した。

ローカル最終関連30件（producer7、Hook保存5、Hook protocol18）が2workerで成功。旧処理拒否/実Worker/契約/legacy財務等116件も成功。Chromium3幅は実操作3/3成功（代表画像は[browser](browser/)）。最終コードの全必須CIは別途PRで確認する。

独立追加レビューで、保存barrier中の通常自動はmode_selectからhubへ戻れず復旧操作が見えない経路を確認した。ModeSelectへ既存recoverを明示接続し、復旧待ちの再試合/戻るを遮断する。実publish/React採用後にack読取を失敗させ、説明/復旧ボタン→day2ホーム→再読込、primary書込1回をChromium390pxで確認した（[画像](browser/recovery-390.png)）。barrierの緩和はしていない。

復旧案内はChromium360/390/1440pxで3/3成功。新規ボタンは44px以上の操作領域を持ち、復旧待ちの通常計算/戻るを無効化する。既存モード画面の全面刷新は行わない。

## シナリオEの実データ確認（未達）

2026年seed20261129の実858試合/二軍143round/正式PS/市場37ターンを既存CLIで再生成し、既存正式春builder→年度開始→正式保存→別process復元を実行した。2027年・world全体・球歴・1,141選手の所属/コンパクト球歴が一致し、春のreplayは不変（[別process記録](spring-resume.json)）。これは翌年度初戦の成功を意味しない。

[編成不足の証拠](spring-boundary.json): 自球団14人、正式余力252,301万円、捕手/一塁/右翼/打順不足。共通producerで初戦を要求すると「DHなしの先発は重複なしで8人必要です」で拒否し入力hash不変。#575の14人を開幕成功根拠へ流用せず、今回も成功扱いにしない。直接の資金不足ではなく、検証CLIで人間更改を行わず未更改を満了退団させた方針が編成不足の原因である。これを全ての合法なGM経路で開幕不能と一般化しない。

合法な冬の更改維持、または補強と回答待ち日付進行・編成を通常操作で成立させ、十分な名簿から翌年初戦/CAS/再開まで検証する残受入を1-D/1-Fに保持する。現preseasonで編成不能のまま回答を待つ場合、試合をしない正式な日付進行のUI接続も未検証/未接続である。重要判断の自動代行や選手/給与/予算/契約補填で穴埋めしない。

再生成:

```sh
node scripts/validate-annual-played.mjs --out /tmp/phase1d2-spring-source --seed 20261129 --stop-after market-turn-37
NODE_ENV=production node scripts/validate-phase1c.mjs /tmp/phase1d2-spring-source/20261129.checkpoint.json /tmp/phase1d2-spring
NODE_ENV=production node scripts/resume-phase1c.mjs /tmp/phase1d2-spring
```

rawのroot/IDB export/ready/spring checkpointは上記`/tmp`（一時ディスク存続期間）。新規の長期保存形式ではない。小型の拒否/復元結果とSHA-256をGitへ残す。最終性能JSONは個人成績proof・重複審査除去を含むproducerで再計測した。初回値との差をコード改善の因果効果と断定しない。CPU正式取引の候補について共通CAS→cold loadの台帳/所属/予算/移籍履歴一致も追加検証成功した。

開始worldについても、自球団だけでなく全CPUの公式戦成績が開始roundと一致することを計算前に要求する。CPU成績だけ1試合先行する条件は修正前に受入→修正後拒否（RED→GREEN）。producerの正常/拒否8件は成功した。

## CIの間欠失敗の扱い

`227f944f`のCI run 47950703000では本体build/全単体・統合、annual進行/復旧を含む初期化進行群などは成功したが、既存WebKitのfinance 1280px（選手詳細が見つからない）とhuman rookie 1440px（2件目の留保完了表示が見つからない）が各1件失敗した。該当画面に関係するruntimeが同じ直前run 47948839988は両群成功。独立read-only確認でも、今回の共通commit変更からこの症状に至る確定経路は確認できていない。原因を確定した・解消したとは報告しない。

CI artifactのAzure blob取得はproxyのCONNECT 403で阻止された。代わりにDebian公式パッケージのchecksumを照合し、不足WebKitライブラリを`/tmp/phase1d-webkit`へ展開して両ケースをローカル実行し、既存assert/期限/retry0のまま各1/1成功した。ライブラリは実在/リンクを確認し、user領域を見ないhost preflightだけを環境変数で省いた。テストskip・期待値緩和・CI設定変更・システムライブラリ変更はない。ローカルWebKit全suite/実iPhone成功という意味ではない。

最終HEADの必須CIはPR本文で確認し、この旧runの失敗を隠さない。原因未確定の間欠UI失敗は残リスクとして保持する。今回と関係する実装差分・再現のない画面へ推測だけの修正は加えない。


## PR #579 追加レビュー修正（2026-12-08）

開始時HEAD `24686ad03c2faec5eaac5f434416ab9320f37ff1`、最新main `ce4d5ebce97bb59d51c51c279e5335f795ec1c4b`、AGENTS/関連仕様・既存テストと照合して次の2件を独立再現した。

- P2: 各試合のcoreは正しく負傷/注目試合を返すが、annual producerが最後のbatchMetaだけを採用していた。完了した試合のイベントを順に連結し、coreの既存選定と共通上限8件を再利用。開始順位/戦績と終了順位/戦績を保持し、BatchResultの既存表示へそのまま渡す（画面本体の変更不要）。
- P3: Hookの安全検査でcountを切り詰めてからrequestへ渡し、元の要求数が失われていた。annualのみ要求数を保持し、Worker/候補審査の既存annualGameCountで上限を維持。非永続gameProgressにrequestedCount/executableCount/completedCount/stopReasonを返し、保存成功後に特別日程・最終公式戦前・契約回答を区別して通知。0件は計算/保存前に理由だけを通知し、保存済みと誤表示しない。

追加回帰: `annualGameProgress.summary.test.js` 5件と`useSeasonFlow.protocol.test.js`追加8件（同ファイル計26件）。第2戦のみ1日負傷→第5戦までに回復を強制し、表示に残ること、全期間なしの場合のみ「負傷なし」、CPUの期間先頭8件、開始/終了順位戦績、単日5回とのteams/一二軍/履歴/news/mailbox同等、途中停止の完了分だけ、最終戦前/契約回答、要求数保持、正常時通知なし、0件開始なし、保存失敗時の表示を検証。修正前の負傷欠落と要求数喪失/契約回答通知の失敗を確認し、追加後31/31成功。重いfixture準備は段階別beforeAllへ分離し、既定timeoutを維持。

既存ブラウザ進行テストの固定乱数を`summary-0`に設定し、第5戦に発生・第6戦に発生なしの負傷を、第2〜6戦の5試合まとめ結果に表示するassertionを追加。実Worker→正式保存→結果→cold reload→次試合、360/390/1440pxを維持し、CPU8件と保存済み表示も確認する。一般annual公開OFFのため既存内部fixtureを使い、実iPhoneの証拠にはしない。

関連検証の初回（Vitest2workersとブラウザ/SSR検査を同時実行）は14ファイル109件中108成功、`useGameState.annualGames.test.js`の保存失敗→再試行1件が10秒timeout。同時プロセスのCPU負荷を確認し、assertion・期限・CIを変えず、負荷を分離して当該ファイルを検証する。ローカルWebKitはOSライブラリ不足で起動要件を満たさず、最新HEADのCIで結果を確認する。最終CI/実行URL・独立追認はPRの最新報告を参照。

本修正は表示用集計と通知のみ。request形状/Worker protocol1/保存境界、乱数消費、world更新、schema1/DB5/公開OFF/legacy/CAS/barrier/復旧は維持。AS/第143戦/PS等の正式接続、翌年自球団14人で初戦不成立、通年/複数年/実iPhoneは引き続き未解決・未検証。マージ/自動マージは実行しない。

## PR #579 CI安定化（2026-12-08）

開始HEAD `c9150ae0dfc0bc6094a30fae1cff6b557a3c7647` / main `ce4d5ebce97bb59d51c51c279e5335f795ec1c4b`。run [48001224437 attempt 1](https://github.com/shotaro-hue/baseball-manager/actions/runs/48001224437/attempts/1)は116件中108件、[attempt 2](https://github.com/shotaro-hue/baseball-manager/actions/runs/48001224437/attempts/2)は109件成功後、進行群が30分ジョブ上限でcancelled。assertion失敗なし、集約failureを含む12/14で未達。旧成功runとの共通ケースは所要時間中央値約1.48倍で、annual実行前の未変更legacy初期化も既に遅い。実行環境差の詳細は未確定であり、環境原因と断定しない。過密な単一ジョブの処理量を減らして、この変動下でも完走する余裕を作る。

- 同じ2specを元のproject設定のまま、F03/F04/UI-03/UI-01Bの80件と、残る36件へ分ける。相補なgrepInvertを追加し、WebKitの既存grep/testMatchを保持する。テスト本体・実行順序の前提・beforeEach/afterEach・assertionは変更しない。
- 直近の成功済み109件を分けた実測合計は36件側のうち29件が587.8秒、80件側が1092.126秒。残7件は36件側で未完了だったため、この数値を完走時間とは扱わない。準備時間を含む実際の余裕は新HEADのCIで確認する。
- `verify-progression-e2e.mjs`は元configと両群のPlaywright実列挙を比較し、116＝36＋80・欠落/重複0、project設定、期待状態、注釈、期限の一致を検査。サーバー1件/root cwd、workers=1/retries=0も審査する。無効な分割指定は開始前に拒否する。
- 共通configを単一オブジェクトで継承し、webServer重複を防ぐ。testDir/outputDir、Vite cwd、HTML reportを元のrootへ固定する。両群のCI条件（CI=1、reuseExistingServer=false）で実ブラウザを起動し、annual390pxが1/1・UI-03B埋込確認が1/1成功。既存のUbuntu archiveテストも1/1成功。
- 既存の`e2e-initialization-and-progression`を保持し、`e2e-progression-roster-and-ui`を追加。build＋13 E2E群＋集約の全15チェックとなり、集約のneedsは全matrix成功を引き続き要求する。30分上限・各test期限・workers=1/retries=0・artifact保持14日は変えない。
- 独立レビューでWebKit選択、テスト集合、実行設定、共有前処理依存、必須集約を確認。新たな確定P0〜P2なし。最終SHA/全必須CIの実行URLと結果はPR本文の最新報告を参照する。

旧ログと[attempt 1 artifact](https://github.com/shotaro-hue/baseball-manager/actions/runs/48001224437/artifacts/16141804477)、[attempt 2 artifact](https://github.com/shotaro-hue/baseball-manager/actions/runs/48001224437/artifacts/16144029890)は保持条件を変更しない。Cloud作業領域`/workspace/pr579-validation/`にもログと初回artifactの控えがある（Cloudタスクの保持期間に依存、報告から取得可能）。ゲーム/セーブ/乱数/公開ゲートは変更せず、翌年度14人・未接続日程・実iPhone等の既知課題は未解決のまま。

### 分割実測と別件のWebKitクラッシュ

分割HEAD `3d143908`の[run 48034375211](https://github.com/shotaro-hue/baseball-manager/actions/runs/48034375211)で、36件側はjob13分38秒（E2E11分44秒）、80件側はjob14分55秒（E2E12分51秒）で成功。元116件すべてを30分上限内に完了し、分割効果を確認した。ただし別の既存hub-navigation群が57/58成功後、WebKit761pxの`page.reload()`で失敗したため全体は13/15、必須CI未達。再実行せず[artifact 16155764372](https://github.com/shotaro-hue/baseball-manager/actions/runs/48034375211/artifacts/16155764372)を保全した。

- traceでは保存後のteams/mailbox比較まで成功し、reload開始約1.51秒後にWebSocketが`Network process crashed`を報告、続いてdocument navigationが`WebKit encountered an internal error`で失敗。アプリpageerror/保存不一致や待機時間超過とは異なる。新分割configはこのhub群には適用していない。
- CIと同じUbuntu WebKit2215の公式zipを直接確認し、同梱libsoup 3.6.5を確認。[Playwright #42803](https://github.com/microsoft/playwright/issues/42803)はHMR WebSocketとnavigation中断で同じNetworkProcessクラッシュを報告し、[WebKit #74619](https://github.com/WebKit/WebKit/pull/74619)でlibsoup3.6.6へ修正、maintainerはPlaywright1.64収録を明言している。ただし今回のnative core/stackは未取得のため、同一の解放済みメモリ参照と断定はしない。
- 隔離worktreeで公式exact Playwright1.64.0（Node>=20、WebKit2370/27.2、libsoup3.6.6）を評価。WPE/GTK両bundleの3.6.6を確認し、旧3.6.5を与えた検査は拒否することを確認。システムライブラリの差替えや例外握りつぶしは採用しない。
- 同じ失敗ケースを旧新版それぞれ固定5回・worker1/retry0・同じassertion/期限で診断し、各5/5成功（旧版も非再現）。これをクラッシュ解決の証明にはせず、既知不良bundleの除去と新HEADの全CIを別に確認する。ローカルのみ不足OSライブラリを/tmpへ展開し、実依存解決後にldconfigキャッシュ由来の事前検査を省略した。CIは通常の公式環境/ホスト検査を維持する。
- 通常E2E全体は更新前後872＝872件、論理case集合・期待状態・期限・注釈の欠落/追加/変化0。全6device configに`screen: undefined`を追加して1.64のscreen転送変更を抑え、viewport/touch/deviceScaleFactor等の従来条件を維持する。device descriptor差はブラウザ版を表すUAのみ。新旧snapshotのデフォルトは意味が同じで、旧`missing`値を新版へ明示転記しない。非互換のaccessibility API利用等はない。
- package/lockの更新はPlaywright関連3パッケージと旧Darwin optional依存の除去に限定。CIのブラウザインストール直後にWPE/GTKの実bundle内libsoup版>=3.6.6とSHAを検査する。これはbundle内容の検証であり、プロセスmapsでの実ロード観測や今回rootcause確定とは区別する。hub群だけ`DEBUG=pw:browser`を追加し、PWDEBUG/期限変更/成功までの再試行は使わない。

失敗ログ・trace・旧新版の固定5回診断・全872件の列挙比較は`/workspace/pr579-validation/`に保存（Cloudタスクの保持期間に依存）。新HEADの全15必須CIと最終判断はPR本文へ記録し、旧run失敗を成功結果で隠さない。
