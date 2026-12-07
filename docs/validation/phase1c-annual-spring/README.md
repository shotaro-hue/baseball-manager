# Phase 1-C — 翌春加入・年度切替

PR #575の同球団再加入に関する追加レビュー修正・選手別照合は [career-review-fix.md](career-review-fix.md) を参照。以下の初回検証証跡も保持する。

基準main `93deac69edc35c553863d3c930f56d56b6ab05dd`（#574 merged）。開始時open PRなし。schemaVersion 1 / DB5 / 一般annual公開OFF / legacy維持。通常の試合・Worker接続と翌年度初戦は1-D/1-Fへ残す。

## 正本と処理順

| 対象 | 生成・更新と正本 | 保存・次の利用先 |
|---|---|---|
| 年度・工程 | world.year / clock / cycle。native引退・成長・posting・CPU整理・最終市場・補償・ドラフトhandoffをエンジン審査 | annual-spring receipt → 新年度preseason |
| 新人 | draftResult/pool/views/観測・旧signedSeasonをそのままraw stateへ渡す。正式rookie留保だけjoin-rookie | resolvedReservation / ledger / roster。旧計画はseasonHistory.annualOffseasons |
| FA | acquisitions / resolved offers / ledgerの効力日。join-fa | snapshotは不変、加入日と名簿コピーを更新 |
| 人的補償 | faPersonnelMovesの旧球団と移管契約。join-fa-personnel | snapshot・移管・旧契約は不変、実名簿だけ年次更新 |
| 契約・財務 | 未来のcontractEmploymentAtで名簿の契約/区分を投影。冬のbudgetSeasonは既に翌年 | 承認policy/支出を維持、fromAnnualStateで給与/余力を再投影。旧clubFinanceはproof付きarchiveへ保存し、会計年度だけstartClubFinance |
| 選手・資格 | 継続選手・人的選手は旧球団で成績を保存。FAは既存origin/archived根拠。新人を年次更新対象から除く | compact career + 同一保存のcareerEntries。既存FA実測日数を維持し、未契約年数を捏造しない |
| 日程・編成 | generateSeasonSchedule / buildFullRosterPlan / nextSeasonMatchHistory / advanceFarmYear | 新一軍/二軍・順位reset、旧試合/二軍archive。編成不足理由を新年度画面へ表示 |
| 保存 | 既存commitEconomyOperation→commitEconomyCandidate、session/CAS/+1revision | root/chunk世代、履歴含む採用照合、保存成功後採用、明示復旧。年度跨ぎだけ完全な旧rootをhydrateして専用境界を審査 |

最終候補まで途中保存しない。加入batchは既存joinと子取引審査を再利用し、隔離state・immutable spendingを共有して前後の完全審査を一回ずつ行う。旧年度の所属・snapshotを確定してraw翌春stateへ接続→既存join→新人以外の加齢/球歴/reset→決定的camp→編成・日程・二軍archive→台帳年度締め/正式投影→全world保存・採用。旧cohortの属性や指名・契約は再生成しない。キャンプを既存Hookから純粋関数へ抽出し、legacyの乱数消費を維持、annualはsave/epoch/year別contextを使う。外国人供給も既存生成をcontext付きで再利用する。旧市場の正式退団根拠を保持するため既存listingを削除しない。

未判断の人間更改・獲得・posting・引退、未精算補償、未完新人を無断解決しない。native年度は実receiptを必須にし、#574の導入前完了結果だけの互換例外を保持する。未契約の現所属は更改/退団確定を案内し、台帳にない契約を補わない。少人数による不成立編成は可視化し、強制獲得・能力変更はしない。

A1-1aの導入前domain保存形式は、保存前後とも初期factoryのepoch/migrationId・planなし・stage new-season・receipt空・annualDraft取引なし・翌年preseasonという範囲で、既存のclock/history保存審査を維持する。これは作成年代の判定ではない。汎用saveだけの互換経路であり、正式CAS/reducerは常に春receiptを必須とする。nativeのopen/draft/spring履歴を持つ状態や候補側だけの履歴削除ではこの例外に入らない。

新年度画面の目標/「開幕」は新しい正式開始候補として一度保存する。これは年度加入・campの再実行や通常試合の接続ではない。保存失敗時の再試行、保存後採用失敗の復旧を表示する。

採用しなかった方法：旧handleNextYearの丸ごと利用（nextClubBudgetと手動残年数減算が正式正本と競合）、world.yearだけ変更（旧cohort消失）、nextAnnualRostersの実加入利用（正式joinの先行投影）、snapshotの年齢/成績直接更新（人的移管receipt破損）、工程ごとの途中保存（再開境界を増やす）。

## 検証の再現

```sh
npx vitest run src/engine/__tests__/annualSpring.test.js src/hooks/useOffseason.annualSpring.test.js --maxWorkers=2 --minWorkers=2
npm run test:e2e -- annual-journey.spec.js --workers=1 --retries=0
node scripts/validate-annual-played.mjs --out /tmp/phase1c-real --seed 20261129 --stop-after market-turn-37
NODE_ENV=production node scripts/validate-phase1c.mjs /tmp/phase1c-real/20261129.checkpoint.json /tmp/phase1c-spring
NODE_ENV=production node scripts/resume-phase1c.mjs /tmp/phase1c-spring
node scripts/compare-phase1c.mjs /tmp/phase1c-spring
```

実データの人間操作はCLI限定の明示方針：pending posting拒否、未更改満了は正式expiry、市場取引を手動上書きせず、ドラフト全委任、新人は正式審査を通る留保または辞退。製品内でこの方針を自動適用しない。給与・予算・能力・枠の直接修正はしない。

正式readyを再利用する場合は入力を`/tmp/phase1c-final/ready.checkpoint.json`にする（元seed・球歴を保持）。最終ドメイン計測のraw checkpoint/root/IDB exportは`/tmp/phase1c-compat-acceptance`（先行計測は`/tmp/phase1c-final-acceptance`）、生成元は`/tmp/phase1c-real`と`/tmp/phase1c-final`。先行`/tmp/phase1c-spring`等の証跡も保全。保持はこのCloudタスクの一時ディスク存続期間のみ。上記CLIで再生成可能。Gitには要約・ハッシュ・少数代表画像を残し、大型rawを含めない。既存証跡を削除しない。

結果・性能・容量・独立レビューと未検証事項は [results.md](results.md) を参照。
