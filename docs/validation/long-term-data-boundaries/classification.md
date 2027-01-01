# データ分類・依存関係

後続の4分類・通算/球歴正本・更新/保存/参照経路は [#593横断整理](./review593-policy.md) を参照。以下の過去測定値は再計測せず維持する。

起点: main `85994b1d25e637b7b14a6a95adbbe8641d26eebb`。P=現在の進行、V=保存/整合性、H=履歴閲覧。排他的な分類ではない。読書頻度はコード上の呼出条件であり実測回数/秒ではない。

容量は特記なき限り回収済みCI847最終戦直前入力の**非圧縮UTF-8 JSON byte**。保存後の容量、主予備世代の合計、物理ディスクとは別。既知の上位容量は#587を流用し、今回の追加分解は[補助集計](./inventory.json)。部分集計は重なりを含み加算不可。実3年のfield別rawは未回収なので、年度差の未計測を0としない。

| データ / 区分 | 容量・増加の根拠 | 更新 / 読込条件 | 正本・依存・分離の制約 |
|---|---|---|---|
| 現在の名簿、能力、当年成績、疲労、所属 / P,V,H | teams全体21,003,326（保存後17,744,004は#587）。1059選手。実3年の名簿別byte増分は未計測 | 試合、編成、契約、成長で更新。通常操作・投影・保存/CASごと読込 | teamsの所属とcontractEconomyの契約を整合。teams全部を履歴扱い不可。選手数も一定とは限らない |
| 選手の打球表示データ / P,V,H | raw stats配列11,667,636。battedBallEvents列9,258,630、sprayPoints列1,417,473（null/配列枠含む）。年度増分未計測 | 試合ごと更新、表示・保存・試合proofで読込 | 保存は既にevents80/points40に制限、profile集計を維持。全打球は別archive。上記量を未対策の無限蓄積と断定しない（constants、sanitizePlayer） |
| 全球歴 / V,H、recent/summaryはPにも使用 | raw careerLog列3,262,506、recent列1,545,945。実3年の春の全球歴4450→5170→5825行（+720/+655） | 年度末・引退で追記、閲覧時loadPlayerCareerLogById。保存時世代検査 | careerGenerations / saveGenerations。無変更参照再利用、圧縮、recent3年は既存実装。readGenerationでも完全性検査/展開を実施。個人閲覧が常に1行I/Oとは限らない |
| 退団・引退選手のteams.history / V,H | 実3年の春87→203→334行（+116/+131）。初年fixtureは6行。実3年のbyte未回収 | 移籍/退団/引退時追記。engine全面審査、球団史、保存で読込 | annualDepartures、annualRetirements、annualFaDeclarations、annualPostingDeparturesがreceipt/元契約/市場と双方向照合。player snapshotを丸ごと閲覧専用にはできない |
| 現年度の試合要約・結果 / P,V,H | allTeamResultsMap 225,102、gameResultsMap 3,448,511（詳細を含む）。年度増分未計測 | 試合ごと追記。次戦重複拒否、順位、PS、正式試合検証、日程画面 | annualGameEvidenceは得点/勝敗/outcomeを検査。no-contestの空log等も検査。annualGameProgressは既済結果全内容の不変性も検査するため詳細除外に承認が必要 |
| 現年度の詳細log/box score、AS / V,H（一部P） | allTeamBoxScoresMap 5,091,711、AS 1,743,039。matchHistoryForSave全体10,471,108。年度内増加、春に入替 | 試合/AS時更新。結果画面・チーム日程・保存/CAS/PS候補比較で読込 | 相手名簿縮約済み。AS rosters/結果はannualSpecialScheduleEvidenceの全内容proofと選出検査に必要。単純に省略しない |
| 過年度scheduleArchive / V,H | 実fixtureは空。試作の1block容量はresults.json。実3年の年度別byte未回収 | 春にnextSeasonMatchHistoryで追加。過去閲覧、退団/引退/収入日付検証、全内容CASで読込 | 現行helperは最大5年度・自球団boxのみを残す既存仕様。今回その切捨てを実行/追加せず。日程そのものも保存・検証対象（annualDepartures / annualRetirements / annualIncome）。長期全履歴保全への変更は別の承認対象 |
| 順位/表彰/PS/オフ/二軍の年度archive / P,V,H | 初年seasonHistory 1501、farmCompetition 1,025,856。実3年archive監査274→579→908行は複数種の合計でfield別byteに分配不可 | PS/春/二軍進行で更新。順位同率判定、成長、春receipt、二軍署名/統計検証、閲覧 | annualSpringEvidenceは旧plan/draft/clubFinancesを照合。farmMigrationは全archive署名/年度/統計を検査。小さな初年seasonHistoryを主要因とはしない |
| 契約ledger：有効/将来債務 / P,V,H | 初年ledger 468,579。春の台帳2099→2481→3387行（+382/+906）、実3年byteは未回収 | 契約/移籍/変更/満了時更新。所属・給与・保証・全年度予算審査ごと読込 | contractLedgerが正本。雇用終了後も保証債務が残る。endSeasonだけ/現在所属だけで過去へ移せない |
| 確定契約/解決留保/取引/移行receipt / V,H、現在の審査Pにも影響 | 春の解決留保1042→1531→2508、取引2705→4286→6942。初年contractEconomy全体687,413（保存後687,754は#587） | 決裁時追記、全面審査・replay・重複ID/条件衝突拒否で読込 | inspectContractClaims、ledgerの雇用期間重複、退団/引退/加入/春の証拠を保持。#585/#586のprivate snapshot/batch再利用は実装済み。単なる過年度フィルタは不可 |
| 予算policy/承認・費用・staff・金融/収入 / P,V,H | 初年budgetPolicies 37,361。実3年金融監査7050→10281→16052行は複合指標。個別byte増分未回収 | 予算/支出/試合/春で更新。全年度審査・春/収入検証で読込 | 資金正本とreceiptを同一候補で保存。旧確定費・将来保証・原契約・日程への参照を残す |
| news/mailbox、recent結果、会見状態 / P,V,H | 初年news20,202/mailbox2/recent494/press4。年度増分未計測（通知には既存上限制御） | 通知/回答/試合で更新、表示・未読・保存で読込 | annual保存はnews/mailbox/seasonHistoryを強制dirtyへ含め混合revisionを防ぐ。dirty指定だけで過去の安全性を証明できない |
| 全打球archive、receipt、run/version / V,H、保存確定時P | 実年末batches 19,931,396→39,766,176→59,657,475（+19,834,780/+19,891,299 byte）。aggregates 1,090,753→2,160,461→3,125,040 | Workerがchunkを生成。閲覧/保存参照検証。別collectorはpin/lock/5分cadence | battedBallArchive/Receipts/Retention/GCを再利用。#587は通常世代cleanupの無関係キー訪問を削減済み。全打球を再びliveに持たせない |
| root body、保存世代/主予備manifest / V | 実年末save_chunks値JSON46,914,795→74,695,224→105,531,425（+27,780,429/+30,836,201）。全5store67,937,177→116,622,094→168,314,174 | 保存ごと世代生成、読込/readback/rollbackで使用 | save_chunksにはroot/chunk/打球version等が混在。増分をmatchHistory単独へ帰属不可。物理容量ではない。主予備root・未公開live pin・未知key保全が必要 |

## 流用した観測の意味

- 実年末save追加測定3.15→8.90→16.61秒、初回load0.54→1.74→3.26秒。翌春save6.74→13.17→22.48秒、初回load1.27→2.87→4.54秒。元操作時間/新mainでの再測定/因果別内訳ではない。
- Chromium群の観測RSS最大3.44→3.56→4.59GiB、Node累積maxRSS1613712→1881928→2226120KiB。process再開・異なる入力/修正時期があり、年比例係数や端末上限を推定しない。
- 実3年の容量/行数は[既存summary](../phase2d-three-year-played/summary.json)のyear-end boundary/各spring auditから引用。時間/欠測/RSSの定義は[既存README](../phase2d-three-year-played/README.md)。5/10/20年への数値外挿は行わない。
- 上記から、全打球・年度履歴・確定契約/取引/退団証拠は増え続ける一方、現在の試合詳細/表示用recentには既存の上限/年度切替がある。容量増大と、通常操作で再び読む・複製する範囲を区別して扱う。
