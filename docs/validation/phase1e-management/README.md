# Phase 1-E 経営・正式財務統合

基準: main `bbc40c14a9b23989adb04a2226236d61db7a7fff`、PR #580マージ済み。専用branch `feat/phase1e-management-economy`。一般annual公開OFF・schemaVersion 1 / DB5を維持する。

再開中にmainへ文書PR #582がマージされたため、最新`2ed9d39fd49510c39dc8d6fcbdd2f7363abe5cde`を取り込んだ。AGENTS/ARCHITECTURE/PRテンプレートのみの差分で、ゲーム/保存/検証コードは着手基準と同じ。新設索引の経営操作入口を今回の接続に合わせ、以下の既存正本・共通境界の判断を記す。

## 2026-12-14の仕様決定・コーチ実装

ユーザーは年額を実態に沿う固定額/幅のどちらでも可とし、更新方法は「毎年、更新操作をしたコーチだけ継続する」を選択した。既存設計の年額800/1200/1800/3000万円を固定採用。別途採用費・月割り・給与抽選は追加しない。legacyの旧採用額/効果は保全する。

- 新規採用・明示更新・解任を既存編成画面から正式CASへ接続。職種は各年度1担当、グレード違いも拒否。解任後の確定年俸は残し、同年度の再採用は別の確定費用として加算。年度更新で再課金しない。未更新年度の給与・効果は0。
- オフは年度末成長保存後に翌年度分を操作し、当年度の効果は維持する。開幕前は当年度分。公式戦中は理由付きで変更拒否する。旧posting済みnativeは既存の成長遡及禁止を継承する。
- 正本は既存`contractEconomy.staffContracts`、変更proofは既存transactions。teams.coachesは当年度有効契約から投影し、既存の成長/回復/戦術入力を維持する。次年度契約を旧年度成長へ混ぜない。
- 旧給与・重複職種・未記録/孤立参照は自動修正/削除しない。正式操作は理由付きで保留し、legacy経路を維持。CPU新採用戦略は追加せず、既存CPUスタッフ年度費を専用審査で保全する。
- 新コーチ取引IDは平坦なsave/epoch/revision/年度/球団/職種の識別。前年IDを入れ子にせず、元契約の全照合はsignatureへ残す。

コーチ追加の独立レビューでは、旧CPU契約の同ID/異年度照合、旧posting済み保存の成長例外、不明な契約参照を持つ旧コーチの保全、更新IDの指数増大のP2を再現して修正。スタッフ12件+UI2件、20年度の更新ID回帰1件を独立成功確認。20年度ケースは時計設定のドメイン回帰で、実データの20年完走ではない。

追加ローカル検証: 契約/支出/成長/春/通常収支/既存runner185件成功、実データHook6件（うちスタッフCAS2件）を含む28件成功、最終スタッフ13件+UI2件成功。build成功。この実装中の検証群と、以下の実データ年度受入・最終HEADのCIを区別する。

## 現行実装との照合

| 責務 | 既存実装 / 今回の判断 |
|---|---|
| 正式支出 | `annualSpending`は選手給与・保証・留保・未更改計画・最低編成費・staffContracts・oneOffCostsを集計済み。新たな財務正本は不要 |
| コーチ | mainの`useGameState.hireCoach/fireCoach`は旧budget直接操作、grade違い同職種を許容。`staffContracts`は正本に存在するが操作未接続だった。Task 8の課題を既存正本/専用reducerへ接続 |
| コーチ効果 | `annualYearEndGrowth`はopen時の旧年度観測を保持。`regularGameUpdates`の守備回復と`simulation`の戦術はteams.coachesを使用。正式年度selectorへの接続が必要。成長式は変更しない |
| CPUスタッフ | 新規チーム生成のcoachesは空。現行CPUに新規採用戦略は見当たらず、勝手に新戦略を追加しない |
| 球場 | `stadiumUpgradeCosts`が新旧価格を所有、`clubFinance`が動員/価格/飲食/物販効果を所有。価格・収益式を維持 |
| 年度切替 | `annualOpenOffseason`→期末判断→成長→正式オフ/予算→ドラフト→`annualSpring`の順を維持。春は球場を保持・収支レジャーをリセット |
| 保存 | 共通`commitEconomyOperation`→`commitEconomyCandidate`→CAS→保存後採用/復旧を再利用。独自永続財布や独自保存処理を追加しない |
| 旧セーブ | legacyの採用額・coaches・経路は保持。旧重複や未記録給与の補正/削除、移行強制を行わない |

採用判断: 旧budget更新の局所延長では契約/保存の原子性が得られず、別の経営財布は正本を重複させる。既存の一般契約取引はスタッフ費の無断変更を禁止しているため、そのガードは残し、専用staff審査だけを小さく拡張した。個別reducerを既存共通CASへ渡す形なら、Phase 1-Fの年度・復元確認や将来の育成/施設でも成立条件と保存境界を再利用できる。未確定の施設/能力/CPU戦略は先行実装しない。早期の実名簿Hook保存で縮小root metadataの問題を独立再現し、既存保存形式に沿って補修した。

## 今回実装済みの球場経路

既存の「経営→財務→球場投資→確認→確定」から、選手契約等を含む正式見積を審査する。現年度/オフの予算年度へoneOffCostsを1件追加し、同じ候補でLvを1段階上げる。team.budgetは正式残枠の投影であり、現金収支へは加算/控除しない。チケット/動員等は既存のレベル参照をそのまま使用する。

transaction履歴へ操作・費用年度・購入時priceBookを保持し、冷読込で支出/レベルの両方向を照合する。保存失敗時はlive worldを採用せず、再試行可能。再送は同一receiptを返す。新規操作の古いrevision/session、不正レベル、最高レベル、正式予算不足を拒否する。既存の旧annual一時支出へ新proofを遡及強制しない。

財務画面へ正式な年度別支出（承認枠、給与/保証、留保/編成計画、コーチ、投資等、残枠）を表示する。投資の保存中/失敗/状態変更を既存操作付近へ表示する。

## 受入観点と検証の対応

| 対象 | 正常系 | 拒否・障害系 / 根拠 |
|---|---|---|
| コーチ採用・解任 | 正式年度契約・残枠・効果投影、解任後も確定年俸を維持 | 別grade同職種、予算不足、不正入力、古いrevision、成長前操作で元worldを保持。`annualStaff.test.js` |
| 球場 | 共通価格・oneOffCosts・Lv、既存動員/チケット/物販効果 | 最高/不正Lv、予算不足、重複再送、旧購入価格の翌春保全。`annualClubCosts.test.js`と既存clubFinance回帰 |
| 正式保存 | 実名簿由来annualの採用→保存→解任、投資→再保存→cold | 書込失敗/元root保持/再試行、ack復旧、二重操作、旧callbackのセッション拒否。`useGameState.economyClubCosts.test.js`6件 |
| 年度 | 成長後に翌年契約を保存、春に有効担当を切替 | 未更新担当の費用/効果0、春/更新の再実行で二重給与なし。ドメイン回帰と実データ年度runnerを区別して記録 |
| 旧保存 | legacy経路・既存CPUスタッフ費・旧posting成長例外を維持 | 重複/未記録/孤立参照を自動補正せず保留、確定済み旧CPU費を後の保存で削除する迂回を拒否 |
| 通常試合 | 既存成績/収支/回復、年度selector以外の式を維持 | 既存の通常/不成立/PS/保存CIを維持。#580の無関係な異常140境界は再実行しない |
| UI | 360/390/1440pxのコーチ/財務から確認・確定・保存再開 | 取消、重複grade無効、保存障害・再試行、状態変更、局所スクロール/横溢れ/pageerror。Node単体・Chromium/WebKit・実iPhoneを区別 |

新規E2Eのfixtureは`phase1e-fixtures.mjs`→既存`initialWorld`→実名簿/正式初期予算/annual constructorで生成する。テストだけの小型worldを実ゲーム受入の代用にしない。fixtureの保存とブラウザでの既存画面操作、実年度runnerでの契約/春/CASをそれぞれ確認する。

## 独立レビュー

別コンテキストで現行差分・実データ入口・正式保存経路を照合。以下の2件を再現し修正後に独立確認した。

- P1: 保存rootキャッシュは世代形式でteamsを省略する。完全worldを前提にした新比較は2回目の保存を失敗させた。独立した`economySaveMetadata.stadiumLevels`を利用する形へ修正。実データmyId=1の保存→再保存→正式CAS→冷読込→再保存を独立実行。
- P2: 過去の投資額を現在のclubFinance有無で解釈すると旧annualの翌春移行で価格が変わり拒否する。receiptに購入時priceBookを保持し、不変価格定義で検査。旧モデル投資→新財務初期化で修正前拒否/修正後成功を確認。

この初期の球場差分レビューで追加の確定P0〜P2はなし。後述のコーチ・年度受入・最終差分の独立確認とは区別する。

## 実装中の検証記録

- `npm run build`: 成功（既存chunk警告あり）。後続の最終CIがHEAD正本。
- `annualSpending.test.js`55件、`contractEconomy.test.js`79件、`FinanceActions.test.js`11件と球場7件: 計152件成功。
- 球場8件、FinanceActions11件、実データHook/CAS4件: 計23件成功。Hookは実名簿seed20261129・myId=1、保存/二重操作/残枠/冷読込/再保存/書込失敗/再試行/ack復旧/旧callbackを確認。Node/react-test-renderer/fake-indexeddbでありブラウザ操作と区別。
- 球場9件、既存spring9件、clubFinance36件、通常試合財務11件: 計65件成功。springは既存境界fixtureによる正式reducer・再試行であり、実データ年度完走の代替ではない。
- 新規実データE2Eは3幅の既存画面操作・確認取消・書込失敗・元状態保持・再試行・Enter確定・保存/再開・横溢れ・pageerrorを対象。初回は360成功、390/1440は5秒の新規assert待ち中にCAS処理中で失敗。新規ケースに既存annual同様の30秒の保存完了待ちを設定して再検証し、Chromiumの3幅すべて成功（約1分42秒）。既存テスト/CI上限/リトライは変更しない。
- 実iPhone未検証。WebKitはCIへ登録し、実機と区別する。

## 実データ年度受入

実名簿seed20261129 / myId=0のnative annual worldを既存`initialWorld`から生成した。初年度の最初の保存前に正式reducerで採用・解任・再採用・球場投資を設定する（このsetupと、実データHook/ブラウザのCAS操作確認は別）。初年度clockの選択は既存constructorの通常定義と同じで、保存済みworldの時刻や資金・選手を巻き戻さない。

- 初年度は打撃Lv1・守備Lv2採用→守備Lv2解任→守備Lv3採用。確定年俸800＋1200＋1800＝3800万円、activeは打撃/守備の2人、球場Lv1/投資10億円。143日程・PSを通過し、全store/rootのcheckpointを別processで正式cold読込してオフを続行した。
- 成長前の翌年度操作は元worldのまま拒否。成長保存後に打撃Lv1の明示更新とメンタルLv1の新規採用を正式CAS/厳密readbackで保存し、旧年度の成長観測が変わらないことを確認。
- 更改46提示、市場37ターン、申請4件判断、未更改27件満了、ドラフト/新人9件を既存の正式操作で進めた。136個の重複のないオフ境界を照合。人数・能力・資金の直接補填なし。
- 春と年度開始を通過し、全12球団で一軍/二軍・両DH編成・雇用/給与を照合。2027年の初戦/次戦を実際にシミュレーションして正式CAS/cold再開し、day3/revision164まで成功。自球団は59人、2試合とも未開催球団0、log66/95件。
- 当年度activeは打撃/メンタルだけで年俸1600万円。未更新守備の翌年度費/効果0、球場Lv1を保持、2027年投資費0（2026年の費用を再計上しない）。2027年の正式残枠は456916−312580−1600−2520＝140216万円。2028年以降の未契約スタッフ費0。旧年の確定費3800万円は履歴へ残る。
- 過年度698人（career683＋退出履歴15）の成績、PS計画、日本一、順位表を3境界で照合。archiveは既存`legacy_unverified`を維持し、信頼済みへ偽装しない。

[小型結果・全DB transportのbytes/hash](./annual-evidence.json)。エンジン/Hookはd469dc91と同一tree、最後の再開sourceは18970000。以後の差分はUI・CI・文書であり、年度runnerのソースも同じ。最後の再開計測区間は4730.53秒（startup coldと前processを含まない）、process maxRSS3541084KiB。初戦/次戦の計算9.44/10.18秒、seal/CAS/readback/cold/比較/証跡33.67/25.55秒、論理JSON29.73/30.05MB。純粋なIDB書込や実ブラウザ/実iPhone性能値ではない。既存台帳反復審査の長時間区間をPhase 1-Fの性能課題として残す。

完了後の53,597,788byteの全DB/root checkpointを別名保全し、別Node processで再度正式cold読込した。年/day/revision164・管理JSON・136境界・全12球団編成/雇用・過年度成績/PS/順位・archiveが一致し、新しい取引/試合なし。旧年度の更新要求再送も同じworldを返し、追加費用なし。transport SHA256 `ef11ed1fe34dc1525d01a385529272bf6a0edfbd21292b676b4ac0ada7db95ab`。これは検証用全store復元であり、ユーザー向けportableバックアップ受入や実iPhoneでの復元とは区別する。

rawは`/tmp/phase1e-stable/`と対応log、CPU profile（以下参照）に保持し、当Cloud環境の一時ディスク存続期間のみworkspace経由で取得可能。再開には全5store/rootを含むbinary checkpointを使い、JSON単体では代用しない。

```sh
NODE_ENV=production PHASE1E_MANAGEMENT=1 PHASE1D3_HEALTHY_OPENING=1 node --expose-gc --max-old-space-size=3072 scripts/validate-phase1d3.mjs /tmp/phase1e-reproduce --lifecycle
# 中断後は同じ出力先の保存済みcheckpointを別processで正式読込する
NODE_ENV=production PHASE1E_MANAGEMENT=1 PHASE1D3_HEALTHY_OPENING=1 PHASE1D3_RESUME_STORAGE=/tmp/phase1e-reproduce/checkpoint.bin node --expose-gc --max-old-space-size=3072 scripts/validate-phase1d3.mjs /tmp/phase1e-reproduce --lifecycle
```

## 残工程と次工程

Phase 1-Eの今回範囲: 正式hire/fire/renew、当年確定債務と非更新年0、年度効果、球場費/効果、CPUの既存費用保全と旧移行保留を接続し、実データ年度境界を通過。最新HEADの全20必須CIと最終マージ判断は[PR #581](https://github.com/shotaro-hue/baseball-manager/pull/581)を正本とする。旧契約が不明なannual保存の正式コーチ変更は元データを残して保留する。

Phase 1-D: 戦術/全委任の全面接続、人向けCPU新規提案は本件対象外。PS延期上限時の新決着規則も追加しない。#580の全年度・特殊日程受入は無根拠に全面再実行しない。

Phase 1-F: 本件の最終CI・レビューを満たした後、今回のNode/CAS通年と代表画面操作を統合したブラウザ年間通し、完全な保存復元、長期履歴下の応答性/実iPhoneを既存ROADMAPの条件で確認する。一般公開は別途開発者承認までOFFを維持する。

旧[Task 8 / A1-2d](../../superpowers/plans/2026-10-30-gm01-a1-integration.md#task-8-a1-2d-コーチ球場投資)のファイル案は採用要件にしない。球場とスタッフを現在の責務に合わせて分け、既存`annualSpending`・`staffContracts`・共通CASを再利用した。成長式を変更せず、旧計画の`player.js`ではなく実際の成長観測/通常試合回復/試合初期化へ年度selectorを接続した。旧採用額の12分の1への自動変換は実装しない。既存スカウト直接獲得の廃止を戻さず、CPU採用戦略や長期価格校正は今回に含めない。

変更前mainと同じseed20261129/myId=1の財務画面を3幅で撮影。`screenshots/main-finance-*.png`と`finance-before-*.png`が同一データでのUI変更前後、`finance-after-*.png`が投資保存後。正式表はDataTableFrame内で局所スクロールし、ページ横溢れはなし。実iPhoneや全キーボード巡回を実施扱いにしない。

## 追加UI・性能観測

- 3幅の最終球場E2Eは3件成功（約1分30秒）。新年度表の金額折返しを画像で確認したため、既存DataTableFrameの局所スクロールへ修正。360/390はフォーカス・右移動・残枠列までの横スクロールを追加確認し、本文横溢れなし。最終画像を差し替えた。
- `node scripts/benchmark-phase1e.mjs /tmp/baseball-manager-before /tmp/phase1e-2307.json`。baselineはmain bbc40c14の独立checkout、入力は`node scripts/phase1e-fixtures.mjs /tmp/phase1e-2307.json`で生成可能。seed20261129/myId=1、同じ投資後world、各1warmup+3sample・交互順。
- Nodeの保存用world検証時間はmain 86.52 / 106.25 / 79.22ms（中央値86.52）、変更後74.92 / 206.84 / 62.33ms（中央値74.92）。投資候補の準備266.38 / 242.99 / 268.04ms（中央値266.38）。両SSR contextを含むmaxRSS 459712KiB。少数sampleで揺らぎがあるため性能改善とは判定しない。CAS/IndexedDB書込・ブラウザ応答・実iPhoneの測定ではない。通常試合に新しいシミュレーション計算やCASを追加していない。

## 保存・再開・最終画面の追加確認

- 既存unconverted CPUスタッフ費をrevision増加後の保存で削除できることをREDで確認。保存履歴の(id,season)照合で全額保全し、nativeの証明済み解任だけendedBy追加を許す形へ修正。新ガード下の実データHook採用→冷読込→解任→冷読込を独立確認した。
- 管理検証のdemands親保存直後/子1件保存後の中断から、未実行の子だけ再開できるよう既存runnerの任意onStage経路を修正。requestは保存済みreceiptから復元する。子0/1/2件済みの3回帰が成功。springのread-only管理検査も、spring保存済みの再開で実行する。通常runner既定は維持。
- 最終近傍24件成功（スタッフ14・UI3・再開3・既存runner4）。旧保存/Hook/保存処理97件も成功（実データHook6、旧移行83、saveload6、UI2）。
- コーチの実ブラウザ3幅は各採用→保存再開→解任と年俸保持を成功確認。画像で旧dark cardと文字色の衝突を発見し、パネル内だけDS v2の白背景へ修正。背景色の回帰assertを加えた最終3件も成功（1分42秒）。main同条件3枚と変更後9枚をscreenshotsへ保持。
- 実データ年度検証の初回は実装途中の変更混在を避けるためAS付近で中止。凍結16e60d5dの再実行は第143戦・日本シリーズ終了・各CAS/coldを通過後、同時実行中の重い検証を含む8GiB環境のOOMによりexit137。全年度成功には数えない。ログは`/tmp/phase1e-annual.log`と`/tmp/phase1e-annual-final.log`。初回のJSONをDB資源なしで正式resumeへ流用しない。
- 再実行は重い処理を並行させず、管理検証に限ってPS終了時点の全DB checkpointを保存する。中断時はneedsOpen付きの保存済み世界から正式open-offseasonを再実行する。ここまでの受入状態は進行中。
- スタッフ接続のNode比較は`node scripts/benchmark-phase1e.mjs /tmp/baseball-manager-before /tmp/phase1e-2219.json.preseason --staff`。同じ正式採用後world、1warmup+3sample・交互順。main 172.06/258.19/146.53ms（中央値172.06）、変更後146.05/132.81/141.83ms（中央値141.83）、準備418.12/458.66/445.08ms（中央値445.08）、両context maxRSS523088KiB。並行処理のあるNode観測で性能改善とは判定しない。実機/ブラウザ/CAS書込値ではない。

- d469dc91の凍結単独runは270.45秒で143日程・PS・CAS/coldを通過。PS終了時の全DB checkpoint（needsOpen）を別名保存し、JSON単体ではなく全store/rootを保全したところで検証processを意図的に停止した。以降は別processで正式open-offseasonから再開する。needsOpen再開で健全開幕比較元のoffseason.jsonも記録する補修を追加（製品コード不変）。ログ`/tmp/phase1e-stable.log`、transport `/tmp/phase1e-stable/postseason-checkpoint.bin`。

- 16e60d5dのCIはUnit/他E2Eが成功した一方、save-integrityの旧制度表示比較6件でAnnualCoachPanelのepoch参照エラーを検出。gsの派生coachManagementだけで表示を選んだためで、Routerを正式mode==='annual'のときだけ新パネルへ接続する形へ修正。既存assert・fixtureを変更せず、Chromiumの対象3幅を再実行して3件成功（46.4秒）。WebKitを含む全件は最終HEADのCIで確認する。
- 不正球場レベルをUIが「最高レベル」または「予算不足」と誤表示するケースを4件REDで確認し、値を補正せず投資不可理由を示す形へ修正。財務表示の既存回帰を含む33件が成功。

- HEAD `18970000` のCIはUnit/build・新しい経営操作のChromium/WebKit・保存互換を含む16ジョブ成功。既存WebKit年度進行の1件だけが次年度の試合モード待ちで失敗。artifact `16824397514` のtraceでは保存通知3500msの消去とクリックが重なり、scrollTop408→363、44pxのボタンが45px動いている（action619733.975ms→after619793.014ms）。試合開始エラーや例外はなくホームのまま。既存helperのpointer操作前に保存成功通知の消去を通常expectで確認する。試合/成績/保存assert・timeout・retryは維持。独立レビューもこの限定修正を妥当と確認。最終CI成功とはまだ扱わない。
- `189700001fb701ce2fc1242808c2f0a36727f64f` の製品差分とd469以降の補修を別コンテキストで再レビューし、新たな確定P0〜P2なし。契約証跡、職種重複、解任確定費、旧給与履歴、球場CAS metadata、春の年度投影を静的追跡。重いテスト・最終年度完走・CIは別検証として区別する。
- revision80からの更改回答区間を稼働中Node Inspectorで10.632秒だけCPU計測。8670サンプル中8308が既存`resolveRenewalReplies`配下、うち6438が`applyAnnualTransaction`配下。主な自己時間は`parseContractDate`/台帳`rowsFor`/`viewsFor`。`inspectAnnualStaff`/`inspectStadiumInvestments`はこの短い区間で0サンプル。#580で観測された台帳・留保反復審査と同じ経路であり、追加検査の全体負荷が0という主張や実ブラウザ性能値ではない。raw `/tmp/phase1e-market-current.cpuprofile`は当Cloud環境一時ディスクの存続期間のみ取得可能。ゲームstateを書き換えず、計測後クライアントを切断した。
- Homeの実ユーザーにも同じpointer移動を起こさないため、確認済みの手動保存成功の重複行だけを既存ヘッダーへ集約する最小補修を追加。既存dashboardオートセーブ表示、未確認/失敗/他の操作通知は維持した。新しいmanual Home回帰を修正前REDで確認し、既存37＋新5の全42件がGREEN（`/tmp/phase1e-home-layout-green.log`）。独立静的レビューも追加の確定P0〜P2なし。ゲーム/保存/Hookの処理には変更なし。
- Homeの3幅比較は同じ既存legacy新規保存fixtureを両版へ正式保存/読込し、通常の手動保存を実操作した。Chromiumの360/390/1440pxで、保存確認直後→実3500ms通知消去後のボタン位置がmainは各45px移動、補修後は各0px。ヘッダー保存済みは保持、横溢れ/pageerrorは全6件なし。実測とfixture hashは[home-layout.json](./home-layout.json)、前後6PNGは`screenshots/{main-home-saved,home-saved}-{360,390,1440}.png`。6枚を目視確認した。これは確認済み通知の消去境界の検査で、保存開始前を含む全font/レイアウト変更や実iPhoneを検証済みとしない。raw/log/一時測定scriptは`/tmp/phase1e-home-capture.log`と`/tmp/capture-phase1e-home.mjs`（当Cloud一時ディスク存続期間）。
- `1ee35379` のCI run [49481769621](https://github.com/shotaro-hue/baseball-manager/actions/runs/49481769621) は16ジョブ成功（Unit/build、新経営Chromium/WebKit、元のWebKit年度進行を含む）。roster-settingsは依存/ブラウザsetupに16分13秒かかり、88件中82件成功・テスト失敗0で30分上限cancelled、集約ゲートはfailure。成功とは扱わない。30分を維持し、旧8ファイルを既存roster-settings3ファイルと新league-and-farm-records5ファイルへ分割する。`--list`で36＋52=88、交差0、元集合と完全一致（Chromium85/WebKit3）を確認。Unit25分・E2E30分・1worker・retries0・全matrix必須を維持。これは収録確認で実行成功ではない。[分割/元artifactの証跡](./ci-roster-partition.json)。この時点の対象は19ジョブで、後述の保存CI分割後は20ジョブを最終HEADで確認する。

最終年度証跡は別コンテキストでraw11ファイルのbytes/hash、CPU profile、最終全5store transportを照合し、136境界・財務算式・2試合後/別process再開の一致を独立確認。エンジン/Hookのtree・runner同一性も確認し、追加の確定P0〜P2なし。最終HEADのCIは上記PRへ紐付ける。

## 1a51db0dの最終CIで検出した追加境界

run [49493586092](https://github.com/shotaro-hue/baseball-manager/actions/runs/49493586092) は16ジョブ成功。Unit/build・正式annual・新経営・分割した編成2群を含む。一方、WebKit360pxの旧ナビゲーション1件が失敗し、保存互換ジョブは30分上限で終了、集約もfailure。全成功には数えない。

- FA→トレードのクリック時、確認済み手動保存通知の3500ms消去が重なり、44pxのメニューが59px移動した。traceの入力点y436.98/box上端414.98、消去後の上端355.98でrouteはFAのまま。artifact16856628846（SHA256 `3a58b7dc051f6acb79cd5a4d5b4f6c40e905a139ec64dc5a2e3e6850d53b694d`、2026-12-29まで）。確認済みmanual成功だけをFAでも既存ヘッダーへ集約し、未確認/失敗/獲得結果・旧Scoutの明示manual表示は維持する。
- 新しいFA5ケースの修正前RED→修正後GREENと旧42件、全47Unitが成功。既存ナビ旅程/期待値/期限は変更せず、実ポインタを実3500ms消去の前後で保持する3幅回帰を追加。修正前Chromium3幅は59px移動・FAのままで失敗、修正後3幅と元360px旅程は成功。[位置/取得元](./fa-save-layout.json)と`screenshots/fa-save-{before,after}-{360,390,1440}.png`へ保持し、前後6PNGを目視確認した。
- 同じ4ケースはローカルWebKit2370でも成功（1.5分）。初回の通常起動はDebian13のhostライブラリ不足で失敗したため、その試行は成功に含めない。署名済みDebian配布の依存を`/tmp`へ展開し、公式MiniBrowser本体を同じ引数/環境変数＋依存ライブラリpathで起動する一時launcher/configを使用。リポジトリ/CIのブラウザ設定やassertを緩和していない。通常Ubuntu CI・実iPhoneとは区別する。raw/logは`/tmp/phase1e-fa-webkit-actual*`（当Cloud一時ディスク存続期間）。
- 保存互換はbrowser/OS setup15分04秒、227件中184成功・assert失敗0で上限に達した。8つのimport登録だけを新`save-contract-transactions.spec.js`へ移し、元の本体・`.cases.js`のテストコードを保全。旧227件＝基本保存113＋契約/年度114、交差0、Chromium114/WebKit113を収録確認した。定義ファイル/タイトル/期待status/annotationsで一意に照合し、移動に伴うentrypoint IDと元ファイルの8行移動を区別。元8importを除いた本体はbyte一致し、独立レビューもlocation/timeoutを含む集合一致を確認した。[収録/元artifact](./ci-save-partition.json)。
- 新entryを同じWebKit allowlistへ追加し、既存grepを維持。全18matrix群＋Unit＋集約＝20チェックを必須とする。Unit25分・各E2E30分・worker1/retries0・既存assertは変更しない。全20成功は最終PRのHEAD結果で確認する。

追加修正はUI・テスト登録・CI容量のみ。src/engine・src/hooks・年度runnerは既存の年度受入sourceと同じため、143日程/PS/オフの長時間受入は再実行せず、その証跡を再利用する。

追加差分を別コンテキストで独立レビューし、保存ケースの定義location/timeoutを含む同一性とFA通知の保持条件を確認。追加の確定P0〜P2なし。47Unit・Chromium4件・上記WebKit4件はそれぞれ実行済みであり、収録のみの227件とは区別する。

## 4dd6f4dbの保存確認完了境界

run [49543848158](https://github.com/shotaro-hue/baseball-manager/actions/runs/49543848158) は18ジョブ成功（Unit/build・新経営・ナビ・分割した保存2群を含む）。経営UIは115/116成功、Chromium390pxの既存成長→更改ケースが30秒timeoutとなり、集約もfailure。成功扱いにしない。

traceでは保存済み成長の描画を84318.753msに確認し、直後のtest内setScreen('hub')が84339.32→84352.004msにfalseを返した。useGameStateの既存economyCommitRefガードは、adoptionの描画後もfinalize/アーカイブ確認完了まで正しく画面切替を拒否する。テストが戻り値を確認せず、一度だけ呼んだためretire_phaseのまま契約ボタンを待っていた。資金/給与不一致や保存失敗ではない。

隣接offseason-growth-gateと同じ既存「受信箱へ」のenabled待ちを追加し、setScreen成功もassertする。保存ガード・全既存の成長/年俸/失敗/再開assert・30秒期限・retry0は維持。製品ソースは変更しない。失敗artifact16883505369（38,102,338bytes、SHA256 `d4316572ca7f82387d6ab19739e17108938349c010e6a08777748d1c763d7d5b`）はrunリンクから取得可能（14日保持）、ローカル`/tmp/phase1e-management-ui-4dd.zip`と展開traceは当Cloud一時ディスク存続期間。

補修後は`npx playwright test management-decisions.spec.js --project=chromium --grep 'growth before renewal' --workers=1 --retries=0`で3幅成功（36.2秒）。同じ公式WebKit2370本体の一時launcher/configで3幅成功（56.5秒）。各テストの既存30秒期限を維持し、ローカルlogは`/tmp/phase1e-growth-ack-{chromium,webkit}.log`。独立レビューもtraceのfalse・既存UIのbusy/recovery制御と同期待ちの妥当性を確認し、追加の確定P0〜P2なし。engine/hooks/年度runnerは4dd6f4dbと同一であり、長時間年度受入は再利用する。最終HEADの全20必須CIはPR #581へ紐付ける。

## 7fb06f4eの共通保存通知・診断読込

run [49548753477](https://github.com/shotaro-hue/baseball-manager/actions/runs/49548753477) は17成功、ナビ/進行UIの2ジョブ失敗、集約failure。Unit/build、正式annual、新経営、保存2群、経営UIの前回成長ケースを含む既存試験は成功。全成功扱いにしない。

WebKit761pxの旧巡回でrecords→OBが逸失。manual保存の通知はHomeで非表示でも別sectionで再表示され、3500ms消去時にOBが59px動いた（trace gyof@4756のbox上端361.1875/入力点383.18）。画面別例外ではこの再表示を残すため、確認済みmanual成功は共通Hub headerへ集約し、既存Scoutの明示manual・autosaveの従来条件・未確認/失敗/他操作通知は維持する。13routeの追加Unitは修正前13fail/旧47pass、修正後60/60pass。recordsの実ポインタ4幅360/390/761/1440は修正前すべて59px移動で失敗、補修後は0px・OB遷移成功。元761px巡回を含むChromium5件（1.5分）/ローカル公式WebKit5件（2.0分）成功。前後8PNGを目視確認した。[位置/raw取得元/hash](./common-save-layout.json)、`screenshots/records-save-{before,after}-{360,390,761,1440}.png`。WebKitは前述と同じ一時host依存/launcherで、通常Ubuntu CI/実iPhoneとは区別する。

もう1件は「残り全1試合→PS→進行保存」の診断pollが5秒以内に結果を返せなかった。traceの正式保存は975155msに完了。2回目のreadSaveは976361.855→978698.875msに実際のday144/revision13/W141 L1 D1＝143試合を返すが、loadGame自体のPerf103.8msに対して全world転送/計装を含む返却が約2.3秒かかり、初回の旧142試合の読込と合わせpoll期限を超えた。保存失敗や143への期待誤りではない。既存progression helperの`readSave({progressOnly:true})`をこの診断1箇所でも使用し、正式loadGameは維持したまま必要な当球団成績/元playerだけ返す。143期待・null再poll・5秒poll/60秒テスト期限は不変。小型証跡と失敗artifact16884348854のhashは上記JSONへ保持する。

独立レビューは両失敗のtrace/ZIP hash、共通manual条件の旧表示保全、正式読込と143の算式不変を確認し、追加の確定P0〜P2なし。製品engine/hooks/年度runnerは年度受入と同一で、長時間年度検証は再実行しない。最終HEADの全20CIはPR #581へ紐付ける。

診断読込補修後の既存ケースは、`CI_PROGRESSION_GROUP=roster-and-ui npx playwright test --config=scripts/ci/progression-e2e.config.js progression.smoke.spec.js --project=chromium --grep 'non-home remaining season action' --workers=1 --retries=0`で1件成功（21.5秒、ケース本体17.9秒）。log `/tmp/phase1e-remaining-progress-green.log`。他の試合/成績/保存assertや元ケースは変更していない。
