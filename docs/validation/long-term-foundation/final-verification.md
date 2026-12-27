# PR #587 最終検証・マージ判断資料

2026-12-26。対象製品HEADは `284b7236a6fc0c5318cf9706a6d591c37ed2214b`、mainは `30345e27204f532b302609e790faf4be094243ff`。

## 今回の例外と対象

開発者指示により、会見回答5秒以内の性能目標だけは今回未達を許容する。既存cleanup/checksum改善を維持し、追加性能改善と大規模リファクタリングは停止。年間進行・長期安定性の開発を優先する。既存テスト・assertion・timeout・retry・CI設定に変更はない。5秒失敗と集約ゲート失敗を成功に変更しない。

会見5秒問題はROADMAPの既知課題として維持し、一般公開前の実iPhone Safari等で再評価する。自動WebKitは実機受入ではない。一般annual公開OFF・保存互換性・保存安全性・データ完全性・Phase 3ゲートを維持する。

今回の実行は会見後の代表診断とCI848のmatch-historyジョブ1件の再実行だけ。3/5/10年連続運営・全体CI再実行・#586統合・マージ・自動マージは行っていない。

文書更新だけで全体CIを起動しないため、本資料・診断script・ROADMAP更新を `docs/pr587-final-verification` へ保全し、PR #587の製品HEADを動かさない。過去の不採用案は[構造調査記録](https://github.com/shotaro-hue/baseball-manager/blob/docs/pr587-structural-findings/docs/validation/long-term-foundation/structural-followup.md)、既存採用差分・保存互換性の回帰は[implementation.md](./implementation.md)を参照する。

## 入力・診断方法

- CI847 run `50984890536`、artifact `17517896936` の既存ZIPを再取得。ZIPは94,801,280 byte、SHA256 `1eb388bd157eea3c6c81103111b53a560e59db2122cf9ecc526f60f2640817ce`。過去のmanifestと一致。
- Chromium 1440pxのfinal/PSケースのtrace内 `route.fulfill.params.body` から既存fixtureを回収。33,313,071 byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`。過去の入力と一致し、gameDay 143。実3年セーブの再生成や代用ではない。
- package-lockのPlaywright **1.64.0**、Chromium **v1248**、WebKit **v2370**。実行Node **v24.22.3**。Chromium 1440×844とiPhone 13設定のWebKit 390×844を独立したIndexedDB/contextで診断。Chromiumは1回、WebKitは5秒readinessで停止した2回を保持し、その後に独立した機能診断を実施。速度の安定性・改善率を測る試験ではない。
- 既存の公開OFF検証画面 `e2e/fixtures/phase1d` と製品の `saveGame/loadGame` を使う。会見は通常UIから回答し、stateの消去・会見の無効化・保存処理の置換はしない。
- standalone診断は既存と同じ `expect(dialog).toBeHidden({timeout:5000})` の結果を失敗として記録した後、別の有限60秒観測で完了を待つ。この60秒は既存CIのtimeout変更ではなく、後続動作を見るためだけの診断。WebKitの初回起動・PS第1試合後のcold再開は5秒readinessで診断が停止したため、その結果を保持し、最終の機能診断では画面readinessも別途有限60秒で観測する。これは既存のboot/cold assertionやCIのtimeoutを編集するものではなく、先行診断の失敗を成功へ変更しない。既存CI/テストには登録しない。
- 会見後保存 → 新しいページからcold再開 → 最終公式戦 → cold再開 → PS第1試合 → cold再開 → PS第2試合 → cold再開 → 残りPS完了 → cold再開を確認。最終戦・PSの操作待ちは既存と同じ30秒。
- `loadGame` で読み出したworldを既存version 2の `fingerprintWorld/assertSameWorld` で比較。既存の保存表現に関する正規化だけを使い、ゲーム内情報を追加で除外しない。全成分（会見後575成分、最終戦後577成分）のstrict hashを各cold境界で一致確認する。最終戦後の全12球団143試合、二軍nextRound 144、PS revisionの1増加、既済PSゲームの非重複、PS優勝確定と通常成績の不変、pageerrorも確認。
- ホストDebian 13ではWebKitのsystem libraryが不足。公式Playwrightイメージ展開も容量不足となったため、小型Ubuntu 24.04コンテナに固定Playwrightの `install-deps webkit` で依存を導入し、同じ固定バージョンの公式Ubuntu版browserを使用する（WPE/GTKとも既存CI scriptで修正済みlibsoup 3.6.6を確認）。ホストや製品へライブラリ互換の修正は入れない。Chromiumはホストで実行する。

## 結果

### 会見後の機能・保存・再開

| 診断 | Chromium 156.0.8078.4 / 1440px | WebKit 27.2 / 390px |
|---|---|---|
| 会見の5000ms assertion | 失敗（維持） | 失敗（維持） |
| click開始→dialog消失の単発観測 | 15,233.7ms | 16,251.4ms |
| 会見回答・保存後cold再開 | 575成分一致 | 575成分一致 |
| 最終公式戦・保存・cold再開 | 全12球団143試合、二軍nextRound 144、577成分一致 | 同左 |
| PS第1試合・保存・cold再開 | revision 18、576成分一致 | 同左 |
| PS第2試合・保存・cold再開 | revision 19、既済ゲーム維持、576成分一致 | 同左 |
| PS残り完了・保存・cold再開 | revision 20、優勝確定、通常成績維持、576成分一致 | 同左 |
| pageerror | 0件 | 0件 |

各列は最終的に完走した**独立機能診断**の結果であり、既存年度進行E2Eが通過したという意味ではない。click開始からの時間は、click完了後に始まる既存5000ms assertionの区間とは異なる。速度の安定改善率として扱わない。会見後のstrict hashは両ブラウザとも既往値 `11d97d9863fd7f946a1626a649ccb5483707594d1013d14a1e4f8d9fec1fdd5b` と一致した。後続ではそれぞれの保存前後で全成分を比較し、別実行同士の試合結果の一致は受入条件としていない。

WebKitの先行診断2回は、①初回起動のtopbar、②PS第1試合後のcold再開のtopbarの5秒待機で停止した。pageerrorは両方0件。停止した結果・trace・画像を保持し、成功へ変更していない。最終の独立機能診断では画面準備完了を別途有限60秒で観測し、起動3,527.0ms、会見後再開2,622.5ms、最終戦後再開**5,695.1ms**、PS第1試合後3,558.7ms、第2試合後3,130.4ms、PS完了後2,819.3msだった（navigation完了後→topbar visibleの区間）。このローカルの読込性能観測も残す。資源競合等を原因と断定せず、実機性能や全既存assertionの通過を主張しない。初回WebKitはChromium終了直前の実行、以後は単独実行だった。

### CI848の対象ジョブだけ再実行

- [元match-history job `160604049342`](https://github.com/shotaro-hue/baseball-manager/actions/runs/51945061817/job/160604049342) は73/80成功後にcancelled。キャンセル理由の詳細は断定しない。
- `rerun_workflow_job` をこの1件だけに実行。[再実行job `160646419216`](https://github.com/shotaro-hue/baseball-manager/actions/runs/51945061817/job/160646419216) は **80/80件成功**、1 worker / retries=0、テスト部分20.9分。ログに `Running 80 tests using 1 worker` と `80 passed (20.9m)` を確認。設定・ケース・assertion・timeoutの変更なし。
- GitHubが依存する[集約ゲート `160654647327`](https://github.com/shotaro-hue/baseball-manager/actions/runs/51945061817/job/160654647327) を再評価し、既存年度進行のfailureを受けて `SMOKE_SUITE_RESULT: failure` で失敗。全体runの再実行を要求したものではない。
- CI848の最新状態は **18成功・2失敗・キャンセル0**。残る失敗は年度進行（既存会見5000msで6失敗/12成功）と集約ゲート。run全体は**failureのまま**であり、全必須CI成功には読み替えない。

### 保存・互換性の根拠と判断

今回の対象HEADで製品・既存テスト・CI・packageの差分がないことを確認した。今回の代表操作・全成分比較に加え、同一製品HEADの既存13ファイル200件、Chromium保存世代35件/archive保持5件、保存復元・career 3725行の一致、CI848の保存・契約・互換関連の成功を再利用する。全5storeの監査や3年実運営を今回再実行したとは扱わない。旧mutable API・CAS・fresh readback・rollback・世代fence・checksum値・保存形式/互換性の製品変更は追加していない。

**依頼された代表ケースと既存の保存・互換性検証を合わせ、機能・保存・互換性に追加のマージ阻害問題は検出しなかった。** 会見5秒目標は未達のまま今回限りの例外とし、上記ローカルreadinessの性能観測も含め実機再評価へ残す。必須CIのfailureは維持する。これは全緑のCI承認・一般公開受入・長期機能全体の完成を意味しない。開発者に性能例外とこの検証結果に基づく#587の最終マージ判断を求める。

## 再現・証跡の保持

standalone scriptと[小型集計](./final-evidence.json)・[rawのhash manifest](./final-raw-manifest.json)は本記録専用branchに保存する。大型ZIP/fixture/trace/各境界の全成分結果とlogは `/workspace/pr587-evidence/` に保持する。保持期間は**今回のCloudディスクの存続中のみ**で、恒久的な外部バックアップ完了とは扱わない。CI847の元artifactはGitHub上の期限2027-01-05までに取得できる。今回も元Cloud限定の未回収データの回収完了は主張しない。

scriptは `/workspace/baseball-manager` に対象HEADと `npm ci`、`/workspace/pr587-evidence/final.json` に上記既存fixtureを置き、同ディレクトリにscriptを配置する。Viteを3000番で起動し、`PLAYWRIGHT_BROWSERS_PATH=/workspace/pw-browsers node /workspace/pr587-evidence/diagnose-continuation-chromium.mjs chromium` と `PLAYWRIGHT_BROWSERS_PATH=/workspace/pw-ubuntu node /workspace/pr587-evidence/diagnose-continuation.mjs webkit` で実行する。WebKitは上記依存を備えたUbuntuコンテナ内で通常ユーザーとして起動し、`PLAYWRIGHT_BROWSERS_PATH=/workspace/pw-ubuntu` を指定した。Chromium用の原版、JSON転送だけを文字列化した初期WebKit版、readinessも独立観測する最終WebKit版をそれぞれ保全する。製品処理やworldの比較契約は変更しない。

すべてのマージ判断は開発者本人が行う。#587の承認・開発者によるマージ後にだけ#586統合と影響に応じた最小限の再検証へ進む。
