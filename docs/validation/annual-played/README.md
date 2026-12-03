# GM-01 実試合による年度統合検証（2026-12-02）

**P2追加検証:** 保存比較の検出漏れを修正し、comparison version2で代表seedだけ再検証する。[分類・回帰・新証跡](comparison-review/README.md)。下記の5seed集計と旧resume-evidenceはc25dd2db時点のversion1記録であり、全5seedを新比較で再実行した記録ではない。

起点: 最新main `562de8902d63ab5a55ec6f0c1d34a4ed4fce6b55`（#569 merged）、着手時open PRなし。AGENTS/CONTRIBUTING、SPEC/ROADMAP、#567〜#569本文、各実装/設計/検証原本、現行回帰を照合した。

## 成果と到達点

実在12球団から、正式一軍batch/二軍PAエンジン→日付付きCS/日本シリーズ→翌年度予算/open→引退→成長/要求額→posting→11CPUの契約整理/市場形成まで実行する任意CLIを追加した。通常annual Workerの完成、翌春・次年度試合を伴う年度完走とは区別する。今回の連続年度切替は0回。**年度末到達可能経路の統合検証であり、複数年度経営の完成ではない。**

製品変更はannual batchにおける旧CPU取引の遮断と、試合収入で正式補強余力を増やさない修正に限定する。全試合の成績・収支・FA日数は既存正式処理。収入を消したのではなくclubFinanceへ記録し、次年度forecastへ渡す。承認/保証/留保/受諾/70枠は維持する。校正候補100%・支援0はconstructorへ明示選択し、通常ゲームへ自動導入しない。schema1/DB5/公開OFF。

## 接続表と正本

「接続」は今回の検証CLIでの到達を表す。通常プレイの公開接続可否とは別。

|工程|状態|入力/正式処理|更新・保存正本 → 次の利用先|
|---|---|---|---|
|1 初期実在選手/契約/収支|接続|playerMaster2026→bootstrapTeams、createAnnualNewGameWorld|teams/eligibility、ledger、clubFinance → 試合/正式審査|
|2 初年度予算|明示接続|forecastInitialAnnualBudget、#569候補|budgetPolicies/authorizations/rosterRequirements → 年度spending|
|3 一軍/二軍試合|CLI接続|seasonBatchCore/quickSimGame、prepare/finishFarmProgress|teams.stats、farmCompetition、全12球団結果 → 成績/育成/要求額|
|4 成績/収支/FA|接続|regularGameUpdates/postGame、applyClubGameFinance、accrueFaService|teams/farmCompetition/clubFinance/eligibility → forecast/更改/FA審査|
|5 公式戦/ポストシーズン終了|CLI接続|143実round→initPlayoff→simulateNextPlayoffGame→postseasonClosingDate|offseasonPlan.playoff、実日付clock、seasonHistory.championships → open-offseason|
|6 翌年度予算|既存正式接続|forecastNextAnnualBudget→reduceOpenOffseasonRequest|policy/authorization/transitionReceipt → 12/1正式予算審査|
|7 引退/成長/要求|既存正式接続|yearEndRetirements/YearEndGrowth transactions|retirementReservations/ledger/history、独立career generation、固定growth receipt → posting/更改|
|8 posting|既存正式接続|offseasonPostingRequest/reducer、CPU判断/既存市場|applications/marketResults/departures/incomeReceipts → 次年限定許可/CPU整理。人の案件はpendingを維持|
|9 CPU更改/FA/自由契約|既存正式接続|cpuContractsRequest→共通transaction子処理|ledger/resolvedReservations/faDeclarations/faPool/履歴 → 市場評価|
|10 CPU補強評価/提示/受諾|評価のみ|evaluateCpuReinforcements、正式offer-fa/accept-fa個別APIは存在|評価はread-only。球団間競争/最新revisionでの提示・回答の自動producer未接続|
|11 FA補償/ドラフト/新人|部分基盤、今回未実行|settle-fa-compensation、reserve-rookie/join-rookie等既存API|FA留保/補償/新人は正式取引が必要。legacyドラフト/財布へ戻さない|
|12 翌春名簿/加齢/reset|未接続|nextAnnualRostersは確定来季戦力のread-only投影|今回dry-runは成績/年齢を初期化しない。正式春builderの代用にしない|
|13 年度切替/次年度試合|未接続|useOffseasonのannual停止guardを維持|通常annual Workerのclock/receipt/春加入/新日程の接続が必要。seasonProgressWorkerはETA専用|
|14 セーブ/再開|到達境界で接続|saveGame/loadGame、readCareerGeneration、既存検証/上書き審査|既存root/世代chunk/球歴。CLI checkpointは検証再開用の外部exportで新ゲーム保存schemaではない|

通常useSeasonFlowのWorker snapshot/dispatch、単日経路、annualの結果採用barrierは全面接続していない。CLI内のclock/cycle更新は正式日程・実試合結果・完成したplayoffの終了日からのみ行い、最後のbatchと実playoffを一候補として保存する。gameDay144をJuly All-Star日付へ変換しない。名簿/契約を書き換えるlegacyのFA/CPUトレードはannualで呼ばない。

## 再現と検証方針

```sh
npm ci
node scripts/validate-annual-played.mjs --out /tmp/annual-played --seed 20261129
# 代表seedの途中停止・別プロセス再開（実行済み）
node scripts/validate-annual-played.mjs --out /tmp/annual-played --seed 20261129 --stop-after regular-12
node scripts/validate-annual-played.mjs --out /tmp/annual-played --seed 20261129 --resume /tmp/annual-played/20261129.checkpoint.json
# 代表成立後、同じ方法で20261130/20261201/20261202/20261203を実行
python3 scripts/annual-played/summarize.py --input /tmp/annual-played --output docs/validation/annual-played/summary.json
```

- 初期化乱数は#569と同じ `['cpu-reinforcement',seed]`、annual randomRoot/saveIdも同じ。11CPU×5seedの初年度正式spending行を旧原本と比較する。試合乱数は `annual-played-v1/seed/開始round` に分離し、固定11round単位で再現する。任意の途中打席からの再開とは主張しない。二軍は既存saveId/year/roundの独立乱数。
- 自球団はid0（ヤクルト）。**検証だけ**FULL編成と期末引退候補acceptを選択する。更改/FA申請判断/補強は自動化しない。自球団の来季未契約による少人数をCPU崩壊と混同しない。
- 各chunk/年度末段階でsaveGame→新localStorageオブジェクト→loadGame→正本一致。対戦snapshotの既存圧縮はmatchHistoryForSaveで比較し、careerLogは分離世代を独立読込して保存前期待値と照合。球歴を省略したportable checkpointで再開しない。
- 期末は保存後に同じ元commandをreplayし、replayed=true/revision/世界同値を検査。worldと観測stageは同一のatomic renameでcheckpointへ発行する。引退適用後/観測前の中断では以前のcheckpointが残り、署名の異なる再生成を避ける。
- 巨大world/全選手詳細/試合原本はGit外。`summary.json`は球団別財務/編成、退団者の判断根拠、SHA-256、境界保存検査・処理時間/メモリ/容量の集計。raw JSONとcheckpointから再集計可能。通常CIに5seedの長時間検証を追加しない。

## 財務項目の意味

収入6区分と費用3区分はclubFinanceの実計上。給与前原資=売上−非給与費であり利益/現金残高ではない。給与/終了後保証/正式staff/一時費用/提示留保/更改計画留保/最低人数費はquoteAnnualSpendingPlanの正本を別列で持つ。active雇用の保証年俸はsalaryに内包され、guarantee列は退団後の負担なので重複加算しない。

新規ゲームはstaffContracts=[]で正式staff費0。初期coachの表示給与を支払済みとして加算しない。正式新人留保は今回指名なしのため0であり、将来新人費が不要という意味ではない。税/借入/現金/減価償却・annual設備投資接続・postseason興行収支は未実装/未接続。postseason成績はplayoffStatsへ分離し、公式戦の収支/FA日数へ二重計上しない。

`inheritedObligationsDeficit`はCPU整理前の確定来季給与/終了後保証/正式staff/一時費用が承認を超す額。`newSpendingDeficit`はCPU整理前後の余力赤字増分で、全年度を悪化させないassertを置く。これは個別正式審査の代替ではない。`observedResourceGap`は当年給与−実試合後原資で、固定の初年度承認差額とは別指標。赤字を0へ補正しない。

## 市場意思決定の現行仕様と比較方針

国内FAは現行annualCpuContractsで更改不成立後の資格分岐。独立した国内移籍意思/他球団の期待利益比較はない。海外は資格とoverseas>=70の独立分岐がある。更改ではsalaryDemandが実績/出場量/直近2年/前年給与/減額床/保存済み表彰を使い、evaluateRenewalOfferが金銭/勝利/出場/地元/信頼/忠誠/安定/将来を評価する。ただし**要求額以上なら最低年俸等を満たす限りscoreにかかわらず受諾**する現行仕様で、球団愛着や他球団利益が独立したFA意思として働くわけではない。CPUは現行戦力/年齢/費用によるplanCpuRenewalsの放出判断も使う。初期市場は明示空、今回の供給は実際の退団/宣言のみ。

A（現行仕様で実績観測）を今回採用。B（残留希望と国内FA意思分離）は新しい意思決定仕様が必要。C（放出判断改善）は実績と新人/代替市場を合わせて校正する工程。D（正式提示/競争/受諾）は市場需要を完成させる次優先。EはD→正式春→複数年観測→必要に応じB/Cの順を推奨する。市場人数を増やす固定確率/強制宣言は追加しない。

## 未接続・未実施と優先順位

1. 正式CPU提示/競争/回答/FA補償を最新revision/保存barrierで接続。評価planを直接契約成立扱いにしない。既存主力の全要求額受諾規則/国内FA意思分離は別設計判断。
2. 自球団の通常判断・正式ドラフト/新人契約を経た春builder（確定雇用/加入/加齢/成績reset/FA年次境界）、年度receipt・次年日程・保存復元を接続。人の更改未完了を黙って自動処理しない。
3. 通常annual Workerの入出力/一候補保存/結果採用と単日処理を接続し、1年のゲーム操作を確認。その後、同じ環境で3年（契約/新人/市場）、5年（世代交代）、10年（財務/供給安定）の順に広げる。
4. 財務policy本番校正、保証由来の赤字と新人/スタッフ/投資余地、CPU編成/育成放出の長期校正。レポート/大きな試合stateの容量・RSSの縮小は長期運営前の性能課題。

保存済み年度表彰producerは今回未接続（日本一履歴とAll-Starは実結果を記録）。そのため要求額は未生成タイトルの加算を受けず、完全な最終年俸モデル校正とはしない。pending人postingがあれば保持するが、それを含む自球団交渉全ケースは今回の実seed経路だけでは網羅しない。実ブラウザでannual年度完走、実iPhone Safari、3/5/10年運営、公開設定、長期市場競争/新人の効果は未検証。

## 不具合と回帰

- annual batchでも旧財布へ試合収入を加算していた。初年度正式余力と一致しなくなる再現をRED→GREENで修正。clubFinance未記録が合法なannual保存でも同じ迂回を起こすため、legacy収入fallback側も保護した（既存legacy加算の正常テスト維持）。
- batchの旧CPU FA/CPU間トレード/トレードメール経路は正式台帳へ接続されていないためannualでは呼ばない。read-only評価や正式取引へ接続済みとの偽装はしない。通常legacyの既存取引は維持する。
- 検証経路の共有envelope入力変更を実round回帰で検出しcloneに修正。cold保存→同seedの次roundが直接継続と一致し、既記録roundは拒否する。
- 独立レビューで引退適用後/観測前のcheckpointが再開時に別署名を再生成する問題を再現。world/stage観測のatomic発行と不完全観測の拒否回帰を追加した。優勝履歴/正式All-Star日程/球歴期待値照合/保存root参照と本文サイズも検証経路へ反映した。
- 新規軽量回帰は通常Vitestに収集する。既存テストの削除・緩和・skip追加、timeout/retry/CI設定の変更なし。実round回帰も既定10秒のまま（ローカル実測約3〜5秒）。build成功。詳細な独立レビューは[記録](independent-review.md)、最新HEADの必須CIはPR本文を正本とする。

## 今回の結果と#569の再評価

[12球団代表表・5seed実行表](results.md) / [全60球団集計・判断根拠](summary.json) / [途中再開の証拠](resume-evidence.json)。初年度の正式spending行は#569の55CPUとすべて一致。ゲームbalance係数を変更せず、試合による出場/成績/FA日数・勝敗/人気/実収支を加えた。

- 集計対象は2026年×5独立seed。一軍4,290、二軍4,290、PS101、All-Star10試合。全seed二軍未実施0。来季11CPUの現行manager/selectorによる一二軍dry-runは55/55成立。ただし二軍にはalternative-defense警告が各seed10/19/17/13/14件あり、適性面まで理想的とはしない。pitcher-rescue/overload警告は今回0。
- 市場は#569の0/0/0/0/0→27/26/0/0/0。内訳は国内FA1/1/0/0/0、満了26/25/0/0/0。代表は西武の外崎修汰が全年度予算/枠審査を通せず国内FA、育成等26人も正式予算不成立で満了。要求額/受諾評価が未成立の理由と、球団の正式承認不成立をattempt単位で分離して保存。人数を正常値へ合わせる変更はない。供給0の残る3seedも全員更改/継続の現行仕様の帰結で、独立した国内FA意思が完成した証拠ではない。
- 55CPUの最少支配下58（#569は57）、平均62.40。育成合計1,231（#569は1,280）。実試合による年俸要求増と予算差により西武等で育成残留が減り、余力が100万円前後まで下がるケースがある。初期育成の残留/退団/昇格は各球団別に出力し、架空の新人で補充していない。能力上位四分位は842/912人残留（当年成長後の支配下全体から各球団上位ceil(n/4)、継続契約を含む独自集計。#569の『更改対象上位』とは分母が違うので単純比較しない）。
- 先発6人目安に対してseed20261130中日5人が残る。#569代表seedの中日/楽天各5は今回代表では7/8になったが、5seed全体の問題解消とはしない。実試合は成立し、負荷はIP/BF・状態/怪我と二軍実測で確認する。一軍G/GSは**正式producerの未計上**でnullとし、0登板としない。年俸評価は既存salaryDemandの明示fallback（登録上の役割）を使う。この測定/校正限界は後続で一軍G/GS producerと合わせて解消すべきで、今回は成績を手動注入しない。CPU投手の最大IPは203。
- SBの9,942万円不足はseed20261130の初年度承認713,208−給与723,150の差。最低人数留保840を含む正式余力は▲10,782のまま保持する。実試合後の給与前原資は740,205で給与を17,055上回った。他4seedでも給与超過分は36,663/57,747/40,734/5,497。**実観測では給与前原資不足は継続しなかったが、初年度の承認不足を途中で増額して消してはいない。** 次年度は観測原資を正式forecastへ渡す。
- 来季のCPU整理前既存確定義務による赤字0、整理後の新規支出による赤字増加0（全8年度で悪化なし）。これは将来の新人/スタッフ/投資/市場競争を含む健全性保証ではない。年俸要求は実IP/PA等で変わり、#569の出場量0による減額fixtureから予算消費・退団判断が変化する。勝敗/人気/引退/成長/ポスティングも内生的に変わるため、名簿結果の差を単一の予算係数の因果効果とはしない。
- 代表seedの通し実行と、regular-12の正式保存後に別プロセスで再開した実行は、19境界の経済/名簿/成績/収支/二軍/結果hashが一致し、各境界の球歴cold照合成功・最終球歴hash一致を確認した。公開済み5seedの巨大rawはGit外、約1MiBの集計だけを格納。時間・容量・メモリの範囲はresults.md参照。

財務の残存異常も隠さない。西武は当年給与347,830に対して実原資が不足するseedが3件（20261129:57,985、20261130:52,744、20261202:59,514万円）ある。うちseed29は初年度正式承認318,440自体も既存給与未満。これは期中の新規契約で作った赤字ではなく、既存雇用と実収支の不足であり、翌年更改後の正式余力が非負でも解消済みとはしない。負荷についても、BF/IPによる大きな起用集中は球団別heaviestに残す。G/GS欠測と将来の新人/補強未接続があるため、55/55のdry-run成立を適正な長期登板運用の証明にはしない。
