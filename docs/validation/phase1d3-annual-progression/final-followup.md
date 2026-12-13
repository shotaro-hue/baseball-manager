# PR #580 最終対応 — A / E

作業開始時: main `667290f53a9f8e06a488c66777827eb45aa56783`、PR HEAD / 外部レビュー済みHEAD `436a935bedd6141b98cfc66fa0f76ebc157733ef`。レビュー後の差分なし。AGENTS / ROADMAP / SPEC、1-D-3の既存検証記録、関連A1計画と現行の試合・順位・収支・保存審査を照合した。B〜Dの外部確認は再利用し、新たな具体的な問題のない範囲を再設計しない。

## A — 2026-12-13承認済み仕様（実装・検証中）

依頼に従って現行の順位・消化数・財務・保存審査を調査し仕様案を提示。ユーザーの「承認する」を受けて実装開始。全検証・CI・Eが完了するまでDraftを維持する。

| 合法修復後の状態 | 公式結果 | 日程消化 | 順位への算入 |
| --- | --- | --- | --- |
| 両球団可能 | 通常開催 | 両側+1 | 現行どおり |
| ホームのみ不能 | ホーム0–9 | 両側+1 | ホーム敗/ビジター勝、得失点0/9 |
| ビジターのみ不能 | ホーム9–0 | 両側+1 | ホーム勝/ビジター敗、得失点9/0 |
| 双方不能 | 双方不成立、スコア「—」 | 両側+1 | 勝/敗/引分/得失点は増やさない |

勝率は現行の勝/(勝+敗)、既存リーグ別同率判定順を維持。不戦勝敗は直接対決・リーグ内成績にも算入し、双方不成立は除外。双方不成立を引分や0–0で偽装しない。

未開催では個人成績・打球・責任投手・試合疲労・試合由来の人気変動を生成しない。入場/飲食/物販収入と対応する変動費は0。スポンサー/放映/会費は現行の年額契約配賦を維持し、固定費・給与等の既存債務を免除しない。選手・能力・契約・資金の補填はしない。二軍、日次の契約回答・回復は現行進行の責務で一度だけ処理する。

### 現行との接続方針

- `seasonBatchCore`の既存合法編成修復後、`prepareTeamForGame`の構造化検証で両球団を判定。通常の例外やsimulator内部エラーをcatchして不戦へ変換しない。人/CPU、CPU対CPUの結果は同じ結果更新処理を使用する。
- `seasonProgress`は現在、勝+敗+引分を日程消化としている。双方不成立数を任意追加・未記録は0として区別し、開始位置/143日程/PS入口・翌春reset・表示を一貫して扱う。スコア・理由・結果種別を既存の両球団結果mapへ保存し、別の永続正本は作らない。
- `standings`は現在、数値スコアから引分も推定している。明示結果種別を検査し、双方不成立を勝敗/直接対決から除外しつつ履歴完全性と消化数を照合する。不戦9点はチーム得失点のみで、個人成績と切り離す。
- `regularGameUpdates` / `clubFinance`に未開催の狭い分岐を設け、通常開催の処理順・需要見積りを維持。`postedRounds`は固定額の配賦済み日程として一度記録する。未開催を実観客/興行の開催数と誤表示しない。
- `annualGameProgress`候補審査と`annualGameEvidence`保存再開審査の、全試合数値スコア・勝敗和・通常興行収入という現行前提を結果種別ごとに検査する。既存Worker、chunk/seal、CAS、保存後採用、復旧経路を再利用する。
- 正常開催、片側/双方不能、修復可能、システム例外、単日/まとめ、最終143日程→PS、未開催収支/個人成績不変、保存/cold/次操作、改変拒否を対で検証。既存116進行E2E・18annual E2E、Chromium/WebKitとCI期限は維持する。

schemaVersion 1 / DB5、旧annual/legacyの未記録値、一般annual公開OFFを維持する。承認後に必要な任意フィールドだけを追加し、旧未記録値は0として扱う。

## E — 健全な翌年度初戦

前回の一時checkpointは今回の新環境に存在しない。既存`validate-phase1d3.mjs`で実名簿seed20261129から正式PS・オフ開始・引退/成長までのlossless checkpointを再生成する。B〜Dの異常系・140保存境界の全検証を再実行するものではない。

`PHASE1D3_HEALTHY_OPENING=1`は検証専用の明示GM方針。既存複数年選手と守備位置別の層を確保した支配下50人を維持し、要求年俸で1年更改を提示する。返答は既存市場ターンで処理し、翌年雇用がない選手だけ正式満了。既存ドラフト/新人契約判断・春builderを使用する。自球団・CPUに直接の人数/契約/資金補正は行わない。製品の自動GM機能にはしない。

全12球団の編成/両DHモード/雇用台帳、過年度PS計画/日本一/個人成績を照合し、共通annual producer→正式CAS→cold loadで2027年初戦・次戦を検証する。未実行・失敗は成功と記載しない。実行結果は完了後に追記する。

```sh
NODE_ENV=production PHASE1D3_STOP_AFTER=demands node --max-old-space-size=4096 scripts/validate-phase1d3.mjs /tmp/phase1d3-healthy-opening --lifecycle
NODE_ENV=production PHASE1D3_HEALTHY_OPENING=1 PHASE1D3_RESUME_STORAGE=/tmp/phase1d3-healthy-opening/checkpoint.bin node --max-old-space-size=4096 scripts/validate-phase1d3.mjs /tmp/phase1d3-healthy-opening --lifecycle
```

### checkpoint再生成結果

- 初回 `/tmp/phase1d3-healthy-opening` は第143戦後の完全archive読込で `archive_missing_or_corrupt`。直前にIndexedDB openの10秒timeoutがあり、成功に数えない。SSRで`adopt()`の非同期投影開始直後に次の11round同期計算へ入る検証側の待機不足を確認。既存`flushBattedBallReceipts`をawaitし、完了失敗をassertするよう修正した。製品コード・DB期限・coverageは変更しない。
- 再生成 `/tmp/phase1d3-healthy-opening-v2` は全143日程・PS・正式オフ開始・引退/成長を通過。595.89秒、maxRSS 2,495,404KiB。完全archive traversalは15,655レコード/49,077イベント、coverageは元の`legacy_unverified`を維持。revision23の正式cold checkpointは52,499,830bytes、全5storeを含む（打球15,655、集計503、meta1、career0、chunks221）。`post-growth-checkpoint.bin`として起点を保全した。
- Eのhealthyモードでは契約だけの操作も全CAS・publish後の厳密hydrate/readback・正本/試合履歴/careerEntries比較を維持する。独立process再開、春、年度開始、各試合では明示cold loadも行う。同じ候補・coldのarchive receiptが直前正本と完全一致することを追加assertし、変わらない過去全打球のinflateだけを春/年度開始/各試合と最終検査へ集約する。通常モードは従来どおり。独立レビューはこの集約を不適切な検証緩和ではないと判断した。
- raw/log/checkpointは上記`/tmp`内（当Cloud環境の一時ディスク存続期間）。JSON単体を別DBへ移したセーブを正式checkpointとして使用しない。

## PS上限の後続課題

12/1以降の安全停止を今回の対応済み仕様として維持する。上限到達時の最終的な開催/不成立ルールは後続仕様課題。PS不戦勝やオフ開始日の変更を承認なく導入しない。

## Aの追加検証（途中結果）

- 既存の関連66件（通常annual8、日程進行22、財務36）成功。元の通常不能3ケースは承認済み仕様に合わせて強化し、人/CPU/双方の不成立結果・消化数・財務・個人成績・元world保持を確認する。CPU対CPU、単日/まとめ、修復可能、simulator例外、最終不成立→PS、改変拒否を追加。初回の2失敗は合法降格後に一軍だけを見るfixtureの参照ミスで、所属全体から同一IDを検査する修正後に対象2件成功。
- 独立レビューで不戦後のstreak残留による次戦人気の誤計算、展開DashboardのNC敗戦算入、AS境界の未開催画面のASボタン脱落を検出し修正。候補側のstreak再構築も一致させた。新しい表示3件とstreak3件の回帰を追加。表示1件の初回失敗は既存英語表示を日本語と仮定したassertion誤りで、実際の`Recent 0-0`を検査して成功。
- 不成立を捏造した候補は初日の同じ合法修復/prepareと照合する。未開催スコア/理由は既存receiptのoptional checksumへ結び、両球団の対戦ID・勝敗区分・消化数・未開催財務日程も検査する。通常/旧receiptでは新proofを追加しない。
- 既存annual E2E18件の本体を維持し、Chromium/WebKit×360/390/1440pxの新未開催保存・cold・続行6件を追加。ローカルは新ケースだけのfixtureを生成し、全143日程の重複生成を避ける。ブラウザ実行結果・最終HEAD/CIは未確定。追加6件は別必須matrixジョブに置き、旧18件の30分内の余裕と既存16チェックを維持する。新ジョブも既存集約ゲートの必須条件となり、合計17チェックを最終確認する。

### 再開時のローカル検証

- 最新差分の関連4ファイル30件が全成功（annualUnavailableBoundary 12、regularGameUpdates.finance 11、未開催UI 3、検証比較保護4）。ログ: /tmp/phase1d3-a-final-targets.log。
- 関連PS engine/calendar/Workerテストは成功。Hookの重い2ケースはローカルで10秒を超え、後続setupにも影響した。選択した同一ケースはレビュー済みHEAD/今回差分とも成功するが約13秒を観測した。全Hook成功とは記載せず、既存期限を維持してCIで確認する。
- 新未開催ブラウザケースのローカル実行では単日NC/不戦結果・正式保存を確認したが、5日程まとめのCAS採用後、打球archive flush待ちで30秒の画面待ちを超える場合がある。初期fixtureの誤った結果推定を訂正し、双方不能と自球団のみ不能を明示したfixtureで、2日目も未開催・3日目に実開催復帰するassertionを追加した。成功扱いにはしない。
- 新6件の全体ケース枠は6日程/複数coldを含む180秒（既存18件の90/120秒、各進行30秒、retry0は維持）。新しい必須ジョブを分け、旧ジョブの30分枠へ追加負荷を入れない。Unit25分・全E2Eジョブ30分を維持する。
- この具体的なローカル期限超過の比較のため、E継続と並行してDraftブランチでCIを実行する。最終HEADは別途全必須CIと照合する。
