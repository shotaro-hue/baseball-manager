# GM-01 正式CPU FA市場・獲得競争

起点main 03697252 (#570)、未マージPRなし。schemaVersion1 / DB5 / annual公開OFF / legacy維持。一般公開のannual年度運営の完成とは区別する。

## 接続

既存契約画面のCPU契約整理後、「オフを1ターン進める」が各CPUの既存補強評価/15%予備費/単年fallbackを正式offer-faへ提出する。提示は給与/補償を正式留保し、所属を変更しない。pending球団は新規評価を待ち、同一市場entryへ回答済みのCPUは再提示しない。

共通市場の保存済み受諾可否と選好scoreを分離する。期日の到来した選手について全pendingの受諾可能提示を比較し、最良提示の保存期日が来たらaccept-fa。まだならその期日まで待つ。既存scoreは給与・年数/安定・勝利/順位・出場・地元・信頼・将来を使う。要求額以上の受諾規則は変更しない。同点は既存economyRandomContextの市場entry/球団scopeで決め、ID順/提示順/revisionに依存させない。

accept-faが既存正式台帳/将来給与/市場除外/翌春加入待ち/FA補償債務を確定し、競合留保をlostへ移す。回答記録と勝者receiptを同一candidateに保持する。人間の敗北は既存市場画面・受信箱で理由を確認でき、CPUだけのメールは生成しない。補償未精算は既存どおり翌春加入を止める。

## 保存・検証入口

- 製品経路: advanceOffseasonTurn → commitOffseasonTurnRequest → 既存commitEconomyCandidate/save barrier。
- 合成回帰: cpuAcquisitionCompetition / annualCpuMarket、既存acquisitionDecisions/annualSpending/FA補償/互換性、hook保存失敗・cold再試行、既存市場画面表示。
- 実データ: [CLIと集計方法](cli.md)。5seedの観測値は実行完了後resultsへ記録する。合成11CPUの成立1/敗北10は実データ実績と混同しない。
- [独立レビュー・P2修正](independent-review.md)。最新HEADのCIは提出PRのチェックを正本とする。

## 制約・次工程

正式市場の内部接続であり、通常annual Worker/一般公開・人的補償CPU判断・保護名簿・正式新人統合・翌春builder・次年度試合・3/5/10年運営は未完成。人間の更改/補強を代行しない。供給を強制増加せず、予算不足を補填しない。次は人間判断/補償/新人を維持した正式春加入と年度境界、その後通常annual Workerと複数年検証を優先する。
