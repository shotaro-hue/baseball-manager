# PR #571 レビュー修正（2026-12-05）

対象はレビューHEAD `6439b43671eeef6a66be4eda7527b447b157c9d6`。既存PRへ追加し、正式審査・保存互換性と回答保留の理解を改善する。schemaVersion 1 / DB5 / 公開OFF / legacyを維持する。最終HEADと必須CIの結果は[PR #571](https://github.com/shotaro-hue/baseball-manager/pull/571)本文を正本とする。

## P2の実行による再現と修正

`annualCpuMarket.eligibility.test.js`で、通常のCPU契約整理後、保存検証を通る補償根拠未記録の旧A/Bランク国内FAを元所属CPU球団へ評価させた。`faCashCompensationManYen`は再獲得の補償額を0とするため、read-only計画に含まれた。一方、回答付き正式提示は元球団を含め根拠を必要とする。`advanceOffseasonTurn`は提示拒否を受けて元world・ターン0へ戻り、再試行でも進行できなかった。修正前はA/B各1件と正常候補混在1件の計3件が、この拒否でREDとなった。

新規の回答付き提示に必要な給与・補償根拠の確認を`acquisitionDecisionPlayerIssue`へ集約し、CPU評価と人間/CPU正式提示で共有する。旧A/B市場自体は読み込めるまま、`compensation-basis-missing`で見送る。旧年俸・初回/反復の値を推測しない。nativeの歴史的な契約/補償経路、保存validator、人間の既存拒否条件は緩和しない。CPU producer全体の例外を握り潰す変更はしていない。

正常な捕手、旧AランクFA、年俸0選手を混在させ、第30ターンの正常提示→第31ターン以降新規なし→第37ターンの留保0を確認。直接進行とcold JSON復元後の全worldが一致し、保存済み評価/期日・人間の球団・根拠未記録の市場情報を維持した。不正な補償根拠や所属重複は保存検証/ターン操作で引き続き拒否する。

## 横断調査

|比較対象|現行の防止処理・確認|
|---|---|
|元年俸・提示年俸・年数|新規提示共通check、整数契約生成、最低年俸、育成単年、既存2年→単年fallback。年俸0回帰を維持。|
|支配下/育成、外国人、FA資格/市場区分|`validateMarketPlayer`と共通previewの`explicitAcquisitionCandidate`を再利用。資格・登録区分の不一致は候補見送り。|
|補償根拠・元所属球団|新規提示の共通checkが自己/他球団双方を検査。補償額/補償先球団/債務は既存正式quote。正常A/B/C・育成・外国人の回帰を維持。|
|登録日・提示日・効力日|previewと正式提出が同じ`acquisitionOfferMetadata`、カレンダー、翌年2月1日効力を検査。未来の市場登録日は候補段階で拒否。|
|予算・枠・留保・加入待ち・確定新人|共通previewが同じ`faCandidate`・留保・編成維持費・支出審査を使う。累積案/全年度/新人・加入待ちの既存回帰を実行。実提示・受諾は最新candidateで再審査。|
|旧保存の欠落情報|市場区分未記録は提示不可。候補自身の年齢/trust/personality/成績欠落は既存の要求額/評価規則で処理。現所属CPU選手の年齢欠落には下記追加P2を確認。|

独立レビュアーが20ケースの比較probeを実行。追加P2として、現在のCPU一軍選手の年齢が未記録だと、選好評価の平均年齢がNaNになり、正式提示のscore検査で同様にターンが停止することを再現した。保存validatorはこの欠落を許容する。実装側でも回帰を追加しREDを確認した。

既存の純粋な要求額・受諾/score評価を`evaluateAcquisitionOffer`へ移し、補強価値がある候補にだけ、記録可能な評価を作れるか事前確認する。現在の正式名簿を使用し、将来の仮想名簿や推定年齢を使わない。評価不能は`offer-evaluation-unavailable`で見送り、事前評価の受諾可否/点数は保存・採用しない。正式提示時の最新world評価と、保存済み回答の固定値は従来どおり。別の正常CPUは提示を継続できることも独立3球団probeで確認した。他の確定P0〜P2は見つからなかった。

## P3：回答保留の表示

回答処理と同じ順位関数から`ready`と`held`を導出する。永続化項目・新しい時計は追加しない。市場一覧/詳細には「他球団の提示を含めて検討中」「当初の回答予定」と、ターンを進める案内を表示する。内部点数・競合条件は表示しない。保留だけなら回答確認ボタンを出さず、辞退/期限切れ/他案件の確定可能回答は引き続き処理できる。replay時は現在確定できる回答がない旨を伝える。

同じ回答確認への入口が契約画面にもあるため、同じ派生判定と保留案内を適用した。ターン進行の保存成功文も、回答確定を断定しない文に変更した。取消・差替の期日ロック、保存済み受諾可否/score/期日、競争順序/結果は変更しない。

## 検証と実測への影響

- 関連19ファイル539件成功。CPU11球団、人間との競争、補償/新人/予算/枠、旧annual/legacy移行、単一revision、実hookの保存失敗→再試行→cold復元を含む。既存テストの削除・緩和・skip追加、CI/timeout/retry/並列数変更なし。
- Chromium/WebKitの追加保留シナリオと既存競争敗北シナリオ、計4件成功。実reducer→保存→実hook/画面→cold再開→次ターンのlost/acceptedを確認。下表は同一fixtureの修正前後。
- ローカル初回は既定パスにブラウザなし、次にシステムldconfigにユーザー領域のlibGLESが載らないことで起動前に停止した。既存のブラウザ内ライブラリを確認し、ローカル実行だけPlaywrightのホスト事前検出を外して全テストを実行した。テスト/assertは省略しない。CIは既存の通常ブラウザ導入と検出を維持する。
- 既存780契約fixtureで11提示→成立1/敗北10→留保0、単一revision/GS採用、人間非代行、書込失敗と明示再試行を再検証。別Nodeプロセスでpending checkpointから再開した7種類の最終hashは相互一致し、元PRの7hashとも全一致。[証跡](review-fixes-evidence.json)。
- 実5seedの既存第37ターンcheckpointを修正前HEAD/修正後の別プロセスで再評価し、55CPU球団年の全評価レポートhashが5seedすべて一致。供給27/26/0/0/0、plan0も同じ。欠落A/B根拠・CPU一軍年齢欠落はいずれも0件だった。全シーズンの高コスト再実行は行わず、元の実測を維持する。実データの非空競争は依然未観測。

|幅|修正前|修正後|
|---|---|---|
|360px|[before](browser/mobile-webkit-held-before-360.png)|[after](browser/mobile-webkit-held-after-360.png)|
|390px|[before](browser/mobile-webkit-held-before-390.png)|[after](browser/mobile-webkit-held-after-390.png)|
|1440px|[before](browser/mobile-webkit-held-before-1440.png)|[after](browser/mobile-webkit-held-after-1440.png)|

## 独立レビュー・限界

別コンテキストへ起点SHA/差分・要件・AGENTS/設計・実データ入口`annual-played/path.js`を渡し、適格条件・保存・公平性・性能をレビュー依頼。20ケースの横断probe、年齢欠落の再現/修正確認、正常CPU継続、関連92件と契約画面追加33件の独立回帰を実施。確定P0〜P2残件なし。最終CIはPR本文へ別記する。

実機iPhone Safari、実ブラウザ物理媒体の強制終了復旧、実データでの非空競争、春加入/新人年度統合/人的補償CPU判断/連続年度は今回未検証・対象外。FA供給・補強意欲・財務のバランスは変更しない。正式市場接続の堅牢化であり、新契約制度全体の完成とは区別する。
