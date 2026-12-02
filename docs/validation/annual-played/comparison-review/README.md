# PR #570 P2: 保存比較の網羅性

対象 `c25dd2db2abacdac329de724954fdb698a7dc09d`、同じ `feat/annual-played-validation` への追加修正。元HEADのCI #770全14成功を確認して着手。製品側の保存破損を発見したという指摘ではない。

## 成立条件と原因

旧signatureは球団情報をid/予算/勝敗/収支/選手へ絞り、players/farmを結合したため、人気度/監督・コーチ・編成設定/所属境界を見逃す。worldも選択したfieldのみで、seasonHistory/日程/All-Star/全詳細boxscore/news/mailbox等が欠けた。旧実装を同じ射影のまま検証moduleへ抽出し、14変更例中12例を見逃すことを確認（12 RED、正式契約/予算と既存opponent圧縮の3例は元から成功）。[REDログ](red.log)。保存データの破損そのものは今回確認していない。

## 比較契約

|分類|対象|処理/理由|
|---|---|---|
|完全一致|rootの全永続key。saveId/myId/年度/日程/gameDay/契約時計/phase、FA資格/市場/faYears/意思決定、seasonHistory全領域、farmCompetition/そのversion、battedBallReceipt等|新たな永続fieldも明示除外されなければ比較。契約・給与・保証・留保・正式予算・取引履歴はcontractEconomy全体|
|完全一致|teamの全field。人気/収支/経営条件/ownerTrust/manager/coach/scout/編成方針/打順/守備/rotation/負傷/条件/能力/FA等|team順序とidも比較。players/farmは別々に保持し、移動・順序・区分を検出。historyや市場snapshotへactive-player正規化を拡張しない|
|既存正規化後一致|全MATCH_HISTORY_FIELDS|matchHistoryForSaveを再利用。gameResultsMapとscheduleArchive内のoppTeamだけ既存identity圧縮。全12球団boxscores/compact結果・All-Star進行/結果・press・recentResults等は維持|
|既存正規化後一致|active/farm選手のrecentCareerLog/summary、stats内のsprayPoints/battedBallEvents|既存getRecentCareerLog/buildCareerLogSummary/normalizeCareerLogSummaryと保存上限40/80を再利用。完全careerLogは別generationへ。選手statsの他field・playoffStats等はそのまま比較|
|既存正規化後一致|saveRevision|既存sanitizeと同じ数値化/未指定0。永続進行カウンタなので除外しない|
|独立保存領域|完全career generation|既存prepareCareerData+retirementCareerEntriesによる保存前期待値とreadCareerGenerationを比較。期待hashを保存前に固定し、各境界のactual hashも証跡へ出力|
|比較不要|saveManifest/saveDataVersion/matchHistoryStored/rootBodyKey|世代UUID・輸送形式・hydration marker。新規発行ごとに変化し、ゲーム判断の正本ではない。削除するのは検証viewだけ|
|比較不要|一時UIのfocus/選択/画面cache、実行時間/RSS等|CLI worldへ入れていない。未知のworld永続fieldをcacheと推測して除外しない。計測はreport側に分離|

保存前後はnews/mailboxのtimestampも完全比較する。独立実行間だけは既存batchが生成するtype=game/interview/allstar、年度・日目を持つ記事の**表示用timestampのみ**を正規化したcontinuationHashを使う。順序/id/記事内容・read/resolved・mailbox全体・移籍履歴・契約/配達/ゲーム日時はそのまま。汎用のtimestamp再帰削除やゲームclock注入は行わない。

`fingerprintWorld`はcomponentごとに一度ずつdigestを計算し、root/各team field（players/farm別）を名前付きで集約する。strict/continuationで同じ巨大状態を再ハッシュせず、差のある記事componentだけ再利用/差替え。不一致は例 `cold-load mismatch:regular-12: teams[6].popularity` のように境界/球団/項目を示す。巨大worldの複製・全JSONのエラー用二重出力はしない。replayの期待fingerprintもreducerを呼ぶ前に固定し、in-placeの変更を隠さない。

## 互換性と検証範囲

変更はscriptsと回帰/文書のみ。製品保存API・正規化・contract schema1・DB5・公開OFF・legacyは無変更。検証証跡にはcomparisonVersion=2を明示する。旧version1のCLI checkpointを新比較と混在させず明示拒否し、ゲームセーブを移行しない。旧検証checkpointは元HEADのCLIで利用可能。

親ディレクトリの5seed集計/summary.json/resume-evidence.jsonは旧comparison version1の記録として保持する。新比較で再実行するのは20261129の通し実行とregular-12停止→別Nodeプロセス再開だけ。新5seed検証とは主張しない。製品ロジック/集計ロジックは変更しない。

```sh
npx vitest run scripts/annual-played/worldComparison.test.js scripts/annual-played/path.test.js scripts/annual-played/checkpoint.test.js --maxWorkers=2 --minWorkers=2
node scripts/validate-annual-played.mjs --seed 20261129 --out /tmp/annual-signature/direct
node scripts/validate-annual-played.mjs --seed 20261129 --out /tmp/annual-signature/resumed --stop-after regular-12
node scripts/validate-annual-played.mjs --seed 20261129 --out /tmp/annual-signature/resumed --resume /tmp/annual-signature/resumed/20261129.checkpoint.json
```

最終実測・対応境界・球歴/replayは下記証跡、独立レビューは親のindependent-review.md、最新HEAD CIはPR本文を正本とする。通常annual Worker/春/市場競争/G・GS/表彰producer/財務balance等の残工程は元報告どおりで、今回の修正へ拡大しない。

## 新比較での実測結果

[comparisonVersion=2の証跡](evidence.json)。代表seed20261129の通し/regular-12別プロセス再開は**19/19境界のcontinuationHashと19/19の独立球歴hashが一致**。保存cold照合は通し19回・再開20回（importを含む）すべて成功。年度末5commandのreplay不変も両経路で成功。保存では表示timestampもstrict一致し、独立実行間の既知記事時刻差だけを上記の明示policyで分けた。

両経路とも一軍858・二軍858（未実施0）・PS20、All-Star実行、年収支/翌年度予算/引退/成長・要求/posting/CPU整理まで到達、市場27。さらに各stageの全集計とfinal reportをcanonical SHA-256で旧c25dd2db原本と照合して一致し、製品/集計結果への影響がないことを確認。旧5seedの再実行はしていない。

再集計:

```sh
python3 scripts/annual-played/compare-runs.py \
  --direct /tmp/annual-signature/direct/20261129.json \
  --resumed /tmp/annual-signature/resumed/20261129.json \
  --baseline /tmp/annual-final/20261129.json \
  --output docs/validation/annual-played/comparison-review/evidence.json
```

回帰は比較module26件＋既存実round保存/継続への追加assert＋checkpointで計28件成功。保持される選手成績/負傷/資格/summary、history/faPoolへの誤った切詰、archived boxscore、未知の永続fieldも確認した。新規skip・timeout/retry変更・CI変更なし。製品sourceへの追加差分なし。

比較計算の計測: 通しの対応19境界について、保存前期待＋load後actualのfingerprint計算合計18.50秒、中央値0.937秒/組、最大1.600秒/組。554〜566componentを一度ずつ処理し、通し全体146.15秒（Vite/module読込後）だった。replay時の比較はこの小計とは別。直列化前RSSは約1,956MiB、旧記録約1,965MiBと同程度だったが、実行時の資源競合が異なるため速度改善や厳密な性能比較とは主張しない。再開後の実行時間132.73秒は停止前プロセスを含まない。全体JSONの無条件deep cloneやload後fingerprintの重複計算は追加していない。
