# Phase 2-D — 同一セーブの実3年連続運営

**2026-12-27 再統合:** main `0699ee4` と#587の最新記録を取り込み、[変更影響・局所再検証・既存3年結果の継承判定](./reintegration.md)を追加した。以下の既存3年結果・欠測/保持制約は履歴として維持する。統合後HEADの必須CI・性能例外・最終マージ判断は#586本文を参照する。

開始mainは `30345e27204f532b302609e790faf4be094243ff`（PR #585のmerge commit）、開始時の未マージPRは0件。ブランチは `test/phase2d-three-year-played`。AGENTS/ROADMAPと既存1-F/2-Bの関連箇所だけを確認した。一般annual公開OFF、schemaVersion1/DB5、既存セーブ互換、Hook/Worker/共通取引/CAS/保存後採用を維持する。

## 範囲・再現

seed20261129、読売ジャイアンツ、内部入口 `/baseball-manager/e2e/fixtures/phase1d/index.html?new` の正式constructorから1系統。年の書換え、新worldへの差替え、資金・人数・能力の補填、架空の実績は使わない。実ゲーム用セーブには操作しない。

```sh
npm ci
npx playwright install chromium
npm run dev -- --host 0.0.0.0 --port 5173
node scripts/validate-phase1f-browser.mjs /workspace/phase2d/browser --years=3 --gm-policy-approved
# 中断後は同じoutの正式保存を確認してから再開する
node scripts/validate-phase1f-browser.mjs /workspace/phase2d/browser --years=3 --resume --inspect-only --export-world
node scripts/validate-phase1f-browser.mjs /workspace/phase2d/browser --years=3 --resume --gm-policy-approved
node scripts/verify-phase1f-checkpoints.mjs /workspace/phase2d/browser
```

`--years`省略時は従来の単年度境界名/GM方針を維持する。3年モードは年度別の境界名・画像・profileを使い、完了には同一saveIdの全9境界と2029年2試合保存を要求する。再開は既存の正式loaderから行い、成長・留保・ドラフト・開始receipt・春引渡し済みの操作を重ねない。

## GM方針

ユーザーが検証用3年分のGM判断を一任。既存一括自動編成を春に使用し、引退を受け入れる。更改は要求額100%・単年。2026年だけ、合法な2年契約が可能で要求年俸1000万円以下の対象を要求額→ID順で2名選び、100%・2年を提示する。対象/金額/理由は小集計に残す。公式予算審査を通らなければ停止して判断する。ポスティング申請は拒否し、任意FA/トレード/ポスティングは行わない。FA補償は金銭、ドラフト委任、新人は正式条件。既存1-Fと同じLv1打撃コーチ・Lv1球場を初年度に契約し、翌春はコーチ更新。これは検証専用自動操作であり製品の自動GM機能ではない。

## 照合・計測の定義

年度末・翌春・翌年初戦後は、正式保存完了を待ち、Chromium persistent contextをcloseしてprocessを終了する。閉じたprofileの全5storeとlocalStorageをhash照合したcopyを新processで起動し、正式loaderへ渡す。13項目の既存比較に加え、既存 `fingerprintWorld/assertSameWorld` と全球歴generation hashを照合する。archive監査は全主/予備2世代を正式loaderで読み、過去成績/PS/順位/二軍/試合履歴/退団履歴を確認する。各後続境界でも過年度archive/career行が不変・一意であることを確認し、正常な当年更新と区別する。

- 操作wall時間はブラウザUI操作と正式保存、関連画面更新を含むms。まとめ試合はインタビュー/会見処理・観測も含む。途中環境中断と計測配列の未公開で失われたbatch時間は欠測とし、再実行で埋めない。
- `restore.wallMs` はhash観測・process起動・閉profile copy・cold復元・hub処理を含む全境界検証時間。純粋な保存/復元時間とは呼ばない。
- 監査copy上で全世代の読み取り検証後に、正式 `saveGame/loadGame` を追加実行して保存/復元msを測る。元profile/証跡は変更しない。これはブラウザ上の同一境界入力に対する追加測定であり、元UI操作の所要時間とは区別する。
- Node RSSはobserver processの瞬間byteとprocess累積maxRSS KiB。Chromium RSSはCDPで列挙した当該browser process群の瞬間RSS合計KiB。共有pageの重複を含み、browser peak heap/実iPhone値ではない。Vite server RSSは含めない。
- 全5store容量はvalueのUTF-8 JSON byte（key/索引/LevelDB物理容量を含めない）。localStorageはkey+valueのUTF-16 byte。world JSON byteやorigin estimateと混同しない。今回の環境/入力以外への改善率や年数上限は主張しない。

## 結果と年度別実測

同一saveId `budget-forecast` の2026/2027/2028各143試合・AS/PSと3回の年度移行を通過した。9境界で正式保存→process完全終了→復元→照合が成立し、2029年初戦610の復元後、次戦611・3日目を保存した。進行/監査ともexit0。監査10地点×3世代の正式load、全5store/DB5とlocalStorageのhash、既存fingerprint、全球歴・過年度archive・契約/金融の累積保全に重大不整合0件。

各attemptのHEAD・runner SHAと、導入後のproduct tree/diff SHAを記録した。初期attempt1〜3のrunner本文は未保持で、本文も保持しているのは4〜17。初期3回のrunner本文を完全再取得できるとは扱わない。製品側の3修正は実入力の旧/新候補全world SHA一致と過去結果への非影響を確認して同じ正式保存から再開した。最終の検証コード・監査は `910750ea`。実3年進行時の製品srcの最終変更は `ed389d8e`。完走後のCIで検出した公開結果の可変性は `ca9d806e` で補修した（下記）。PR最新HEADの必須CIと最終レビューはPRのValidation欄を正本とし、CI未成功を合格扱いにしない。

| 操業年 | 記録済みまとめ試合 (s) | CPU整理 (s) | 回答37ターン計 / 最大 (s) | 翌春移行 (s) |
|---|---:|---:|---:|---:|
| 2026 | 188.96（92試合・50試合欠測） | 106.66 | 1150.34 / 252.31 | 45.77 |
| 2027 | 1096.19（141試合） | 87.14 | 2588.02 / 468.46 | 67.31 |
| 2028 | 2736.36（141試合） | 180.37 | 2743.57 / 410.08 | 80.87 |

2026年の開幕1試合、2027/2028年の先頭2試合は単試合操作であり上表のbatch時間に含めない。2026年の50試合のbatch時間は環境中断で欠測。失敗した未公開候補の時間も成功batch/ターン計に含めない。表は異なる入力・コード時期を含む観測値で、年次の改善率ではない。

| 操業年 | Node瞬間RSSの観測最大 (MiB) | Node process累積maxRSS (KiB) | Chromium群RSS合計の観測最大 (GiB) |
|---|---:|---:|---:|
| 2026 | 1472.6 | 1613712 | 3.44 |
| 2027 | 1733.9 | 1881928 | 3.56 |
| 2028 | 1836.0 | 2226120 | 4.59 |

操業年には当該オフと翌春/初戦の境界を含む。RSS観測はpeakを保証せず、Node累積maxはprocessの再開で区切られる。2029年初戦後の旧転送処理はCloud全体の8GiB制限でOOM killに至った（下記）。8GiBをChromium単体のRSS値とは扱わない。文字列転送修正後の境界・監査で追加OOMは0件。

| 操業年・地点 | localStorage (KiB) | 全5store値JSON (MiB) | 境界処理 (s) | 監査初回load / 追加save / readback load (s) |
|---|---:|---:|---:|---:|
| 2026-year-end | 17.45 | 64.79 | 62.79 | 0.54 / 3.15 / 0.58 |
| 2026-spring | 17.43 | 56.01 | 75.78 | 1.27 / 6.74 / 1.11 |
| 2026-next-year-first-game | 17.45 | 58.93 | 75.94 | 1.37 / 6.72 / 1.06 |
| 2027-year-end | 17.39 | 111.22 | 131.92 | 1.74 / 8.90 / 1.83 |
| 2027-spring | 17.68 | 100.50 | 114.08 | 2.87 / 13.17 / 3.14 |
| 2027-next-year-first-game | 17.67 | 100.98 | 129.58 | 2.51 / 13.74 / 2.67 |
| 2028-year-end | 17.38 | 160.52 | 180.84 | 3.26 / 16.61 / 3.22 |
| 2028-spring | 17.63 | 144.64 | 158.30 | 4.54 / 22.48 / 4.42 |
| 2028-next-year-first-game | 17.74 | 154.58 | 67.65 | 4.62 / 20.05 / 4.71 |

最終次戦保存後の監査copyは初回load 4.36s、追加save 24.44s、readback load 4.03s。境界処理はコピー・複数process起動等を含み、純粋な保存/復元時間とは区別する。coldアプリ表示時間が記録された地点、store別件数/容量/hash、全12球団の当該年度承認予算は [summary.json](./summary.json) を参照。

| 各オフ後の春 | 契約台帳 | 解決履歴 | 取引 | 全球歴行 | 退団履歴累計 | archive / 金融保全行 |
|---|---:|---:|---:|---:|---:|---:|
| 2027 | 2099 | 1042 | 2705 | 4450 | 87 | 274 / 7050 |
| 2028 | 2481 | 1531 | 4286 | 5170 | 203 | 579 / 10281 |
| 2029 | 3387 | 2508 | 6942 | 5825 | 334 | 908 / 16052 |

更改は3年計307件受諾。選んだ坂本達也/西川歩の240万円/年・保証付き2027〜2028年2年契約を、各後続境界で一意かつ条件不変として確認した。年度ごとの自球団新人契約は7/3/1名。Lv1球場の確定費100000万円を1件、打撃コーチ800万円/年の2026〜2029年分を保持する。承認予算・確定契約/費用は正式validatorと累積履歴で検査し、資金の補填は行わない。

自然発生した退団・移籍、国内FA宣言8件とCPU市場加入23件（released）を記録した。引退履歴は2026年12名/2027年17名/2028年8名を含む。宣言FAの獲得・再取得、FA補償（台帳なし）は未発生・実経路では未検証。自球団の任意FA獲得/トレード/ポスティングは未実行。archiveの `legacy_unverified` は既存の未検証legacy由来表示を残すもので、今回の全30世代で必要receipt/chunkの `incomplete` は0件。

実ブラウザ進行の想定外停止は累計7件を保持した。製品側3件、検証側3件を修正し、25試合候補の待機期限到達1件は既存の10試合単位を選ぶ例外判断で継続した。25試合単位の性能問題の解消や5年の安全性は主張しない。

画面確認: [2029春](./images/2029-spring.png)、[初戦結果](./images/2029-first-game.png)、[復元後の次戦保存](./images/2029-continued.png)。それ以前の必要境界画像もrawに保持し、確認済み。

## 証跡保持

大型rawは `/workspace/phase2d/` と `/workspace/phase2d-*.log`。各境界の閉profile・復元profile、report/progress/監査、全画像、inspect worldを保持する。runner本文はattempt4以降のみで、初期3回はHEAD/runner SHAの記録だけが残る。保持期間はこのCloudディスクの存続中のみ。既存1-F/2-A/2-B証跡は削除しない。調査用exportの旧固定名 `inspected-world.json` は2027年調査時に2026年分を一度上書きした。旧export単体の完全再取得はできないが、正式境界profile・hash・ログは保持している。以後のexportは年/日/revision/試行番号付き、監査結果は実行ごとのディレクトリにも保持する。

Gitには小集計・source/raw hash・必要な境界画像だけを置き、環境消失後は上記commandで新規検証を再生成する（過去runと同一の保存metadata生成を保証するものではない）。

## 中断・問題

初回runnerのlocal変数名が復元判定関数をshadowして初期境界前に停止。ゲーム処理は未実行で、同じ正式初期保存から修正して再開した。利用上限によるセッション中断前の最終logは2026年119日目だったが、再開時の正式primaryは144日目/revision34を保持していた。保存済み最終batchを再実行せず、そのまま後続へ進んだ。

2027年オフの申請対応後に、要対応103件のバッジを持つ契約タブをrunnerの厳密名指定が見失った。正式primaryはrevision239・2027年更改提示0件を保持。実際のHubTabsNav部品を使うChromium回帰（通常/7件/103件）で旧指定のREDを確認し、ラベルと正式バッジだけを受け入れる指定へ修正してGREENを確認した。申請対応を再実行せず同じ保存から再開する。製品側の不具合ではなく、期限・retry・既存assertは変えていない。

2027年更改の52件目（中田歩夢・240万円・単年）は、クリック発火後に既存30秒期限へ到達した。正式primaryはrevision290・当該提示未公開を保持。閉profileと実worldを保存して停止し、Node単一提示profileで台帳の反復構築を特定した。既存検査後・共通取引のapply直前に、未実行の自球団offer-renewalだけ既存不変snapshotのledger/提示回答を共有する。配列容器と予算/費用metadataの可変性、初期/最終検査、replay、拒否時の元world、CASと保存後採用は維持する。新cache/保存形式/自動GM機能は追加しない。

基準srcは開始main、修正は `c97f5fde`。同じ実入力のNode診断は計算23.356秒→8.776秒（単一pair、安定した改善率を断定しない）。候補world全55,919,886byteのSHA256は両方 `20ca8cd030bcc2a8beac0ebe2cda6f9d14b2adba94858b08ab6c4130d7e4de7c`。process最大RSSは951704→1111908KiBと増えており、メモリ改善を主張しない。局所回帰では不変の旧契約の正規化回数54→5、関連6file137件と既存の更改UI/保存失敗/再試行/cold/確認応答の5 Chromiumケースが成功した。設計・実装の独立レビューでP0〜P2残件なし。

Node候補は正式保存へ採用しない。互換修正・同一結果のレビュー理由を `--reviewed-product-change=...` とattemptへ記録して正式保存290からUIで再開し、停止していた提示は既存30秒期限のまま正式291へ保存できた。実ブラウザの13主要状態hashもNode候補と全一致した。これ以前のゲーム結果を変える修正ではないため、過去の成功済み操作を再実行しない。当該提示の実ブラウザ検証も成功した。

2027年のCPU整理はrevision343（87.136秒、更改192/継続668/市場登録75）へ保存できたが、第1回答ターンが600秒の操作期限を超えた。正式primaryは343・オフ第0ターンを保持しており、当該ターンは未公開。閉profileとworldを保持して停止した。期限延長・自動再試行・新worldへの差し替えは行わない。

実入力のNode診断は765816msで完了し、CPUの逐次正式提示が87.9%、その中の全履歴再検査が80.1%を占めた。既存の新人一括処理と同じ責務分担で、未公開のCPU offer-faだけを隔離batchにまとめ、各子操作の共通command/引退予約/所属枠/年度別資金審査とID/保証/revision検査、先頭・末尾の全面検査、途中失敗の全体rollbackを維持した。単独提示APIの全面検査、選考順・条件・乱数・receiptは変えない。中間のworld投影も既存実装を共用し、予算/費用metadataは可変のまま返す。

修正前の小fixture回帰は全履歴検査52回で上限20未満にRED、修正後GREEN。逐次正式提示との完全JSON一致、後半拒否の全体rollback、replay、child revision上限、旧raw条件/可変metadata/cold再検査を確認。関連8file245件、CPU市場の既存18件、既存Chromium市場競合/cold試験1件を実行した。設計・コード独立レビューでP0〜P2残件なし。実r343のNode候補全64,152,792byteは修正前後ともSHA256 `03eabd049c136b253018b429c569a0c3df0ea6e0232b34cd9770a34d1a7710ff`。計算765816→117013ms、最大RSS1911760→1735604KiBだが、単一pairかつ途中環境再起動を含み、安定した改善率やブラウザ/実機の改善と解釈しない。候補は診断専用。正式保存343から公開UIで再開し、第1ターンは143732msで344へ保存できた。主要13項目hashは候補と全一致した。

2028年3日目の25試合まとめ進行は、候補24/25の表示中に検証側の120秒待機期限へ到達した。アプリの失敗表示ではなく、正式primaryは392・3日目のままで全25試合候補が未公開だった。閉profile・失敗画面・inspect exportを保持し、年や結果を補填せず、既存UIで選べる10試合単位へ変更した。runnerの `--batch-cap=10` は選択可能な試合数の上限だけを指定し、既定25と単年度経路を維持する。再開時の変更には `--batch-cap-reason` を必須としてattemptへ記録する。期限・retry・143試合/全12球団のassertは変えない。無効値7と理由なし変更はGM操作前に拒否を確認し、構文検査も成功。正式392からの最初の10試合は393・13日目へ保存でき、その後も同じ10試合単位で2028年の143試合とPSを完了した。これは通常の操作単位を選ぶ例外判断であり、25試合の性能問題を解消した主張ではない。

2028年オフ第4回答ターンも600秒を超え、正式567・第3ターンから先は未公開だった。実入力には更改66件/市場46件の回答が残り、Node診断は920307ms、約88.7%が共通取引内で繰り返す履歴の全面検査だった。最初の診断processは完了前に終了しており未完了logを保持、OOM記録はなく終了理由は不明。切り離した診断processで再測定した。

修正 `ed389d8e` はオフ回答だけ、既存resolver/共通審査/順序/乱数/IDを共用する未公開batchで検証結果を共有する。各childで加入待ち/人数枠/floor/全年度支出を再計算し、先頭・末尾で全面検査。候補のengine内採用もrevision検査とworld投影の成功後まで遅らせ、受諾失敗から同ID取消へ戻す。groupごとのrevision圧縮、保留だけの場合の元world同一参照、予算metadataの可変性、単独API/シーズン中の経路を維持する。回帰は全面履歴検査39回で上限30未満にRED→GREEN、旧独立reducer構成との完全JSON一致・取消fallback・人数枠再検査など10件、関連8file119件、既存Chromium市場競合/保留/cold2件が成功。設計/コード独立レビューでP0〜P2残件なし。

同じ実567入力の修正前後候補は全84,427,727byte、SHA256 `429dc82ef0ffa5f5ece41a3c32abb3a927c9381d08740c7031345d4f5ffcd7e0` が一致。Node計算920307→81383msの単一pairで、安定した改善率やブラウザ/実機への外挿はしない。最大RSS1984184→2011648KiBと増えており、メモリ改善は主張しない。Node候補は採用せず、理由をattemptに記録して正式567からUIで再開し、第4ターンは108225msで568へ保存できた。主要13項目hashは候補と全一致した。過去の成功済みゲーム結果を変える修正ではないため、過去操作は再実行しない。

独立レビューで初戦前の開始済みpreseasonと、新人引渡し済みready-for-springの再開guardを補修した。archive監査のMap化による過年度重複見逃しも一意性assertで補った。製品側の修正とは区別する。最終レビューで、再開GM方針を初回hub操作より前に照合し、DB5の期待5store名集合も正式load前に検査するよう補った。不一致policyはブラウザ/attempt作成前に拒否、意図的にcareer_logsを欠かした別の空DB5 profileは監査の正式load前に拒否された。修正差分の独立再レビューでP0〜P2残件なし。

2029年初戦は610へ正常保存したが、9番目の境界のdomainProofでrendererが停止した。Cloud cgroupの8GiB上限到達とOOM kill 1件を確認し、進行を停止して閉profileを退避した。直前の正常境界は2029年春607。ゲームの保存失敗や履歴不整合とは区別する。原因箇所は検証observerが巨大world/球歴をPlaywrightの値ごとのobject envelopeへ転送する部分だった。検証側だけ、正式loader由来のJSONデータを文字列転送してNodeでparseし、既存fingerprintと全球歴SHAへ渡すよう修正した。監査の2つのworldも同じ転送に揃え、照合範囲・assert・期限を維持する。

退避610のcopyを正式loaderで読み、ブラウザ側とNode側で全world69,865,504byte/全球歴4,670,428byteのSHA、保存済み主要13項目の一致を確認した。Node診断maxRSS922404KiB、追加OOMなし。これはcoldな診断copyの単一測定で、元のwarmな操作時とのメモリ改善率は主張しない。関連する既存comparison/checkpoint 2file33件も成功。初戦は再実行せず、正式610から9番目の境界と次戦保存を完了した。設計/コードの独立レビューでP0〜P2残件なし。

最終成果物の独立レビューでも、9境界＋次戦・全30世代/5store・年度別集計・40ファイルのhash/byteを照合した。初期runner本文の保持範囲の記述を補正し、P0〜P2残件なし。

## 完走後のCIで検出した公開結果の可変性

初回CI846は19/20ジョブ成功、単体・統合だけが失敗した。既存 `tests/economy-save-migration.test.js` の24ケースが、保存審査へ改変を渡す前にreadonly例外で停止した。更改提示の私有snapshot共有が、公開戻り値のledgerへ凍結を持ち出していたためで、既存のwarm/cold callerの可変性を戻す必要があった。保存されたJSONに凍結descriptorは含まれず、実3年の保存・履歴欠落ではない。

修正 `ca9d806e` は公開sync/asyncの新規・成功・非replayの自球団更改提示だけ、既存の全検査/投影が済んだ後にledger/reservations/resolvedReservationsをまとめて複製して返す。入力・拒否・replayの参照、私有CPU/回答batch、保存形式/条件/順序は維持する。テストの意図的改変や保存拒否assertは変えず、既存151件をRED24→GREEN、関連4file196件を確認した。公開戻り値の未知field/台帳/変更配列を呼出側が編集できることも既存回帰へ追加した。

同じ実290入力の全候補55,919,886byteは従来とSHA256 `20ca8cd030bcc2a8beac0ebe2cda6f9d14b2adba94858b08ab6c4130d7e4de7c` が一致（Node計算10675ms、maxRSS1364388KiBの単一診断）。閉290の別copyを正式UIで操作し、既存30秒click期限のまま提示click10235msで291へ保存、主要13項目とcold復元を照合した。操作から追加読込/観測を含む全体は42467msで、click時間と混同しない。既存Chromium更改保存/失敗再試行/cold/確認応答5ケースも成功（23.8s）。候補は採用せず、3年本体611は操作しない。値・未知field・field順序が同一のdescriptor補修なので、成功済みの3年/10地点監査は再実行しない。設計/コードの独立レビューでP0〜P2残件なし。修正後最新HEADの全必須CIはPRのValidation欄を正本とする。

## 判定

実ブラウザの同一セーブ3年と保存監査は成立した。最新HEADの必須CIと独立レビューの最終状態はPRを参照する。5年の着手は保留を推奨する。今回3件の契約処理の停止と検証転送OOMを修正して成立したが、25試合単位の性能制約は残り、年数拡大後の所要時間・メモリは未検証だからである。開発者が結果と監視条件を判断するまで5/10年へ進めない。実iPhone Safari、完全バックアップ、一般有効化はPhase 3の別ゲート。
