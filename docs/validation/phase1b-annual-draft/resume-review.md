# PR #574 追加指摘の検証: resumeと年度工程

検証基点: `1741cd6a75a5330d6c5b4f71568dec2519c2d9f3`。同HEADのCI run `47652928874` は必須14件すべて成功。今回の範囲は会議再開・年度工程ゲートの修正で、春builder・年度切替・一般公開・マージは含めない。

## 再現と共通審査の確認

| 条件 | 基点HEADの結果 | 修正後 |
|---|---|---|
| 会議未開始、候補だけ／観測だけ／空view | resumeが会議を作り、旧形式の既定値`done`から2巡目へ進む | 保存済み会議なしとして拒否 |
| 旧会議あり、FA第36ターン | resume成功 | startと同じ第37ターン条件で拒否 |
| 正式受諾済みFAの補償未精算 | resume成功。handoffは既存の補償審査が拒否 | resumeも既存補償審査で拒否 |
| CPU契約整理receiptなし | resume成功、完了結果のhandoffも成功 | 正式会議・native年度では両方拒否 |
| native年度末成長前 | resume・完了結果のhandoffが成功 | 両方拒否 |
| 正式会議完了、FA第36ターン | handoffが`ready-for-spring`を保存可能 | startと同じ条件で拒否 |
| 正常な旧会議、抽選済み／announce／後半0番目／旧6巡 | 再開可能 | 当選・候補・観測・ルールを維持して再開可能 |

`toAnnualState`／`fromAnnualState` は台帳・留保・登録枠・年度別予算を検査するが、CPU整理の存在や市場終了を必須としない。`assertCpuContractsCoverage` は存在する子取引のparentとの対応を検査する。`validateAnnualDraftEvidence` は保存された候補・観測・会議のchecksumを照合するが、工程の前提条件は保証しない。`validateEconomySave` もこれらを通すだけで、この迂回を拒否しなかった。Hookの`commitEconomyOperation`もreducerが成功したcandidateを保存するため、共通barrierだけでは防止できない。

修正前の別worktreeへ新しい回帰をコピーして実行し、公開Hook経由でも未開始resume、市場終了前resume、正式結果からの早期handoffが成功してしまうことを確認した。修正後は同じ操作が拒否され、保存root・cold読込world・live revisionは不変。

## 修正と互換性

- `annualDraftStartIssue`をresume、会議進行、正式年度のhandoffで共用する。旧形式のまま直接指名・抽選・終了して移行を迂回する操作も拒否し、明示resumeへ案内する。
- 保存済み会議の判定をprepare／resume／start／画面で共用する。`pickIdx: 0`、完了flag、確定指名map、指名log、poolの確定1位、保存済み結果を会議証跡として扱い、候補・観測・空mapだけとは区別する。
- 会議証跡があるのに候補が欠落していれば、再生成せず拒否する。旧抽選結果・観測・会議ルールは変更しない。
- 導入前の**すでに完了済み**の旧結果は正本として維持する。同年度のnative `open-offseason` receiptも移行済み会議の`annualVersion: 1`もない旧結果については、従来どおり新人判断完了・全FA補償精算を確認してhandoffを許可する。未記録のCPU整理や市場履歴を推測補完しない。既存の`rookieFixture`から留保→CPU新人処理→cold handoffする回帰と既存E2Eはそのまま維持した。
- 新たな会議進行はstartまたは明示resumeを必須とするため、旧完了結果の互換経路へ逃げることはできない。native年度は会議形式にかかわらず工程を審査する。
- receiptの冪等replayは既存どおりworldを変更せず返す。拒否操作は新receiptを発行しない。

## 検証

追加した回帰はengine 27件、公開Hook 4件、画面の旧会議導線4件。既存テスト・期待値・CI設定・timeout・retryは削除・変更していない。

関連検証:

```sh
npx vitest run src/engine/__tests__/annualDraftProgression.test.js \
  src/engine/__tests__/annualDraft.test.js src/hooks/useOffseason.annualDraft.test.js \
  src/components/AnnualDraftConference.test.js \
  src/components/AnnualRookieContracts.phase1b.test.js --maxWorkers=2 --minWorkers=2
npm run build
git diff --check
```

別コンテキストのread-onlyレビューで共通審査の穴を独立再現し、旧map／done形式で画面がstartしか提示しない不整合も修正した。修正HEADの必須CI全14件はpush後の同一HEADで確認し、最終報告に結果とrun URLを記載する。実iPhone・物理強制終了・長期複数seedは今回再実施していない。
