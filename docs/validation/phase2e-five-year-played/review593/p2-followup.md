# PR #593 P2再レビュー対応・次工程判断

開始時の最新mainは `5a90270c7d952dc18eab1172c68f1797ff23512f`、PR HEAD/レビュー基準は `05e8a6e21860e37e9f860015f3eb4efda9dbcdd9`。AGENTS・ROADMAP・ARCHITECTUREと既存調査を確認した。実装は検証runnerのP2修正に限定する。製品src・保存形式・schema1/DB5・一般annual公開OFF・既存CI/assertion/timeout/retryは不変。

## P2-1: 正常終了と未知終了の区別

旧 `restoreCheckpoint` は保存snapshot後にcontextを閉じ、空ページで全5store/LSを照合して再び閉じた後、copy/次launch前に資源・STOP確認を行う。その区間でSTOPになるとfinallyが閉じたページへ保存完了確認を要求し、read-failed→HOLDとなった。

`validationContext`にcontextごとの終了状態を記録する。新しい既知結果/検証済snapshot、queue idle、非busy等の既存settlement確認後、明示closeが正常完了した場合だけ`closed-verified`とする。チェックポイントの空ページはアプリをmountせず、完了した全store/LS読取証明の後に閉じる。この正常終了済み状態でSTOPされた場合はページを再読せず、小さな停止証跡を残す。STOP解除や新しいGM操作は行わない。

予期しないclose、確認中のclose、close失敗、次のlaunch開始は確認を失効させる。STOPによるadmission拒否はlaunch開始より前なので直前の正常終了確認を維持する。未確認終了はHOLD、開いている未確定contextは従来のread-only drainとlock保持を維持する。終了時は確認付きcloseを証跡/report書込のawaitより先に完了し、途中の異常closeを正常終了と混同しない。

## P2-2: report未保存時の証跡保護

旧試行番号は`report.attempts.length+1`から計算し、report保存前のSTOP/クラッシュ後に再利用された。runnerは同名で上書きされ、画像・STOP等も衝突し得た。

試行開始時にUUIDの専用directoryを排他的に作り、`attempt.json`と`runner.mjs`を`wx`で保存してからreportへ登録する。reportが保存されなくてもこのdirectoryから試行を追跡できる。runner/画像/STOP/保持用HOLD/errorは同directoryに置き、画像とSTOPは試行内でも連番とする。操作JSONL・観測/失敗記録・export world・checkpoint/restore copy・archive保護入力/解決済HOLDにもUUIDを用いる。archive保護入力は既存helperの直接child制約に従いout直下へ境界別に`wx`保存する。旧番号付き証跡は変更・移動しない。

`HOLD.json`は親controller共通の現行制御markerとして残し、試行内に元HOLDを別保存する。既存markerを上書きせず、自試行で排他作成できたmarkerだけを解決済み名へ移す。error証跡の書込失敗で元errorを失わない。`report.json`/`progress.json`は従来の可変indexであり、試行の唯一の識別元とはしない。観測JSONは当該試行内の観測中snapshotとして更新するが、別試行のファイルには触れない。

## 再現・回帰・レビュー

- `browserRunnerLifecycle.test.js`は実runnerの終了関数と試行予約部分をVMで実行し、閉ページ/保存先を隔離する。修正前ソースに同じテストを適用して、正常close後STOPの不要HOLD、未保存reportによるrunner上書きの**2件RED**を確認。未知closeのHOLD例は旧版でも成功。修正版は3件GREEN。テスト用のイベント境界であり、実r566の保存受入とは区別する。
- `validationContext.test.js`は正常終了、未知終了、確認拒否、close失敗、確認中close、再launch失効を確認する。独立レビューで見つかった「確認待ち中にcloseしても古いsafe応答を採用する」経路を追加修正し、await後に同一context/openを再確認する回帰を追加した。
- `attemptEvidence.test.js`はreportを更新せず同じ番号で再試行し、旧runner・操作/STOP/HOLD/error/画像/任意証跡のbyte不変を確認する。
- 最終関連回帰は8ファイル83件成功。`continuation.test.js`の3件にはPython general/renewal/admission全60件を含む。archive既存9件も成功。初回sandbox内の子Node spawnSync/socket EPERMは環境制限として記録し、同一コマンド・同一制限を子process/socket実行可能な条件で通過した。テスト準備中のVM注入不足は修正後、上記の挙動REDを確認している。
- 独立担当がrunner/helper/消費側をレビューし、確認await中close・固定archive保護入力上書きを指摘。修正後4ファイル27件を独立実行し、追加の確定P2以上なし。元error保持/自分のHOLDだけの解決も再確認。横断方針も別担当がソース照合し、summaryと年度別の意味的一致の全面監査は未実装である点を追記した。製品src差分ゼロ、最新HEADの必須CIはPR本文を正本とし、旧CI880の成功を新HEADへ転記しない。

```sh
# 既存lockfileでnpm ci後。子Node/socket実行可能な環境を使用。
npx vitest run scripts/annual-played/browserRunnerLifecycle.test.js \
  scripts/annual-played/validationContext.test.js scripts/annual-played/attemptEvidence.test.js \
  scripts/annual-played/operationGate.test.js scripts/annual-played/checkpoint.test.js \
  scripts/annual-played/browserResources.test.js scripts/annual-played/renewalReadback.test.js \
  scripts/annual-played/continuation.test.js
python3 -m unittest discover -s docs/validation/phase2e-five-year-played -p test_archive_evidence.py
# 修正前の挙動RED（同じテスト・期待値）：
git show 05e8a6e:scripts/validate-phase1f-browser.mjs > "$EVIDENCE/runner-before-p2.mjs"
VALIDATION_RUNNER_SOURCE="$EVIDENCE/runner-before-p2.mjs" \
  npx vitest run scripts/annual-played/browserRunnerLifecycle.test.js
```

今回の旧runner抽出は `/workspace/scratch/runner-before-p2.mjs`、テスト出力は当チャットの実行記録。元のr566/大型証跡はこの新Cloudには存在せず、原本を開く/複製/監査/進行する操作は実施していない。Gitに残した回帰・ソースから再現可能だが、元Cloudの永続保全完了を意味しない。

## 長期管理・次工程

[横断分類・通算/球歴方針・候補比較・実装/受入/撤退条件](../../long-term-data-boundaries/review593-policy.md)を参照。年度別を基礎記録、summaryを従属投影として扱い、新しい独立通算正本を増やさない。最有力の製品候補は**一つの同期区間の既存private不変snapshotに限る検査・投影再利用**であり、保存/CAS/readback検査の省略や不採用patchの再実装ではない。現時点の効果は未評価、開発者の着手承認前に製品へ導入しない。

優先判断は永続退避/元環境の容量成立と、限定性能改善着手の可否。career個人索引・通算投影拡張・確定契約参照閉包・過年度試合詳細の全履歴保全は別承認とする。正式r566のSTOP・提示留保57件・必須7/15境界・5年未完了を維持し、5/10年の新規実行、正式運営再開、マージ/自動マージは行わない。

## 追加依頼: HOLDの重複証跡抑制・原本回収可否

2027-01-01の追加依頼では、HOLD中の10秒ごとの同状態pollが新しい`stop-N.json`を無制限に生成する経路を修正した。`stopEvidence`は初回、意味のある状態変化、明示的な最終結果を排他保存し、同状態の再観測では新規ファイルを作らない。比較から除くのは`settlement.lastSample.sampledAt`だけで、safe/reason、busy/queue/result/statuses、error、contextClosed、未知fieldの変化は記録する。初回/変化時の完全な観測値と時刻はそのまま保持し、既存証跡は削除・置換しない。書込失敗時は同じ専用pathを再試行し、失敗pollごとの新規path生成も防ぐ。書込失敗通知も同path/同errorでは初回だけにし、errorの変化は通知する。最終結果は別の専用pathで書込・失敗通知を必ず試みるため、ENOSPC等で同一警告がcontrollerの追記logへ無制限に増える経路も抑える。

安全性の判定、read-only drain、HOLD、排他lock、10秒pollと既存期限は変えない。未確認のcontext終了ではunsafeの最終理由を記録する。正常に保存確認・closeした最終結果と、未知のまま終了した最終結果を区別し、元errorも維持する。正常終了時の明示最終記録は、直前の変化記録と内容が同じでも残す。

実runnerの終了関数を100回同状態HOLDで実行する回帰は修正前に101ファイルでRED、修正版は初回/安全状態変化/最終の3ファイルでGREEN。新helper12件では1万回の同状態poll、各state/未知field変化、正常結果、書込失敗/throwを検証した。初回の関連9ファイル96件（Python general/renewal/admission全60件を含む）と既存archive9件が成功。独立レビューで書込失敗時のstderr反復を再現し、実runnerで102回のstop書込試行に対し、旧103警告から初回/error変化/状態変化/最終/既存HOLDの5警告へ抑える回帰を追加した。修正後は影響5ファイル41件を作者・独立担当がそれぞれ成功確認し、追加の確定P2以上なし。無変更の残る4ファイル56件は同workspaceの先行成功結果を再利用する（関連対象は計97件、修正後に全9ファイルを再実行したという意味ではない）。テスト・assertion・timeout/retry・CI設定は変更していない。最新HEADの必須CIはPR本文に記録する。

[回収可否の確認記録](./recovery-availability.json): このタスクの`/workspace/phase2e`と`/workspace/phase2d`は不在、`library-files`と`shared/downloads`に原本はない。接続Space・アクセス可能Pageをcursor終端まで確認し、関連Page/リンクファイルも見つからなかった。CI880/881の取得可能artifact各18個はE2E reportで、CIのupload対象は`playwright-report/`と`test-results/`であり、手動5年運営の正式profile/元rawは含める設定ではない。Gitにあるr566の3,972B fixtureはexpected/readback/hashを持つ小さな証明であり、LS＋DB5全5store・各世代・全打球/archiveを持つ原本セーブではない。

**原r566と元の大型証跡は、今回確認できたローカル/接続元からは回収できず、外部永続保全も未成立。** 原Cloud自体の消失までは断定しない。新規セーブ・CI fixtureで代替したことにはせず、正式5/10年運営を実行しない。旧原本の現在位置/アクセスと永続受入先が得られた時に、既存の全内容/metadata/全世代の取得照合手順へ戻る。このCloud内にあるCI881 ZIP・要約とGitの小資料は保持するが、元r566の保全完了とは扱わない。

PR #593のマージ判断では、検証runnerのP2/重複証跡抑制の回帰・独立レビューと、最新HEADの必須CI成功を確認する必要がある。CI881の会見5秒失敗/年間正式進行中断・集約失敗は未達のまま保持し、別PRの製品性能改善の結果を根拠なくこのHEADの合格に転記しない。必要な製品改善の取り込み方と再検証は開発者が判断する。原本回収・永続保全と容量成立は正式運営再開の別条件であり、runner修正のマージだけでは再開を許可しない。
