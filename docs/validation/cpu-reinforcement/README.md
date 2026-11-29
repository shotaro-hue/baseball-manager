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
- 人数は主位置のみ。実データの外野主位置が左翼へ集約されるため、外野は3守備枠×一二軍の共通層6人・一軍3番手との比較とし、架空の中堅/右翼不足を作らない。候補の副位置は`proficiencyAt`を使い、最良の1役割だけを評価。守備適性50未満の副位置は補強用途にしない。育成は稼働/支配下不足を埋めず将来比較のみ。既存育成有望株も将来比較に含める。外国人の即戦力判定は既存`canAddToActiveRoster`と、同役割の劣る外国人との入替余地で確認する。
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

## 独立レビューと修正

別コンテキストが実装HEAD `b079d2e37e249ca76582156ac695d6d18501c690` をレビューし、P2を4件再現した。作者側でも修正前に失敗する回帰を確認し、修正後に成功した。

| 指摘 | 再現 | 修正 |
|---|---|---|
| 副位置の需要が計画内で解消しない | 遊撃0人、左翼主位置/遊撃適性100の候補3人を全て採用 | 計画で選んだ1役割と適性込み能力/将来値を次の比較へ反映。層2人を補った後の3人目は見送り |
| 捕手の最後の枠を他位置に使う | 支配下69人/捕手5人で高能力先発を選び捕手を枠不足にする | 既存catcher-reserveの共通純粋ルールを抽出して旧/新経路で再利用 |
| 固定の人的補償減点まで縮小 | 先行補強後に単独再評価なら負値のA選手を計画が選ぶ | 個別/計画で同じ得点式を使い、固定5点を毎回全額再計算 |
| 外国人の4人目枠を重複利用 | 一軍外国人3人に異なる役割2人を両方即戦力として採用 | 仮想一軍の外国人枠/入替を計画全体で共有。二軍の将来候補は別評価 |

独立担当は追加14変種で共通previewと通常quoteの一致も確認し、入力隔離・保存・将来債務・旧区分に追加の確定指摘なし。**修正後の回帰は作者側の検証で、独立再レビューとは区別する。**

作者の実データ確認でも、見送り候補が上位に並ぶ問題と架空の中堅/右翼不足を再現→修正した。既存育成有望株の将来比較、pending FAの再提示、69人＋留保済み1枠への二重計画にもRED→GREEN回帰を追加した。未確定留保の枠は確定戦力とは別の`reservedControlledPlayerIds`として扱い、共通quoteの金銭留保も維持する。

## 最終実11球団の要約

seed 20261129、初期1059人、市場109人、初回評価9.09秒（ローカル補助計測、実機性能ではない）。生結果は[real11.json](real11.json)。以下の契約は年俸万円×年数。

| 球団 | 来季支配下/育成 | 主な人数需要 | 上位候補と個別判定 | 仮想計画人数 |
|---|---:|---|---|---:|
| DeNA | 66/15 | 先発−4 | 前田 悠伍 1100×1 (available) / 上田 大河 1250×1 (available) | 1 |
| 広島 | 64/12 | 先発−3・遊撃手−1 | 前田 悠伍 1100×1 (available) / 上田 大河 1250×1 (available) | 3 |
| 阪神 | 61/12 | 先発−4・抑え−1 | 前田 悠伍 1100×1 (available) / 菅井 信也 1400×1 (available) | 3 |
| 巨人 | 60/40 | 先発−5・抑え−1・捕手−2 | 前田 悠伍 1100×1 (available) / 菅井 信也 1400×1 (available) | 7 |
| 中日 | 63/14 | 先発−6 | 前田 悠伍 1100×1 (available) / 菅井 信也 1400×1 (available) | 4 |
| ソフトバンク | 41/34 | 先発−5・抑え−1・捕手−2・二塁手−1・外野手−2 | 前田 悠伍 1100×1 (constrained) / 菅井 信也 1400×1 (constrained) | 0 |
| 楽天 | 65/11 | 先発−5・抑え−1 | 前田 悠伍 1100×1 (available) / 菅井 信也 1400×1 (available) | 2 |
| 西武 | 21/12 | 先発−12・抑え−1・捕手−6・遊撃手−1・三塁手−1 | 龍山 暖 600×1 (constrained) / 前田 悠伍 1100×1 (constrained) | 0 |
| ロッテ | 62/20 | 先発−4・抑え−1 | 前田 悠伍 1100×1 (constrained) / 菅井 信也 1400×1 (constrained) | 0 |
| 日本ハム | 64/16 | 先発−1 | 前田 悠伍 1100×1 (available) / 上田 大河 1250×1 (available) | 1 |
| オリックス | 63/27 | 先発−3・抑え−1・遊撃手−1 | 前田 悠伍 1100×1 (available) / 上田 大河 1250×1 (available) | 4 |

全球団の契約整理後に先発の共通不足があり、多くが前田悠伍を上位評価する。別役割/需要で順位が変わる合成回帰と、捕手・遊撃の計画差も確認した。球団ごとの結果を無理に散らす乱数や固定性格は追加しない。現行市場供給と共有不足による優先候補集中は記録し、次の競争工程で一人の重複成立を防ぐ。

補強ゼロ球団は全年度の共通予算審査による制約。西武/ソフトバンクなどの大幅な確定人数減少は既存CPU契約整理の結果であり、このread-only評価で所属・契約・予算を補正しない。最低人数への強制補充も行わない。

ローカル: 関連9ファイル235件成功（外国人計画修正の追加回帰前）、修正後4ファイル44件成功。実11球団のproducer準備22.6秒、評価/保存復元テスト本体23.2秒、ファイル全体45.8秒。既存テストの削除/skip/timeout/retry緩和なし。最終必須CIはPR本文へ。

最終ローカル回帰: 9ファイル236件成功（新規評価20・lifecycle5・共通preview2、既存編成/CPU/FA/補償回帰を含む）。修正後build成功。最終sourceの全単体/統合・既存E2E・集約はPRの必須CIで確定する。今回は保存スキーマ・移行・履歴への書込や実行経路の有効化がなく、評価結果の新規保存先は設けていない。
