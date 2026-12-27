# Phase 2 — 契約・取引履歴の最終性能調査

**判断：製品実装を見送って本工程を終了する。** #590・#591マージ後のmain `df81d377782818c3a8d4a712de07f7f2439d8693` が基準。単一候補の隔離試作では正規化回数を削減できたが、全体時間の安定した15%以上の改善は確認できなかった。製品src、テスト、CI、保存形式・schemaVersion1 / DB5、一般annual公開OFFは未変更。次は開発者による本PRの確認・マージ判断を待つ。Phase 2-Eの5年、その後の10年、実3年の再運営は実施していない。

## 既存調査と入力

- [Phase 2-A](../phase2a-resource-efficiency/README.md)、[2-B](../phase2b-processing-simplification/README.md)、[実3年](../phase2d-three-year-played/README.md)、[再統合](../phase2d-three-year-played/reintegration.md)、[共通保存](../long-term-foundation/README.md)、[分類・設計](../long-term-data-boundaries/README.md)、[Worker限定試作の不採用](../long-term-data-boundaries/worker-only-trial.md)、[会見表示](../press-trigger/README.md)を利用した。新しいowner、履歴分離、全内容比較の省略、不採用serializerの再試行、会見の追加改善は行わない。
- 元実3年の `/workspace/phase2d/`・閉profile・worldは今回のCloudに存在しない。既存の未回収という記録を維持し、新規運営で補っていない。実3年の台帳2099→3387、取引2705→6942、解決1042→2508は**既存の実運営観測**であり、今回の入力・時間とは区別する。
- GitHub CI847 run `50984890536` / artifact `17517896936` のZIPを再回収し、[既存extractor](../long-term-data-boundaries/recover-fixture.py)がZIPとfixtureのSHA256を照合。`final.json` は33,313,071 byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`。**実1年目142試合消化後・最終戦直前**で、実3年セーブではない。台帳1059、取引3、解決0。
- CPUと更改は既存 `scripts/phase2a/input.js` の `resourceWorld(1)` と、そこへ正式CPU reducerを1回実行した結果を再利用。後者は台帳2005、取引1893、解決946。更改はその自球団の満了選手1人へ、既存の要求年俸・単年の正式提示producerを使用。GM方針の実採用や連続運営ではない。`resourceWorld(3)` は過年度契約・成績を複製した台帳3177の**合成負荷**で、初期の走査診断に限って使用した。
- 翌春は既存 `readySpringFixture()`（台帳12）の小規模単体fixture。実名簿・実3年規模や長期年度移行の代替ではない。

## 計測の境界

[probe.mjs](./probe.mjs) は既存benchmarkのVite SSR/fake-IDB方式、正式reducer・圧縮saveGame/loadGame、既存の全world fingerprintを再利用する。各操作/比較modeは別Node processで直列実行。時間比較に計装値やprofile値を混ぜない。Node v24.22.3 / AMD EPYC 9V74 / Linux。各sampleの入力・結果・source/probe hash、全内訳、RSS/heapは [results.json](./results.json) に保持。

- 更改・CPU・翌春の「全体」は**reducer＋fresh隔離DBへの正式圧縮保存**。cold loadは別枠。UI/Hookのdirty base flushやautosave、CAS/adoption待ちまでの実操作時間ではない。
- 通常1試合は実Worker handlerをstructuredCloneのmessage shimで呼び、seal・候補検査、正式commitEconomyCandidate/CAS/readback/adoptと打球flushを通す。初期fixture保存・読込と事後cold load/fingerprintは計時外。native IPC・React描画・実ブラウザではない。乱数・Date.nowは既存のseed方式と固定時刻で診断入力を揃える。
- 計装は関数の入口回数・inclusive時間と、実際の台帳record/解決/取引loopの訪問数を記録する。nested inclusive時間を足し合わせない。`viewsFor` の入口回数には既存snapshot hitも含む。`ledgerInspectionPasses` はhitを除いた実検査、`NonSingleton` は単一提示の正規化用ledgerを除いた2件以上のledger検査。CPUで毎回変わる履歴長を、固定長の走査と混同しない。
- RSSはVite・入力・結果照合・cold loadを含むprocess全体の高水位。heapは末尾の明示GC後checkpointで、操作単独の最大heapではない。実機速度・物理容量・複数年の増加率へ外挿しない。

## 現在の主要負荷

未計装の基準値（各1 process、以後の更改比較だけ3組）。小規模springの最終診断は不一致field調査のため1回だけ再取得した。長期の受入値ではない。

| 操作 / 入力 | 計算 ms | 保存・commit ms | 合計 ms | cold load ms | process最大RSS MiB |
|---|---:|---:|---:|---:|---:|
| 通常1試合 / 回収CI847 | 3422 | 9007 | 12430 | 1279 | 1169.1 |
| CPU契約整理 / resourceWorld(1) | 12323 | 1359 | 13682 | 601 | 897.9 |
| 更改1件 / CPU処理後（3組の初回） | 1744 | 1891 | 3635 | 622 | 897.6 |
| 翌春 / 小規模fixture | 79 | 82 | 161 | 14 | 687.4 |

通常試合は共通commitが約72%を占める。別計装のcommitでは台帳投影の `viewsFor` 約0.12秒に対し、保存検証 `validateEconomySave` は約2.20秒（6回、内部に試合/PS証跡検査等を含む）、commit全体は約9.22秒。契約履歴がこのfixtureの通常試合を支配するという根拠はない。全worldのclone・検証・CAS・保存/readbackは異なる境界を守っており、その削減は今回試作しない。[既存共通保存の調査](../long-term-foundation/README.md)を継承する。

CPUは計算が約90%。CPU全processのsamplingでは `annualSpending.js` と `contractLedger.js` のself sampleが主で、GCも残る。別計装の計算では `prepare` 11,098入口、解決履歴1,203,687訪問。既存snapshotにより実提示正規化は1892回に留まるが、子取引ごとの集計・履歴照合・追加契約の衝突審査・全年度の編成floorは残る。これは「既存snapshotが未接続」という問題ではない。profileにはsetup/3回のCPU/事後検査も含むため、self sample比を単独操作の時間比に読み替えない。

初期の合成3177台帳・更改1件では、計算中 `viewsFor` 100入口に対してrecord訪問44,507、`inspect` 7回。cold/mutable境界の再検査が残る一方、単一提示では全操作が短く、これを3年規模全体の速度と解釈しない。詳細な走査回数・訪問数はresultsの各 `stages.*.stats` を参照する。

最終の別計装による走査回数。台帳は2件以上のledger実検査回数、解決/取引はloop入口回数。空履歴のloopも回数に含む。各列の処理はnestedなので、合算した検証回数や時間ではない。

| 操作・区間 | 台帳実検査回数 | 台帳record訪問 | 解決走査回数 / 訪問 | 取引走査回数 / 訪問 |
|---|---:|---:|---:|---:|
| 通常1試合・計算 | 40 | 42360 | 14 / 0 | 9 / 27 |
| 通常1試合・commit | 14 | 14826 | 12 / 0 | 6 / 18 |
| 更改・計算（CPU後） | 18 | 42741 | 16 / 15136 | 7 / 13254 |
| 更改・保存 | 4 | 19384 | 4 / 3784 | 2 / 3788 |
| CPU・計算 | 12 | 16492 | 2583 / 1203687 | 6 / 5679 |
| CPU・保存 | 4 | 19372 | 4 / 3784 | 2 / 3786 |
| 小規模翌春・計算 | 27 | 378 | 22 / 19 | 8 / 32 |
| 小規模翌春・保存 | 2 | 52 | 4 / 8 | 2 / 10 |

### 正本・更新経路と必要な履歴範囲

| 対象 | 今回確認した現在の経路・重複/複製 | 単純に除外できない理由 |
|---|---|---|
| contractLedger | ledger.recordsが正本。`viewsFor` はID/型/期間を全件照合し、record投影・給与行を生成。private frozen snapshotでは再利用済み | 現在雇用と将来契約に加え、終了後の保証残債・過去のID/解除合意重複・期間重複も必要。endSeasonフィルタは禁止 |
| annualSpending | 現在/将来予算へ集計する一方、全解決履歴の重複・受諾record照合を行う。既存proposal/record/resolution証明は子取引内で再利用済み | 古い受諾/取消ID、未解決留保、補償債務、未知フィールドを保全。mutable/cold入力の検証免除は不可 |
| annualTransactions | 更改/CPU/加入/春の共通審査。取引の全signature照合、現在・将来雇用と名簿を検査。future日付とfloorの雇用投影は既に日付単位で共用 | opaque legacy receiptも保持し、replay/ID拒否・FA原提示/精算の証跡を残す。現在年度の取引だけには限定できない |
| contractEconomy | 保存envelopeからtoAnnualState→共通審査→投影。人の提示/CPU/回答の既存snapshot/batchと公開mutable結果を使い分ける | envelope、台帳・名簿の整合、最終公開結果は別の責務。公開結果のfreeze/原文置換を導入しない |
| economyPersistence | 入力の制度検査後、ledgerを隔離snapshot化して既存validatorを実行。保存前・候補・readback・coldの検査が残る | 元worldとcandidate/公開後世代を同一視しない。CAS・保存後検証・競合/復旧の回数を削減しない |

## 単一候補と撤退判断

選んだ候補は `annualSpending.prepare` の受諾履歴と台帳の比較で、直前に正規化したローカル `accepted` を `proposalSignature(accepted)` で再正規化する1箇所を、`JSON.stringify(accepted)` にするもの。新cacheや履歴除外を要せず、既存全検証を通した値の重複計算だけを狙う。Viteの隔離overlayでのみ置換し、製品srcには適用していない。正確な試作は [rejected.patch](./rejected.patch)。

初回が15%を超えたため、既存手順どおり順序を反転して計3組まで確認した（before/trial、trial/before、before/trial）。各値はreducer＋保存ms。

| 組 | 基準 | 試作 | 短縮率 |
|---|---:|---:|---:|
| 1 | 3634.5 | 2996.2 | 17.6% |
| 2 | 2886.4 | 2838.6 | 1.7% |
| 3 | 3500.7 | 3139.0 | 10.3% |
| 中央値 | 3500.7 | 2996.2 | 14.4% |

全6標本で入力hashと全結果JSON hashが一致し、正式保存/cold load後の全world fingerprintも一致。計装では正規化workが計算6632→4740回、保存11356→7572回、cold load11356→7572回。保存の支出prepareは4回を維持したまま約130→108msの診断値で、**実際の重複処理削減は確認した**。

ただし、全体の範囲は基準2886–3635ms・試作2839–3139msと重なり、同じ変更でも2組目の差は48ms。prepareの約22ms減だけでは1組目の保存全体の約589ms差を説明できず、GC/JIT/ホスト変動を含む。CPUではこの正規化は既にsnapshot hitが多く、通常試合の入力では対象解決履歴が0件である。極めて単純な回数削減も評価したが、今回の主要負荷への確実な全体効果を示せないため、境界変更を製品に追加する価値は限定的と判断した。小さな中央値差だけを安定した改善とは扱わない。

最大RSSは基準897.6/889.5/923.5、試作898.6/912.7/911.3MiB。上限・標本分布が重なり、保持heapもsetup/事後検査を含むのでメモリ改善は主張しない。ここで試作の検証拡大を止め、他の製品改善対象を選び直していない。

## 保存の確認と未検証事項

- 正式CPU結果と更改の保存/再開は、既存全world fingerprintの一致で契約/取引/解決履歴を含めて確認。最終CPU診断では `contractEconomy` 全体のdeep equalityも成立した。保存前後のvalidator、公開元入力の不変性も検査した。試作と基準の結果hashは一致。
- 通常試合は正式commit/CAS/readback/adoptとcold fingerprint・`contractEconomy` deep equalityが成立。ただし回収JSONは元の打球DBを含まないため、打球flushは `{ok:false,scope:'head'}`。これを成功へ読み替えず、完全な歴代打球archiveの受入とはしない。以前のWorker診断の同制約も継承する。
- 小規模springは正式validatorと `contractEconomy` の保存前後deep equalityが成立したが、**全world fingerprintは不一致**。全12球団の継続選手の `proStartYear` / `birthDate` / `eligibility`、新人のcareer表示fieldが既存writer/loaderで正規化される。全差分はJSONの `roundtripDifferences` / `playerFieldDifferences` に保持し、正常な実セーブの年度境界保全や旧セーブ互換性の合格とはしない。計算範囲調査に限って使い、不完全な手作り正常fixtureで製品変更を受け入れない。
- 初回の診断実装でgit同期spawnのsandbox制約、overlay markerの過剰一致、打球flushの誤った成功仮定、spring全world一致仮定で中断した標本は、完了標本に混ぜていない。`excludedAttempts` を参照。これらに対して製品/既存テスト/assertion/timeout/retryは変更していない。
- 旧セーブ・競合・保存失敗/ack復旧・未解決FA/保証の新しい受入テストは、製品実装の見送りにより拡大しない。既存テストを削除/緩和せず必須CIを維持する。実3年rawの未回収、実機、native Worker/React、実storage耐久性、実3年25試合、5/10年、完全バックアップは未検証のまま。

## 再現・保持・レビュー

```sh
# 既存lockfileの依存をnpm ciで用意。artifactは上記IDから取得する。
python docs/validation/long-term-data-boundaries/recover-fixture.py CI847.zip "$EVIDENCE/final.json"
node scripts/benchmark-phase2a.mjs "$PWD" generate "$EVIDENCE/inputs"
CONTRACT_PROBE_WORLD="$EVIDENCE/inputs/cpu-result.json" node --expose-gc \
  docs/validation/contract-history-final/probe.mjs "$PWD" cpu \
  "$EVIDENCE/inputs/history-1.json" "$EVIDENCE/cpu-counts.json" --counts
node scripts/benchmark-phase2a.mjs "$PWD" generate-spring "$EVIDENCE/inputs/spring.json"
# OP: game (final.json), cpu (history-1.json), offer (cpu-result.json), spring (spring.json)
node --expose-gc docs/validation/contract-history-final/probe.mjs "$PWD" offer \
  "$EVIDENCE/inputs/cpu-result.json" "$EVIDENCE/heavy-offer-before.json"
node --expose-gc docs/validation/contract-history-final/probe.mjs "$PWD" offer \
  "$EVIDENCE/inputs/cpu-result.json" "$EVIDENCE/heavy-offer-trial.json" --trial
# 同一pairを順序反転して-2/-3へ保存。--countsは別実行。rejected.patchは適用しない。
# profile: 既存benchmark-phase2a.mjs cpuをnode --cpu-prof付きで別実行する。
python docs/validation/contract-history-final/summarize.py "$EVIDENCE" results.json
```

`EVIDENCE` は今回 `/workspace/contract-history-evidence/`。ZIP・大型world・profile・操作log・個別JSONは同ディレクトリにCloudディスク存続中のみ保持し、恒久バックアップではない。Gitには全完了標本の小集計、入力/source hash、probeと試作を保存。環境消失後は既存producerとextractorで再生成するが、artifact期限やproducer変更を跨ぐ入力同一性はhashで確認する。

製品境界は変更しないため、AGENTSに従い文書・診断の自己レビュー（差分/参照/数値/撤退基準）を行った。独立の製品設計/コードレビューは不適用、独立レビュー済みとはしない。ローカルの製品build/全テスト/E2Eの反復は不適用。最新PR HEADの必須CIとレビュー結果はPRのValidation欄を正本とし、既存mainや旧PRの成功を転記して合格扱いしない。

本工程の調査・採否記録を完了とし、追加の計画的性能改善は開始しない。Phase 2-Eの5年着手は開発者のPR確認・マージ判断後の別指示を待つ。自動マージは設定しない。
