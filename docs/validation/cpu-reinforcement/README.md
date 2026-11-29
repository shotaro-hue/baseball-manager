# GM-01 CPU来季補強評価

起点main `07aa21d007d8810f8e344131a404e532c66ba6b1`、#565/#566 merged、着手時open PRなし。AGENTS/CONTRIBUTING/SPEC/ROADMAP、AI-01/02（organizationNeeds/draftRules）、AI-03、#479以降のrosterPlanning/cpuRosterCycle/contract、市場/台帳/予算/留保/加入/FA補償/保存検証を確認した。`docs/TASKS.md` は現行mainに存在しない。

## APIと次工程

```js
const state = toAnnualState(world);
const report = evaluateCpuReinforcements(state, { humanTeamId: world.myId });
```

成功時は来季`season`とCPU各球団の`roster / needs / candidates / plan / decision / reason`を返す。候補は`playerId / teamId / proposal / annualCosts / compensation / priority / reasons / status`。`status`は`available`（個別審査可能）、`skip`（追加価値なし/提示済み）、`constrained`（制度/予算/枠/資料制約）。`plan`は球団内だけの仮想同時見積で、他球団の競争・選手受諾を保証しない。`proposal`は現行offer-faが消費できる条件だが、次工程は最新revisionで再評価・共通quote・正式保存barrierを必ず通す。計画をそのまま成立扱いにしない。

ゲーム内の正式CPU提示・受諾・補償精算・翌春・通常annual Workerには**未接続**。画面追加・一般公開はない。親機能（新契約制度による年度完走）は未完成で、次はCPU提示/競争→受諾/市場終了→補償→翌春/Worker→複数年度/実機検証。公開OFF/schemaVersion1/DB5を維持する。

## 正本と再利用

- `contractEmploymentAt`の翌2/1雇用で継続・受諾済み更改・確定加入を集計。現所属、acquisitions、faPersonnelMoves、draftContextは人物スナップショット。新人は正式reserve-rookieが既存制度の合意済み契約留保で、応答待ちoffer-fa/offer-renewalとは異なるため確定戦力に含める。指名だけの未契約新人は別の未確定IDへ。重複は全体検査で拒否し同一人物は一度だけ計上。
- 退団の除外は雇用だけ。保証残債、留保、新人、最低維持費は共通annualSpending/annualTransactionsの全年度計算に残る。旧台帳の未記録区分は既存互換規則で分類。
- `evaluateOrganizationNeeds`、AI-03の`activeMinimum/depthMinimum`、`ownedDraftCurrent`、`roleComparison`、`CPU_ROSTER_TARGET=67`、20点例外、捕手6人、既存frontOfficePlanを再利用。旧processCpuFaBidsは財布・名簿を直接更新するので実行しない。
- 人数は主位置のみ。候補の副位置は`proficiencyAt`を使い、最良の1役割だけを評価。守備適性50未満の副位置は補強用途にしない。育成は稼働/支配下不足を埋めず将来比較のみ。既存育成有望株も将来比較に含める。外国人の即戦力判定は既存`canAddToActiveRoster`と、同役割の劣る外国人との入替余地で確認する。
- 市場年俸と既存最低額を使用。育成/高齢は1年、有力な28歳以下は2年→予算不適合なら1年。金銭補償は保存済みランク/初回反復根拠と`faCashCompensationManYen`。A/B他球団は人的流出リスクを非金銭5点ペナルティとして扱う。保護名簿や選手指名は作らない。

## 小さな追加評価

通常更新10点・67人超20点は既存の評価帯。人数不足には能力50以上を要求し、人数加点20+不足人数（上限4）×5。現戦力差と24歳以下の将来差を比較し、既存contend/rebuild方針で現在1.4/0.8倍、将来0.4/0.8倍、32歳超は年齢超過分を減点。年俸/補償/翌年度以降負担で費用対効果を減衰させる。計画は追加のたび需要を再評価し、既存15%の予備費方針を共通quote後の年度余力に適用する。目標人数だけで獲得せず、空市場/補強ゼロは正常終了する。

これらは校正開始値で、金銭的な市場価値や長期最適性を主張しない。実11球団の静的結果と合成境界を確認し、本格的な校正は年度完走後に行う。

## 性能と共通見積

候補ごとに通常quoteを実行する初案は実データで100秒を超えて完了せず中止。不変台帳/提案snapshotのみの案も同様だった。全候補のたびにCPU整理の既存800件規模の履歴まで再検査するため、`createAnnualAcquisitionPreview`を共通annualTransactions内に追加した。入力全体を隔離コピーし一度検査、名簿不変のため能力/所属は同じまま、各候補で同じexplicitAcquisitionCandidate・reserveAnnualProposal・年度floor・assessTransactionSpendingを実行する。独立候補と複数提案の仮想見積を扱い、state/留保/receiptを返さず保存もしない。入力・提案・返したrowsの後変更は次の見積を汚染しない。通常quote/applyの経路・審査内容は維持する。

## 再現と結果

```sh
npx vitest run src/engine/__tests__/annualCpuReinforcement.test.js src/engine/__tests__/annualCpuReinforcement.lifecycle.test.js src/engine/__tests__/annualAcquisitionPreview.test.js
CPU_REINFORCEMENT_DIR=docs/validation/cpu-reinforcement npx vitest run tests/cpu-reinforcement.integration.test.js --maxWorkers=1 --minWorkers=1
```

実データは既存createInitialTeams→閉幕/予算/open→引退→成長/要求→posting→CPU契約整理→評価→saveGame/loadGame→市場順反転して再評価。試合Workerによる年度完走ではない。初期生成だけ既存seeded RNGをテストへ注入し、評価中は乱数を呼べば失敗する。実iPhone Safari・実機性能は未検証。UI変更がないため今回新規画面E2Eは追加しない。既存必須CI全14チェックの最終HEAD結果と独立レビューはPR本文を正本とする。
