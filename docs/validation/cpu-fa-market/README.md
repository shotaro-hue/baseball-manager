# GM-01 正式CPU FA市場・獲得競争

2026-12-05: [PR #571の旧セーブ適格条件・回答保留レビュー修正と検証](review-fixes.md)。実5seed評価hash/合成競争hashは修正前後一致。

起点main 03697252 (#570)、着手時に未マージPRなし。schemaVersion1 / DB5 / annual公開OFF / legacy維持。一般公開のannual年度運営の完成とは区別する。

## 接続

既存契約画面のCPU契約整理後、「オフを1ターン進める」が各CPUの既存補強評価/15%予備費/単年fallbackを正式offer-faへ提出する。提示は給与/補償を正式留保し、所属を変更しない。pending球団は新規評価を待ち、同一市場entryへ回答済みのCPUは再提示しない。

共通市場の保存済み受諾可否と選好scoreを分離する。期日の到来した選手について全pendingの受諾可能提示を比較し、最良提示の保存期日が来たらaccept-fa。まだならその期日まで待つ。既存scoreは給与・年数/安定・勝利/順位・出場・地元・信頼・将来を使う。要求額以上の受諾規則は変更しない。同点は既存economyRandomContextの市場entry/球団scopeで決め、ID順/提示順/revisionに依存させない。

accept-faが既存正式台帳/将来給与/市場除外/翌春加入待ち/FA補償債務を確定し、競合留保をlostへ移す。回答記録と勝者receiptを同一candidateに保持する。人間の敗北は既存市場画面・受信箱で理由を確認でき、CPUだけのメールは生成しない。補償未精算は既存どおり翌春加入を止める。

## 保存・検証入口

- 製品経路: advanceOffseasonTurn → commitOffseasonTurnRequest → 既存commitEconomyCandidate/save barrier。
- 合成回帰: cpuAcquisitionCompetition / annualCpuMarket、既存acquisitionDecisions/annualSpending/FA補償/互換性、hook保存失敗・cold再試行、既存市場画面表示。
- 実データ: [CLIと集計方法](cli.md)。同一5seedの全37ターンを完走し、[実測・#570比較・残課題](results.md)、[60球団年](clubs.csv)、[全年度予算](annual-budgets.csv)へ記録した。合成11CPUの成立1/敗北10は実データ実績と混同しない。
- [独立レビュー・P2修正](independent-review.md)。最新HEADのCIは提出PRのチェックを正本とする。

## 制約・次工程

正式市場の内部接続であり、通常annual Worker/一般公開・人的補償CPU判断・保護名簿・正式新人統合・翌春builder・次年度試合・3/5/10年運営は未完成。人間の更改/補強を代行しない。供給を強制増加せず、予算不足を補填しない。次は人間判断/補償/新人を維持した正式春加入と年度境界、その後通常annual Workerと複数年検証を優先する。

## ブラウザーの代表シナリオ

既存annual内部hook harnessへ、正式reducer/saveGameで両球団の提示を持つ合成fixtureを保存し、実契約画面のターン操作→受諾/敗北→cold reload→既存市場画面の履歴を確認。一般公開ゲートは変更していない。追加`annual journey internal CPU market competition`はChromium成功（14.7秒）、WebKit成功（30.5秒、後片付け含む）、timeout/retry変更なし。WebKitは/tmpへ展開したnative librariesを使い、lddで欠損0を確認したうえでsystem-cacheだけを見るhost事前検査を環境変数で省略。実browserテスト自体は実行した。実iPhone検証とは扱わない。

WebKit画面: [360](browser/mobile-webkit-lost-360.png) / [390](browser/mobile-webkit-lost-390.png) / [1440](browser/mobile-webkit-lost-1440.png)。横溢れ・console/page errorなし。変更は敗北理由の既存表示のみ、layout/CSS変更なし。

## 回帰・レビューの検証記録

[回帰観点の対応表](regressions.md)。別コンテキストの独立レビューで年俸0の進行阻害P2を修正し、追加memoと同勝数の共有順位も独立確認した。確定P0〜P2の残件なし。現製品コードの関連44件と、前回ローカル全体実行で失敗した7ファイル61件の分離再実行は成功。

前日のローカル全体実行は395ファイル/5172件成功、7ファイル/12件失敗、既存skip2、Errors3で、成功扱いしない。localhost/子processのEPERM、高並行実行下の待機/timeout、実装途中sourceが混在した実行が含まれていた。設定・assert・timeout/retryは変えず、正規の権限と確定sourceで失敗した全7ファイルを再実行して61/61を確認した。HEAD6796ef77の必須CIは14ジョブ全成功。最終HEADの必須CI/全suiteはPRのchecksと本文に記録し、過去HEADの成功だけで最終成功とは扱わない。


[実5seedの結果](results.md)では全seed提示0であり、供給を増やして成功扱いにしていない。[780契約の合成競争](synthetic-scale.json)では11正式提示→受諾1/lost10を確認し、[別Node process再開](synthetic-scale-comparison.json)でも全7最終hashが一致した。合成fixtureと実在seedの実績は分けて記録している。

最終統合P2として、複数提示のrevisionと画面採用の不一致を修正。最新candidateでの審査を維持し、1ターンを単一revisionへ集約した。11CPUのGS採用・実hookの書込失敗からcold再採用までの回帰が成功し、非空合成の別process比較も修正後sourceで再生成した。
