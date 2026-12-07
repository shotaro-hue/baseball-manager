# Phase 1-D 第1分割 — Worker識別・旧制度迂回防止

基準: #575 merged、最新main `c7bb7da75b50277d3eecef7f1b85710b794a2f26`。2026-12-07開始時open PR 0件。AGENTS、CONTRIBUTING、ROADMAP、SPEC、TEST_STRATEGY、A1計画、annual-playedとphase1c-annual-spring（career-review-fix含む）を現行コードと照合した。

**Phase 1-D全体は未完了。** この分割はWorkerの識別と安全停止を先に完成させる。新年度の通常試合を実行できる成果ではない。一般annual公開OFF、schema1/DB5、legacyと既存のannual正式保存・復旧審査を維持する。ユーザーの分割許可に従い、未接続の正式候補producerをlegacy候補として採用する危険を閉じる。後続は通常試合を実際に保存・再開できる統合を優先し、識別基盤の細分化を続けない。

## 現状の棚卸し

| 経路 | 既存処理・問題 | この分割後 / 残作業 |
|---|---|---|
| 自動試合 | useSeasonFlow→singleDay Worker。snapshotに契約制度なし、singleDayは旧財務/CPU取引 | legacyはversion付きで維持。annualは開始前に案内して拒否 |
| 戦術 / 旧auto callback | Hook内でregularGameUpdates、CPU試合/取引/履歴、同期applyProgressCandidate | annualは結果処理前に拒否。共通の正式結果producerと保存後採用が必要 |
| 単日コア | mode未照合、regularGameUpdatesでeconomyModeの既定legacy、executeCpuTrade | 実名簿annualで問題を再現。処理前に制度審査・annual拒否。旧取引自体はlegacyに維持 |
| まとめ / シーズン一括 | seasonBatchCoreはannualで旧FA/CPUトレード停止、収入はclubFinanceに保持 | rawコアは検証CLI用に維持。通常annual Workerは拒否。日次due/正式CPU取引/正式候補が必要 |
| Worker transport | taskIdのみ。PROGRESS/ARCHIVE_CHUNK/DONE/CANCEL/ERROR | version、task、mode、saveId、epoch、baseRevision、session、年度、開始round、球団を全応答で照合。未知/不一致はchunk受領前に拒否 |
| All-Star | 単日・Hookは専用画面、batchは内部実行。144/145は7月特別日程 | annual通常入口は拒否。実暦clockと公式戦の位置を独立に処理するproducerが必要 |
| postseason | 旧通常最終試合のdated planを保存。annual-played CLIはPS完了まで同一候補化 | legacy既存保存・順位テスト維持。annualの試合途中clockと正式postseason引渡しは未接続 |
| 人の更改/獲得/トレード | renewalDecisions/acquisitionDecisions/humanTrade→annualTransactions→commitEconomyOperation | 既存を変更せず。進行中due呼出/判断待ち停止は後続 |
| CPUトレード | cpuTradeExecutionは旧applyTradeTransactionと名簿直接変更 | annualから再接続しない。既存generateCpuCpuTrade評価・頻度を再利用して正式trade審査へ渡す必要 |
| 期中引退・試合不能 | 旧単日引退告知と正式annual予約は別。rosterAutomationは再配置、不能時はthrow | annualで旧告知へ入らない。A1の不戦/双方不成立/PS休養tickは後続 |
| 保存・採用 | applyProgressCandidateはlegacyのみ。annualはcommitEconomyOperation/CAS→publish→adopt→ack/recover | 変更・緩和なし。Worker計算を既存annual barrierに接続するまで拒否 |
| CLI | annual-played/path.playChunkでclock/cycle/revisionとPSを後付け | そのまま通常候補に流用しない。製品の共通producer完成後にCLI側の組立を置換する |

## 正本・処理順・保存単位の設計

worldの所属/契約台帳/年度承認が正本。勝敗・個人成績・clubFinance・一二軍・履歴は同一候補へ反映する。Workerは候補計算のみを行い、rootを書かない。transportのversionはセーブschemaとは独立で永続化しない。

現行legacyの候補採用と保存単位は変更しない。annualは未接続のため保存単位を実装済みとしない。次のproducerは、正式開始receiptと現在world/開始位置を検査→現在時計のdue→合法な再配置→当日全試合/一二軍/正式収支→全試合後の正式CPU取引→次の実日付とdue（8/1で更改回答を消さない）→All-Star/PSの境界→結果/履歴を統合→既存全world審査→一revision候補、の順を共通化する。人の未判断は保持して停止する。ゲーム数を実暦日としない。

まとめはイベント/判断境界までを候補の確定単位とし、毎試合の全world保存を前提にしない。必要な日付ごとのdueは飛ばさない。既存commitEconomyOperationのbarrierを計算開始から保持し、base/session/progressの再検査後、commitEconomyCandidateで保存成功→採用→ack、失敗は既存root、publish後採用失敗はrecover。乱数・取引IDは既存economyRandomのscoped contextに固定し、同じ失敗候補の再試行を再抽選しない。未実装であり、今回この設計の受入完了とはしない。

## 実装した境界

`seasonProgressProtocol`で共通検査。Hookが送信したidentityとWorkerの受信snapshotを照合し、全応答でも同じidentityを要求する。legacyにannual engineを注入/未知schema/annual必須engine欠落は既存contractEconomyModeで拒否し、legacyへのfallbackを追加しない。Hookは開始時に制度を確認し、annualを巨大snapshotとしてWorkerへ転送しない。

Hookは現在progress tokenとsessionも再照合する。最初のDONE/CANCEL/ERRORでtransportをsettleし、seal待機中を含め遅着chunk/二重DONEを受け付けない。保存・正式receiptのvalidatorは既存のまま。旧buildからのversionなし応答も拒否する。cancel messageにも同じidentityが必要。

Worker本体の同期コアが実行中はメッセージループに戻らず、CANCELだけで途中停止できない点は残る。unmountは既存terminate、stale/load時は既存progress fenceで結果を破棄する。協調yield/中断ボタン/annual計算中のbarrier・復旧UIを完成扱いしない。

## 検証

修正前: singleDayEconomyBoundaryの4/4失敗。実名簿annualが旧単日処理を完了し、未知/不足engineも制度チェック前に成績検査へ到達した。修正後は試合/収支/取引/履歴生成前に拒否する。

- 新規: protocol 23件、実Worker handler 9件、Hook 11件、単日制度境界4件。実12球団生成と既存実名簿セーブfixtureを使用。単日/まとめの実計算、全応答のidentity、不一致10項目、engine不足、旧protocol、二重/遅延/キャンセル/ロード、元world不変を検査。
- 関連: 保存/順位/receipt 6ファイル30件、単日/まとめ/CPU取引/一二軍/既存期中処理等8ファイル57件（新規との重複あり）。既存テストの削除・期待値緩和・skip追加なし。既存Mock応答に新protocol echoだけを追加した。
- Browser/性能は下記、独立レビューは[review.md](review.md)。最終HEADの必須14 CIは[PR #576](https://github.com/shotaro-hue/baseball-manager/pull/576)の本文とChecksを正本とする。未実行を合格としない。

```sh
npx vitest run src/workers/__tests__/seasonProgressProtocol.test.js src/workers/__tests__/seasonBatchWorker.protocol.test.js src/workers/__tests__/singleDayEconomyBoundary.test.js src/hooks/useSeasonFlow.protocol.test.js --maxWorkers=2 --minWorkers=2
npm run test:e2e -- progression.smoke.spec.js --grep 'annual progress boundary' --workers=1 --retries=0
```

## 残要件・受入の限界

通常annualの全試合生成経路の正式候補化、日次時計/due、8/1、正式CPUトレード/人の提案、不可避の編成不能/PS休養、All-Star、postseason、CAS保存と復旧、正式翌春から合法なGM判断で編成を整えた実試合/別process再開、annualの性能/RSS/IDB・UI応答性は未完成。14人の#575自球団を健全な開幕証拠へ流用しない。本分割では新年度試合を実行しないため、能力/給与/予算/枠/契約の直接補正も補強代行も行わない。実iPhone、Phase 1-Fの年間通し、複数年運営も未検証。

既存raw証跡は削除しない。今回のローカルログ・ブラウザtraceは `/tmp/phase1d-*.log` とworkspaceの `test-results/`・`playwright-report/`（Cloudタスクの一時ディスク存続期間のみ）。上記コマンドで再生成可能。CIのrawはActions artifact（既存14日保持）。Gitには小型の結果と代表画像のみを格納する。

## Browser / Node性能の結果

Chromiumの360/390/1440pxで3/3成功（21.5秒）。専用fixtureは正式saveGame→loadGame→hydrateSavedWorldと実useGameState/useSeasonFlow/HubShellを使う。単日/まとめボタンで拒否理由を表示し、警告の左右はviewport内、正式セーブの年度/日程/全contractEconomy不変。代表画像は [browser/](browser/)。一般Appではannualの再開自体をOFFゲートで拒否するため、その画面を迂回して製品版を公開した検証ではない。初回E2EはAppゲートで3/3失敗し、専用ハーネスへ修正した。ゲートは変更しない。WebKitはローカルのシステムライブラリ不足があり、CI実行結果を別途記載する。

`NODE_ENV=production node scripts/benchmark-season-worker.mjs /tmp/phase1d-worker` は実Worker handlerをNode worker_threads + Vite SSRで実行する。初年度実名簿legacy fixtureの単日/5試合まとめ、実名簿annualの拒否を計測。入力不変を照合し、試合数やrootを操作して正常化しない。乱数固定/スコア同値比較、正式翌年初戦、annual保存性能の証明ではない。初回1sampleのみで改善/劣化の因果は断定しない。[raw小型値](performance.json)。

| 経路 | snapshot / protocol | postMessage同期 | 最初の進捗まで | handler実行 | 往復終了 |
|---|---:|---:|---:|---:|---:|
| legacy単日 | 2,842,390 / 197 B | 91.5ms | 294.7ms | 536.0ms | 695.0ms |
| legacy5試合 | 2,842,390 / 193 B | 20.1ms | 89.6ms | 546.4ms | 628.0ms |
| annual拒否 | 10,745,817 / 223 B | 35.8ms | なし | 34.6ms | 118.9ms |

値はNode v24.22.3、warm handler読込後。最初の進捗には転送/デシリアライズと初期準備を含み、純粋な転送時間ではない。最大RSSはNode **process全体の累積high-water**（単日1,001,360 / まとめ1,017,584 / annual拒否1,069,752 KiB）で、worker専有メモリやブラウザ/iPhone値ではない。annualの10.7MBを送るのは拒否境界を測るこの任意CLIだけで、製品Hookは送信前に拒否する。protocol自体は200B前後で、全world/契約/履歴の追加コピーはしない。Nodeの初期転送・進行以外の保存時間/root/IDB論理量、CPU正式審査時間、実機UI応答性は本分割では未計測。

再生成CLIはソースと同じrootで実行する。今回の性能rawは `/tmp/phase1d-worker/performance.json`（Cloudタスクの一時ディスク存続期間のみ）。ブラウザ画像はGitにも保持する。今回のWebKit対象名は既存mobile grepの `E1 new game` に合わせ、CI設定の変更なしで既存progression smokeに収集する。
