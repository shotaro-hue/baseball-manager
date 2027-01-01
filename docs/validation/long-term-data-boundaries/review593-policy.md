# PR #593後続 — 長期データ管理と性能改善の判断資料

調査基準はmain `5a90270c7d952dc18eab1172c68f1797ff23512f`、PR #593 `05e8a6e21860e37e9f860015f3eb4efda9dbcdd9`。今回は既存調査と現行ソースの照合だけを行い、製品src・保存形式を変更しない。5年・10年・20年の新規運営や、過去に不採用となった試作の再計測は行わない。一般annual公開OFF、schemaVersion1 / DB5、主予備世代・全履歴保全・既存テスト/CI/期限を維持する。

次工程への推奨は、**まず同一操作内の同一不変入力に対する履歴検査・投影の重複だけを、既存private snapshotの範囲で減らせるかを限定評価すること**。確定履歴の保存形式変更や、履歴全体の所有権分離はその後の別判断とする。通算成績は既に差分集計されており、新しい通算正本の新設を先行しない。

## 1. 証拠の継承と判断の限界

- [分類表](./classification.md)、[年度別保存・所有権調査](./README.md)、[Worker限定試作](./worker-only-trial.md)、[契約最終調査](../contract-history-final/README.md)、[実3年](../phase2d-three-year-played/README.md)、[#593再レビュー](../phase2e-five-year-played/review593/README.md)を再利用する。元資料の全表・rawは複製しない。
- 実3年の春の全球歴は4,450→5,170→5,825行、台帳2,099→2,481→3,387、取引2,705→4,286→6,942、退団履歴87→203→334。これらは過去の正式連続運営観測であり、このHEADでの再計測ではない。元実3年rawの未回収を新規運営や合成fixtureで埋めない。
- #593の[別copy限定計測](../phase2e-five-year-played/review593/timing/README.md)では2028/day2の通常1試合UI80.53秒、Worker producer29.62秒、commit40.88秒（内save19.07秒）。履歴inspectはWorker19.27秒/main14.84秒。r566更改clickは既存30秒で失敗し、区間内inspect20.91秒。各値はinclusiveで重なるため加算・改善率の推定をしない。1年目CI847 fixtureの計測を同じ入力とは扱わない。
- 正式r566・提示留保57件・必須7/15境界のSTOPを維持する。この環境で原profileを検査して保全済みと再認定したものではない。外部永続バックアップは未確立。既存の容量不足と再開条件は[#593保全記録](../phase2e-five-year-played/review593/README.md#a-保全と容量)が正本であり、チェックアウトの空き容量を元環境の再開許可に使わない。

## 2. 4分類と正本・更新・保存・参照経路

分類は排他的な保存先ではなく責務である。確定履歴でも整合性審査に必要な参照は残る。「閲覧頻度が低い」だけでは通常処理から外せない。

| 対象 | 現在/集計/確定履歴/整合性の責務 | 現行の正本と更新入口 | 保存・参照経路 / 今後の扱い |
|---|---|---|---|
| 現役能力・当年度成績・疲労・所属 | 現在。所属/契約は整合性にも使用 | `world.teams.players/farm`、当年`stats/playoffStats`。試合/成長/共通取引で更新。雇用条件は`contractEconomy.engine.spending.ledger` | rootの選手snapshot、Hook/Worker/通常試合/契約/成長へ。現在名簿を丸ごと履歴化しない |
| 通算成績 | 集計。表彰・新人資格・殿堂等にも使用 | playerの`careerLogSummary`が既確定年度の派生集計。`trimmedCareerLogSummary`は互換用の重複表現。同一年度別記録に従属し、独立の正本にしない | 選手root内。初期生成/旧形式の取り込み時に計算し、年度確定時に差分加算。現年度成績は別。詳細画面の通算は別途年度別を集計する（§3） |
| 年度別成績・球歴 | 確定履歴。recentは現在判断にも使用 | 現行世代では主root manifestが指す`careerLogs` chunkの`players`。`annualSpring`/引退/FA境界からcareer patch。初期取り込みは明示`initialCareerLogs`、旧セーブは`prepareCareerData` | `careerGenerations`→`saveGenerations`。全ログは世代に束縛、選手内`recentCareerLog`は直近3年度の重複tail。閲覧は`loadPlayerCareerLogById(id,saveId)`、現在は全chunk展開（§3） |
| 引退・退団選手 | 確定履歴＋整合性 | `teams.history`のsnapshot、元契約/退団・引退receipt。共通退団/引退/FA/海外移籍処理 | rootと取引履歴で保全。球団史/殿堂/個人年度別へ。引退finalizationは元選手・careerEntry・historyを取引にも保持し双方向照合するため、重複を無条件削除しない |
| 現年・過年度試合結果/詳細 | 現年は現在、過年度は確定履歴、日程/結果/AS proofは整合性 | `gameResultsMap`/`allTeamResultsMap`/box score/`scheduleArchive`。試合producer・`nextSeasonMatchHistory` | `matchHistory` chunkからloadで再展開。現行の過年度最大5年度/自球団box保持は既存仕様で、20年以上の全詳細保全要件を満たしたとは扱わない。今回短縮/削除はしない。全履歴保全への置換は別承認 |
| 打球 | 表示用集計/現在tail、全件は確定履歴、receiptは整合性 | 選手のprofile・events/points、別`battedBallArchive`/receipt/run/version | 表示tailは既にevents80/points40、全件は別archive。pin/lock/GC/receiptを再利用し全打球をliveへ戻さない。`legacy_unverified`は完全検証済みへ変更しない |
| 契約・取引・留保 | 有効/将来/未解決は現在、確定は履歴、ID/原条件/receiptは整合性 | ledger records、reservations/resolvedReservations、transactions、decisions。共通取引が唯一の成立入口 | economy root→`toAnnualState`→inspect/支出投影→候補/CAS/readback。確定と現在の責務は分けるが、終了後保証・未解決参照の閉包・replay/ID衝突拒否を残す（§5） |
| 財務・年度移行 | 現在予算/収支＋確定年度履歴＋整合性 | `clubFinance`、budget policies/authorizations、収入/費用、cycle transition receipts | root/`seasonHistory`/match historyへ。日程・元契約・旧plan/財務と照合。過年度費用/保証を現在所属だけで除かない |
| 球団史・タイトル・各種ランキング | 集計＋確定履歴、一部は次年度判断 | `seasonHistory.awards/championships/standingsHistory/records/hallOfFame`、二軍archive | `persistentDataStore`のselectorで閲覧、保存時`seasonHistory` chunk。`awards.updateRecords`はsummary＋現年度で通算HR/Wを更新。履歴から再構成できる投影と確定タイトルを区別する |

`persistentDataStore`はReact stateから大容量を外すメモリ上のstoreであり、IndexedDBの遅延ローダーではない。`getSeasonHistory/getScheduleArchive/getGameResultsMap`は全配列/オブジェクトを保持・返し、ページselectorもその上のslice/filter/sortである。名称から「必要時だけ永続I/O」「通常処理が履歴量に依存しない」とは解釈しない。既存の保存世代と別の永続正本も持たない。

## 3. 通算成績・球歴で既に解決したことと残ること

### 現行の正本と重複の意味

現行の確定年度別記録は、`saveId`と主/予備rootのmanifestに束縛されたcareer世代が正本である。最新固定keyや同じplayerIdだけの旧`career_logs` storeは現行世代の正本ではない。旧形式の読込/明示保存移行のためには残す。`readCareerGeneration`は該当世代のrowを取得し、key/saveId/generation/version/scope/checksumとpayload形を検査する。

`careerLogSummary`はこの年度別記録から得る軽量投影で、年度末ごとの加算は**既に実装済み**。`appendCareerEntryToPlayer`は当該entryのsummaryを既存summaryへ加え、`careerLog:[]`とrecent3年度を返す。`careerLogSummary`と`trimmedCareerLogSummary`は同内容をwriterで揃える互換fieldであり、別々の通算DBではない。全年度の再保存を避ける参照再利用と、8,192文字以上のcareer payloadのgzip-base64（非対応環境はlz-utf16）圧縮も実装済みである。

年度別記録と通算値は同じ数値を部分的に重複保持するが、目的は確定記録と派生集計で異なる。recent3年度も年度別記録の部分重複で、成長/査定を全年度I/Oから切り離すために使う。3年度保持は全記録の削除ではない。通算は当年度進行中statsとは分離しており、表示/記録更新時に現年度を一度だけ含める必要がある。

現行の完全性検査はchunkの世代・checksum・payload形を照合するが、各player rootの既存summaryと全年度別ログを再集計して意味的一致を検査する処理はない。loaderは既存summaryをnormalizeし、career patchは年度別ログをmergeする。したがって「年度別に従属」は管理上の位置づけであり、旧summaryの全面再構築・不一致検出・修復まで実装済みという意味ではない。これは未解決の検証/復旧要件として残し、実不整合を再現した不具合とは区別する。通算投影を拡張する際は下記の基準再計算と世代対応を必須にする。

### 表示・通常操作の実際

| 問い | 現行ソースから確認した結果 | 未解決・後続要件 |
|---|---|---|
| 通算を表示するたび全年度再集計か | 表彰/新人資格/殿堂はsummaryを読む。一方`CareerTable`は年度別を非同期取得し、`displayLog`から各count/OPS/ERA/WHIPをrender時に集計する | 「すべてsummary化済み」ではない。UIの変更で全件I/Oを減らせる可能性はあるが、年度一覧・グラフには詳細が必要。表示集計CPUが主要負荷という計測はない |
| 個人閲覧は個人分のI/Oか | `loadPlayerCareerLogById`はcommit済みsaveIdを確認して`readCareerGeneration`で全球歴payloadを展開し、`new Map(data.players).get(id)`する | 1人表示でも全球歴量に依存。世代manifestの正しさ・完全性を保った個人/年度索引は未実装。新形式と移行が必要なため先行しない |
| 通常試合/契約でも全年度を計算に渡すか | 年度別全ログはlive React/Worker worldへ戻さない。`prepareCareerData`は現行世代・patchなしなら`undefined`を返し参照を再利用する | ただし`loadGame`→`readGeneration`はcareerを含む全scopeのrowを検査・展開し、career本体は返却worldに載せない。`prepareGeneration`も無変更参照をfresh検査/展開する。保存readback/coldなどの境界で全量I/O/展開は残る。これを省略する許可ではない |
| 年末/引退で重複しないか | `annualSpring`はtransition receipt replay、`faArchivedYear`と年度/球団keyの既存entryで加算を防止。`prepareOffseasonFreeAgent`も既存key確認。引退finalizationは同年/球団entryが既存なら拒否し、receipt/唯一historyを照合。career mergeはkeyごと置換 | `appendCareerEntryToPlayer`単体は再加算可能で、単に呼出せば冪等とはならない。既存keyはyear/teamId/teamNameで、名称・未知所属の扱いを新方式で無断変更しない。全境界の問題が未解決と断定せず、再実行/失敗復旧テストを維持する |
| 過年度がAIに必要か | `salaryDemand`は当年＋過去2年を重み付け。`annualYearEndGrowth.inputsFor`も過去2年の必要statを収録。`postingMarketInputs`は当年＋過去2年。CPU編成/補強の主要入力は現在能力/年齢/役割/契約・需要で、これら共通査定を利用 | 数十年の全球歴を通常AIへ渡す必要は現行入口から確認できない。ただし旧セーブのFA/外国人資格初期化は全保存球歴を使う。すでに保存された`eligibility`と根拠を捨てない |

### 次の通算設計の比較（未承認）

| 案 | 効果・コスト | 整合性と判断 |
|---|---|---|
| 現行summary＋recent3年度＋全career世代を維持 | 保存互換と既存差分更新を流用。初期コスト最小。全careerの展開負荷は残る | **当面の基準案**。主要な契約負荷に先行して新通算DBを作らない |
| 確定年度別を唯一の基礎記録とし、必要な通算投影を同候補で差分更新 | 通算だけの画面/ランキングを軽くできる可能性。詳細・圧縮・索引/移行/欠測とPS別集計の設計コスト中〜高 | 現行方式の限定拡張候補。別の独立正本を設けない。集計を除去しても確定年度別から再構築可能にし、source世代/集計version/適用済entry識別を対応付ける |
| 年度別を毎回全件集計して永続summaryを持たない | 集計の二重更新を避けるが、全件展開・表示/表彰負荷が増える | 通常処理改善として不採用。修復/監査の基準計算としては必要 |
| 個人/年度ごとの確定payload参照・遅延閲覧 | 個人表示I/Oと年末全量書込を減らせる可能性 | 形式変更・世代fence・backup/rollback/GC/移行まで必要。§5の操作内再利用と別工程。過去の年度別matchHistory試作をそのまま転用しない |

差分集計を拡張する場合の必須条件は次のとおり。

1. 年度確定の同一候補に年度別entry、recent、summary、引退/history、receiptを束ね、既存CAS→主root公開→fresh readback→採用/復旧に従う。年度別だけ/summaryだけの途中公開を許さない。
2. entry識別を明示し、同じ年度確定の再実行はno-op、訂正は旧寄与の置換または当該選手の確定記録から再集計する。無条件加算しない。移籍複数球団・名称変化・同名/数値0 ID・不明球団を区別し、現行keyからの移行を仕様化する。
3. 集計の存在だけを正しさの証拠にしない。再計算基準と差分結果、旧セーブ移行結果を照合する。`null`の未記録と実測0、regular/PS、率の分母・投球回の精度、現年度との重複を維持する。現行summaryにはOPSの全分母やPS別集計が揃っていないので、そのまま`CareerTable`全通算を置換しない。
4. 保存前失敗・root公開後ack失敗・復旧・quota・旧世代fallback・削除/別save・複数tab競合でも年度別と集計の世代を一致させる。出所がないsummaryから失われた年度記録を捏造しない。原セーブを保全した別copyで不一致を診断する。

既存回帰の根拠は`annualSpring.careers.test.js`（既存当年/FA/再実行）、`annualRetirements.test.js`、`useGameState.yearEndRetirements.test.js`、`useOffseason.annualSpring.test.js`、`careerPersistence.integration.test.js`（quota/失敗/再開）、`careerGenerationRead.test.js`（別save同ID）、`careerOps.test.js`（未記録/0/投球回/OPS）。今回これらを再実行して新しい合格実績とはしていない。

## 4. 10年・20年以上で増えるものと優先度

| 重要度 | 問題 | 長期時の増加と判断 |
|---|---|---|
| 最優先 | r566原本/全証跡の永続退避と容量成立 | 複数閉profile・checkpoint・失敗/計測raw・archive・展開一時領域も増える。元環境の必要量/安全余裕と有限区間予算を再採取するまで正式5年を再開しない。Cloud内の別directoryは永続バックアップではない |
| 高 | 確定契約・取引・解決履歴・退団/年度receiptの反復走査 | 年度ごとの新契約と取引が増え、全件検査/投影が通常試合・契約・保存で繰り返される。過去2〜3年の行増を10/20年の秒数へ直線外挿しない。処理の回数×対象量が問題 |
| 高 | 全打球と主予備保存世代・全career/年度履歴の容量 | 実3年末の打球batches値JSONは約19.9→39.8→59.7MB、全5store約67.9→116.6→168.3MB。圧縮/参照再利用で重複は減るが履歴自体は増える。物理容量/20年予測ではない |
| 高 | 完全バックアップ/復元・旧世代・欠落検知 | rootだけで復元不可。5store/LS/manifest/全必要chunk/receiptを世代整合で取得・展開・照合できる必要。参照化だけ先に進めると欠落/GC事故範囲が拡がる |
| 中〜高 | 全球歴1chunkの読込/検査・年度確定書込 | 4,450→5,170→5,825行。個人閲覧や無変更保存も全payload検査が残り、10/20年で総選手年数に依存。現行が3年を超える履歴を消す問題ではない |
| 中 | `teams.history`/球団史/タイトル・ランキング | 引退・移籍累計と年度archiveが増え、メモリ上の全配列やselector走査も増える。receipt参照を閉じないまま閲覧専用へ移せない。現時点で主要秒数の帰属は未計測 |
| 中 | 過年度試合詳細の全履歴保全要件 | 現行最大5年度保持と「20年以上の全記録保全」の差を承認前に解決する必要。既存上限を短縮する案は採らず、今回すでに全詳細が保全されるとも言わない |
| 相対的に低い増加 | 当年度stats・表示tail・recent3年度 | 既存の当年reset/上限がある。人数・退団snapshotは増え得るため一定容量保証ではない。ここを無制限履歴の主因と扱わない |

5年・10年・複数seed・iPhone実機・20年設計の受入はそれぞれ別である。年数による上限を新設せず、次工程の限定改善で長期受入済みとしない。

## 5. 契約・取引性能の候補比較と限定実装要件

`contractLedger.snapshotContractLedger`のprivate WeakMap投影、`annualSpending.snapshotAnnualSpendingProposals`の不変proposal/解決履歴証明、CPU/回答/春joinのbatch、`economyPersistence.validateEconomySave`内の隔離ledger共有は既に実装済み。これは「cacheが未接続」という問題の再実装ではない。公開mutable/cold/Worker返却入力では再検証が必要で、保存前・candidate・公開後readbackは同じ検証対象ではない。

| 候補 | 期待効果 | 実装コスト / データ破損リスク | 撤退条件・採否 |
|---|---|---|---|
| **同一操作内・同一private不変入力の検査/投影結果再利用** | 変更されていない契約claims・同じ日付の雇用/予算投影などの重複全件走査を減らし得る。通常試合/更改の既存inspect負荷を対象とする。短縮率未評価 | 中。既存snapshotに限定すれば新永続stateなし。依存field不足、可変入力混入、別candidate/別境界への誤共有が主リスク | **最有力の次工程候補**。実際に残る重複callsiteと入力同一性を確認し、既存hitを追加削減と数えない。共有のためにworld全体ownerやfreezeを導入する必要が出たら撤退 |
| 操作内の重複projection/正規化の局所削減 | 対象箇所のCPU/割当を減らし、正本/保存形式は維持 | 低〜中。原文/未知fieldを正規化結果で置換する危険 | #592の受諾履歴再正規化試作は中央値14.4%減でも範囲重複、安定全体効果なしで不採用。`rejected.patch`を再適用しない。新たな主要callsiteの根拠がなければ追加しない |
| 確定履歴と有効・将来・未解決の参照閉包の分離 | 長期の全件走査量を抑え得る。年数依存へのより根本的な案 | 高。終了後保証、旧契約ID、取消/解決、補償、退団/春/財務receiptの双方向参照、旧セーブ・GC・復旧まで必要 | 第二段階の設計候補。`endSeason`/所属による単純分割や全検証省略が必要なら拒否。閉包と再構築の仕様・実データ受入・独立レビュー前に実装しない |
| 年度別保存/Worker転送削減/長寿命owner | 保存の重複や転送byte削減の可能性 | 高。所有権/失効/全内容照合/保存展開は残る | 既往Worker合成5年は転送約36%減でも1試合正式保存中央値22.54→22.54秒。年度別参照だけでは通常処理量が残る。不採用案を再実装しない |
| revision/dirty/idだけの汎用cache・永続検証済フラグ | hit時の走査を減らせるように見える | 高。公開可変world、cold破損、ABA、別save、未知fieldを見落とす | 採らない。新しい正本/署名flagで検証を省略しない。全件検証を履歴削除/年数短縮で減らす案も対象外 |

### 承認後の最小範囲

1. 最初の対象は通常annual1試合候補内、または更改1件producer内の**一つの同期検査区間**とする。各cold入力の入口検査、候補変更の審査、保存/CAS/readback/復旧の検証をそのまま通す。Hook/Worker間へ検証tokenを運ばず、保存形式・DB・公開返却APIを変えない。
2. 既存の計装名・入力/結果hash・独立process手法を再利用し、同じ不変snapshotに対する実検査miss、record訪問、claims正規化、日付別投影の重複callsiteを一つ特定する。新たな計測をする場合は承認済み有限区間/容量予算下の別copyで行い、正式r566を進行させない。元rawが取得不能なら未検証とし、合成を実r566と呼ばない。
3. 結果の再利用は、必要な全依存が既存の私有deep-frozen snapshotに含まれる場合のみ。操作終了で破棄し、入力/command/日付/予算条件が変わったら通常経路で再検査。未確認fieldの除外やID/revisionだけのキー、公開結果のfreeze化をしない。

### 受入条件

- 変更前後で同一実入力・同一GM操作の全world fingerprint、ledger/取引/留保/未知field、拒否結果と理由が一致する。正常1試合/提示と、ID再利用/原条件改変/保証残債/未解決留保/過去receipt改変/古いrevision/別save/公開入力後変更の拒否を対で検証する。
- 正式保存→完全終了→cold復元で全5store/LSと主予備世代・全球歴・打球receiptが整合する。quota、保存前失敗、公開後ack失敗/復旧、競合、削除、旧セーブを維持。いずれか欠測ならその受入は未達とする。
- 回数/訪問の確実な削減と、未計装の正式操作全体（producer＋commit/save/readback/adopt）の改善を分ける。既存の同一入力ペア3組・順序反転で全体中央値15%以上改善し、分布が重なるだけの結果を安定改善としない。peak/保持heapと容量の悪化も確認する。15%は次工程の採用判断用提案で、既存CI期限を変更する数値ではない。
- 最新HEADの必須CI全成功、対象差分への独立レビュー、既存assert/timeout/retryを維持。Node合成値をUI/実iPhone・10年/20年受入へ外挿しない。

### 撤退条件と開発者が判断する事項

同じ全体改善が安定しない、clone/凍結/保持heapが相殺する、既存snapshot hitの重複計測だった、共有の依存閉包を安全に閉じられない、保存境界の検証省略や新しい所有権/保存形式変更が必要、結果/拒否/復旧が一つでも不一致、既存期限に収まらない場合は製品採用を撤回する。測定条件の説明なしの再実行や、次候補の連続試作で工程を延長しない。

開発者への次の選択肢は、上記の操作内再利用を**一入口だけ限定実装・比較**するか、現状維持で先に永続退避/容量条件を成立させるかである。通算投影拡張・career索引・確定契約の閉包分離・全試合詳細の長期保全は別の承認項目として残す。本資料はその実装許可や正式5年再開許可ではない。

## ソース照合先

- 球歴/集計: [careerStats](../../../src/engine/careerStats.js)、[careerGenerations](../../../src/engine/careerGenerations.js)、[saveGenerations](../../../src/engine/saveGenerations.js)、[saveload](../../../src/engine/saveload.js)、[CareerTable](../../../src/components/tabs/CareerTable.jsx)、[OPS集計](../../../src/components/careerOpsMetrics.js)。
- 更新/利用: [annualSpring](../../../src/engine/annualSpring.js)、[annualRetirements](../../../src/engine/annualRetirements.js)、[offseasonMarket](../../../src/engine/offseasonMarket.js)、[annualYearEndGrowth](../../../src/engine/annualYearEndGrowth.js)、[salaryDemand](../../../src/engine/salaryDemand.js)、[postingMarketInputs](../../../src/engine/postingMarketInputs.js)、[playerEligibility](../../../src/engine/playerEligibility.js)、[awards](../../../src/engine/awards.js)。
- 履歴メモリ/契約境界: [persistentDataStore](../../../src/state/persistentDataStore.js)、[contractLedger](../../../src/engine/contractLedger.js)、[annualSpending](../../../src/engine/annualSpending.js)、[annualTransactions](../../../src/engine/annualTransactions.js)、[contractEconomy](../../../src/engine/contractEconomy.js)、[economyPersistence](../../../src/engine/economyPersistence.js)。
