# Phase 1-E 経営・正式財務統合（作業中）

基準: main `bbc40c14a9b23989adb04a2226236d61db7a7fff`、PR #580マージ済み。専用branch `feat/phase1e-management-economy`。一般annual公開OFF・schemaVersion 1 / DB5を維持する。

## 2026-12-14の仕様決定・コーチ実装

ユーザーは年額を実態に沿う固定額/幅のどちらでも可とし、更新方法は「毎年、更新操作をしたコーチだけ継続する」を選択した。既存設計の年額800/1200/1800/3000万円を固定採用。別途採用費・月割り・給与抽選は追加しない。legacyの旧採用額/効果は保全する。

- 新規採用・明示更新・解任を既存編成画面から正式CASへ接続。職種は各年度1担当、グレード違いも拒否。解任後の確定年俸は残し、同年度の再採用は別の確定費用として加算。年度更新で再課金しない。未更新年度の給与・効果は0。
- オフは年度末成長保存後に翌年度分を操作し、当年度の効果は維持する。開幕前は当年度分。公式戦中は理由付きで変更拒否する。旧posting済みnativeは既存の成長遡及禁止を継承する。
- 正本は既存`contractEconomy.staffContracts`、変更proofは既存transactions。teams.coachesは当年度有効契約から投影し、既存の成長/回復/戦術入力を維持する。次年度契約を旧年度成長へ混ぜない。
- 旧給与・重複職種・未記録/孤立参照は自動修正/削除しない。正式操作は理由付きで保留し、legacy経路を維持。CPU新採用戦略は追加せず、既存CPUスタッフ年度費を専用審査で保全する。
- 新コーチ取引IDは平坦なsave/epoch/revision/年度/球団/職種の識別。前年IDを入れ子にせず、元契約の全照合はsignatureへ残す。

コーチ追加の独立レビューでは、旧CPU契約の同ID/異年度照合、旧posting済み保存の成長例外、不明な契約参照を持つ旧コーチの保全、更新IDの指数増大のP2を再現して修正。スタッフ12件+UI2件、20年度の更新ID回帰1件を独立成功確認。20年度ケースは時計設定のドメイン回帰で、実データの20年完走ではない。

追加ローカル検証: 契約/支出/成長/春/通常収支/既存runner185件成功、実データHook6件（うちスタッフCAS2件）を含む28件成功、最終スタッフ13件+UI2件成功。build成功。最終実データ年度通過・ブラウザ・最新HEADのCIは引き続き検証中。

## 現行実装との照合

| 責務 | 既存実装 / 今回の判断 |
|---|---|
| 正式支出 | `annualSpending`は選手給与・保証・留保・未更改計画・最低編成費・staffContracts・oneOffCostsを集計済み。新たな財務正本は不要 |
| コーチ | `useGameState.hireCoach/fireCoach`は旧budget直接操作、grade違い同職種を許容。`staffContracts`は正本に存在するが操作未接続。Task 8の課題が残存 |
| コーチ効果 | `annualYearEndGrowth`はopen時の旧年度観測を保持。`regularGameUpdates`の守備回復と`simulation`の戦術はteams.coachesを使用。正式年度selectorへの接続が必要。成長式は変更しない |
| CPUスタッフ | 新規チーム生成のcoachesは空。現行CPUに新規採用戦略は見当たらず、勝手に新戦略を追加しない |
| 球場 | `stadiumUpgradeCosts`が新旧価格を所有、`clubFinance`が動員/価格/飲食/物販効果を所有。価格・収益式を維持 |
| 年度切替 | `annualOpenOffseason`→期末判断→成長→正式オフ/予算→ドラフト→`annualSpring`の順を維持。春は球場を保持・収支レジャーをリセット |
| 保存 | 共通`commitEconomyOperation`→`commitEconomyCandidate`→CAS→保存後採用/復旧を再利用。独自永続財布や独自保存処理を追加しない |
| 旧セーブ | legacyの採用額・coaches・経路は保持。旧重複や未記録給与の補正/削除、移行強制を行わない |

## 今回実装済みの球場経路

既存の「経営→財務→球場投資→確認→確定」から、選手契約等を含む正式見積を審査する。現年度/オフの予算年度へoneOffCostsを1件追加し、同じ候補でLvを1段階上げる。team.budgetは正式残枠の投影であり、現金収支へは加算/控除しない。チケット/動員等は既存のレベル参照をそのまま使用する。

transaction履歴へ操作・費用年度・購入時priceBookを保持し、冷読込で支出/レベルの両方向を照合する。保存失敗時はlive worldを採用せず、再試行可能。再送は同一receiptを返す。新規操作の古いrevision/session、不正レベル、最高レベル、正式予算不足を拒否する。既存の旧annual一時支出へ新proofを遡及強制しない。

財務画面へ正式な年度別支出（承認枠、給与/保証、留保/編成計画、コーチ、投資等、残枠）を表示する。投資の保存中/失敗/状態変更を既存操作付近へ表示する。

## 独立レビュー

別コンテキストで現行差分・実データ入口・正式保存経路を照合。以下の2件を再現し修正後に独立確認した。

- P1: 保存rootキャッシュは世代形式でteamsを省略する。完全worldを前提にした新比較は2回目の保存を失敗させた。独立した`economySaveMetadata.stadiumLevels`を利用する形へ修正。実データmyId=1の保存→再保存→正式CAS→冷読込→再保存を独立実行。
- P2: 過去の投資額を現在のclubFinance有無で解釈すると旧annualの翌春移行で価格が変わり拒否する。receiptに購入時priceBookを保持し、不変価格定義で検査。旧モデル投資→新財務初期化で修正前拒否/修正後成功を確認。

現段階の球場差分に追加の確定P0〜P2はなし。最終HEAD・コーチ・正式実データ年度通過・全CIの独立レビューとは区別する。

## 検証（途中結果）

- `npm run build`: 成功（既存chunk警告あり）。後続の最終CIがHEAD正本。
- `annualSpending.test.js`55件、`contractEconomy.test.js`79件、`FinanceActions.test.js`11件と球場7件: 計152件成功。
- 球場8件、FinanceActions11件、実データHook/CAS4件: 計23件成功。Hookは実名簿seed20261129・myId=1、保存/二重操作/残枠/冷読込/再保存/書込失敗/再試行/ack復旧/旧callbackを確認。Node/react-test-renderer/fake-indexeddbでありブラウザ操作と区別。
- 球場9件、既存spring9件、clubFinance36件、通常試合財務11件: 計65件成功。springは既存境界fixtureによる正式reducer・再試行であり、実データ年度完走の代替ではない。
- 新規実データE2Eは3幅の既存画面操作・確認取消・書込失敗・元状態保持・再試行・Enter確定・保存/再開・横溢れ・pageerrorを対象。初回は360成功、390/1440は5秒の新規assert待ち中にCAS処理中で失敗。新規ケースに既存annual同様の30秒の保存完了待ちを設定して再検証し、Chromiumの3幅すべて成功（約1分42秒）。既存テスト/CI上限/リトライは変更しない。
- 実iPhone未検証。WebKitはCIへ登録し、実機と区別する。

## 残工程と次工程

Phase 1-E: コーチ年額/更新方式の決定、正式hire/fire/renew、当年確定債務と非更新年0、正式年度効果、CPU/旧移行、実データ年度境界、最終独立レビュー/必須CIが残る。

Phase 1-D: 戦術/全委任の全面接続、人向けCPU新規提案は本件対象外。PS延期上限時の新決着規則も追加しない。#580の全年度・特殊日程受入は無根拠に全面再実行しない。

Phase 1-F: 1-E完了後、正式annualの年間通し・保存復元・性能/実機を既存ROADMAPの受入条件で確認する。一般公開は別途開発者承認までOFFを維持する。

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
