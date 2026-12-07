# Phase 1-C 検証結果

以下は初回検証。PR #575の追加レビュー修正後の結果・同条件比較は [career-review-fix.md](career-review-fix.md) を参照。

2026-12-07。基準main `93deac69edc35c553863d3c930f56d56b6ab05dd`（#574）。最終HEAD・必須14件のCI結果は[PR #575](https://github.com/shotaro-hue/baseball-manager/pull/575)のChecksとPR本文を参照。一般annual公開OFF、schemaVersion 1 / DB5、legacy経路を維持。CI設定・timeout・retryの変更、既存テストの削除・緩和・skip追加なし。

## 実データの入口と結果

既存`validate-annual-played`によるseed **20261129**、一軍858試合、日付付きポストシーズン、二軍143round完了、第37市場ターンから、正式APIだけでready-for-springを生成した。そのcheckpointを本番モード・既存保存barrierへ投入し、2026→2027の加入・年次記録・日程・正式開始を保存した。[計測JSON](real-report.json) / [年度比較](comparison.json) / [別プロセス再開](resume.json)。

CLI限定の明示的GM方針は、pending postingを正式拒否、未更改満了73人を正式expiryで市場へ、ドラフト全委任、新人は正式審査可能なら留保・不可なら辞退。生の選手・年俸・予算・能力・登録枠は書き換えていない。製品が人間判断を自動代行するものではない。この方針により自球団は既存4人+新人10人の14人となり、編成不足理由を確認した。健全な人間編成で翌年度初戦まで完走した証拠とはしない。CPU11球団の初期編成は既存validatorを通過。

| 照合対象 | 移行前 → 移行後 / 結果 |
|---|---|
| 年度 / gameDay | 2026 → 2027 / 1 |
| 全所属人数 | 894 → 998（育成を含む） |
| 正式加入 | 新人100 / FA4 / 人的補償0、重複なし |
| 新人留保 | 100 → 0。100人の年齢・区分・給与・期間・効力日を保全 |
| 台帳記録 | 1,918 → 2,018。旧1,918件の全文一致、新人100契約のみ追加 |
| 予算 | 承認済みpolicy・全12球団の追加余力が前後一致（詳細JSON）。二重給与/二重費用なし |
| 旧収支 | 12球団をannualOffseasonsへ全文保存。元state照合と必須proofで改変/削除を拒否 |
| 旧cohort | 候補・抽選・指名・留保を含む旧plan全文一致。signedSeasonを保持 |
| 年次処理 | 継続選手は一度加齢、新人は加齢しない。新年度成績reset、旧所属の球歴patch739件 |
| 一軍 / 二軍 | 日程配列146要素（先頭null＋公式143round＋All-Star2枠）、二軍2027年・nextRound1 |
| 過去記録 | 2026順位、試合archive1、二軍archive1、旧オフ計画・収支を保存 |
| cold再開 | exact root + 全IDB行を別Nodeプロセス/別IDBFactoryへ再投入。world全文・全球歴一致 |
| replay | 古い春requestをcold後に再投入して同一world参照、年度/加入/球歴に変化なし |

PR #574の新人96/FA4は比較資料であり固定期待値ではない。今回は上記の人間判断方針で新人100/FA4となった。実seedで自然発生しなかった育成新人・人的補償は合成回帰で検証した。

## 合成・ブラウザ・CI

- 新規engine9件、batch7件、Hook2件に、既存の正式取引・保存採用/復旧・legacy多年度回帰を接続。guard関連4ファイル44件に加え、保存互換の修正後は既存migration151件/inseason-release5件を含む4ファイル172件成功。描画用fixtureを既存makePlayer+seeded contextで作る変更後は春3ファイル17件を再確認。重複する検証件数は合算しない。
- batchと単件正式取引の結果一致（69→70支配下・育成・FA・人的移管）、呼出元隔離、各子取引の引退予約guard、財務保全とsource binding、cold archive破損/必須proof削除、sync/async完全一致を確認。
- 不成立/未判断/未精算、辞退/拒否、将来効力日・既加入・過年度取引、複数年契約、stale/session、保存失敗/再試行、採用失敗/復旧、旧セーブ互換の拒否例を含む。
- Chromium/mobile WebKitで新春シナリオ、未判断拒否、既存posting工程拒否、既存inline/large保存採用の計10件成功。春シナリオは360/390/1440px、保存失敗で旧2026年を維持→再試行→2027年・所属/契約/日程→再読込→目標/開始保存を確認。最終の春6件（両browserで移行/拒否/新年度の実Hub契約・編成・日程）も成功。契約600万円・新年度2027表示と3幅の収まりを確認。代表画像は[browser/](browser/)へ保存。
- 全annualローカル実行は、2CPUで複数実データ処理と競合したタイムアウトや、検証中のVite HMRによる保存module二重queueを記録した。成功扱いしない。サーバーを完全終了し、ソースを固定した対象再実行で確認した。追加Hub検証の初回は最小fixtureのbatting欠落を検出し、製品と同じ生成元でfixtureを作るようにした。Hubの遅延読込と独立したcold画面シナリオで各操作を確認し、timeout/retryは維持。最終の全必須セットはGitHub CIで判定する。
- 先行HEADのCIで見つかった既存保存採用の欠落とhandleNextYearのbool戻り値互換を修正。全match historyを正規化して比較・reducer採用し、詳細結果は別handleSpringTransitionへ公開した。既存assertionは維持。新E2EのGoogle Fontsは既存テスト同様に応答を固定し、外部font swap中のクリック位置変化を除いた。
- 先行CIが検出した導入前domain保存の年度跨ぎ回帰3件も修正。初期factory型・計画/receiptなしの両側証跡を確認する汎用save互換に限定し、正式CASは常にstrict。年代判定や不足receiptの生成はしない。既存テストは無変更で172件成功。
- 本番build成功。最終HEADのbuild・全unit/physics/stress・必須E2E14件はPR Checksの同一SHAで確認する。

## 性能・論理保存量

Node v24.22.3、Cloud 2CPU/8GB、NODE_ENV=production、fake-indexeddb、同じ正式ready checkpoint、非圧縮JSON。保存互換修正後の最終コードを単独実行した計測値。JSONのproductionSourceHashは非テストsrcを対象とし、記録時と提出コードは一致する。物理iPhoneの速度・使用容量ではない。

| 処理 | 実測 |
|---|---:|
| 春builder | 21.853秒 |
| 内・正式加入104人 | 15.688秒 |
| 内・選手年次更新 | 0.119秒 |
| 内・日程/二軍/最終検証等の合計 | 2.879秒 |
| gateを含むreduce全体 | 26.471秒 |
| 正式commit（CAS・旧world読込・検証・保存等） | 24.176秒 |
| 春単独save / 同process load | 3.885秒 / 2.137秒 |
| 別process exact cold load | 1.961秒 |
| 最大RSS / cold別process最大RSS | 2,104,422,400 B / 1,359,003,648 B |

builder内の残り時間はraw state構築・境界審査・旧記録整理等。scheduleFarmAndFinalValidationMsを純粋な日程生成時間と解釈しない。Hookはjoin間でevent loopへyieldし、保存中表示/別セーブsession検査を維持する。

| 保存対象（UTF-8論理JSON） | 移行前 | 翌春 | 正式開始後 |
|---|---:|---:|---:|
| root本文（root-body参照解決後・世代chunk未展開） | 39,050,850 B | 27,606,611 B | 27,591,524 B |
| localStorage root manifest | 110 B | 110 B | 110 B |

最終IDB論理JSON **92,015,926 B**（save_chunks12行、世代保持を含む）。球歴JSONは3,311,048→3,800,599 B（+489,551 B）、seasonHistoryは243→1,985,193 B、試合archiveは2→3,519,161 B、現二軍データは1,025,813→1,105 B（過年度分をarchiveへ）。項目別の追加量は[comparison.json](comparison.json)のhistoryBytes参照。世代内への重複や古いrootの保持があるため各項目を単純加算してIDB総量と比較しない。

PR #574のroot約34.1MB/IDB約96MB/RSS約2.44GBとは、正式退団・履歴・保持世代・処理内容が異なる。今回のroot縮小だけで性能改善を判定しない。生ファイルのサイズ/ハッシュは[artifacts.json](artifacts.json)。

初期実装の104回の単件正式取引は約31分を要した。CPU profileで毎回の契約date/ledger正規化と旧履歴比較が支配的だった。隔離clone一回、既存のimmutable spending snapshot、前後の完全審査、各子取引の同じjoin・引退guard・枠・最低維持費・全年度支出審査を使うbatchへ変更。中間stateを返さず、最終候補だけを保存する。単件とbatchの同条件oracle回帰を追加。初期計測には競合負荷もあったため、31分対22秒を厳密な高速化率としない。

## 独立レビュー・未検証・引継ぎ

別コンテキストのread-onlyレビューで工程迂回・旧cohort・重複加入/年次更新・旧球団球歴・予算・保存部分更新・互換・編成・性能を確認。具体的な経路で検証した指摘を修正し、最終再確認で未解消の確定P0〜P2なし。[修正一覧](review.md)。

実iPhone Safari、実端末強制終了/物理容量、複数seed/3・5・10年、通常annual Worker・翌年度初戦は未検証/今回対象外。自動WebKitを実機Safari検証としない。全セーブ復旧経路の実端末網羅は後続受入へ残す。

Phase 1-Dは2027 preseason + annual-season-start receiptから通常試合/まとめ/Workerを正式保存へ接続する。正式台帳と承認予算・旧cohort/収支archive・試合/球歴世代を維持し、編成不足を捏造選手で埋めない。旧収支を保存したが、年度予算の平準化policyへの新しい自動適用は追加していない。初戦受入・年間完走は1-F、annual公開は引き続きOFF。マージ判断は開発者が行う。
