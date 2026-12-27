# PR #586 — 分離前の公開記録スナップショット

取得日: 2026-12-26。取得元: https://github.com/shotaro-hue/baseball-manager/pull/586
取得時 updated_at: `2026-12-26T07:16:32Z`、HEAD: `8cb897e4eb085f8d650817eab3ac74bb54ad604a`。
以下は取得時のPR本文をそのまま保存した履歴資料。現在の方針は [README](./README.md) と ROADMAP を参照。
元Cloudの未pushファイル・rawそのものを回収した記録ではない。

---

> **Draft / Phase 2-D全完了は未達** — 実3年の同一セーブ進行・保存監査は成立。最新HEAD `8cb897e4eb085f8d650817eab3ac74bb54ad604a` の必須CI847は18/20成功で、年度進行E2Eと依存する集約ゲートが失敗しています。マージ判断用の完成PRとは扱いません。

## Common-foundation follow-up — 2026-12-26 / 試作撤回

共通基盤の設計/実装許可を受け、**Hookの同期preflight→保存層の最終全内容CAS→準備済みactionの同期dispatch**へ受渡し責務を整理し、同じ私有snapshotの経済検証1回を内部proofで共有する限定案を実装した。generic adopt bindings、実reducer、公開前検証、公開後のfresh root/chunk readback、採用後の全内容照合、公開可変性を維持した。試作製品差分は2ファイル +33/-15行。

同じCI847 fixtureを新contextでbefore→afterの順に3組比較：
- before 5913.7 / 6874.5 / 6335.8ms、中央値6335.8ms
- after 5379.9 / 5748.0 / 5723.4ms、中央値5723.4ms（9.7%短縮）
- 別計装で全world canonical **7→5回**、経済検証5→4回を確認
- 全3組で既存fingerprint **575成分が完全一致**。保存値の差は世代を識別するsaveManifestだけ
- 既存58件と追加異常系7件が成功。採用前の独立変更、null/throw後回復、dispatch後throw、一度だけの回復、採用後in-place変更、proof偽装拒否を確認

観測browser RSS最大は3組とも低下したが、終了heapは試作後の方が高く、開始heap/GC位置も異なる。100msサンプリングのRSS低下だけでメモリ非悪化とは判定しない。**試作後も全3回が既存5秒を超過したため、撤退条件に従い方式を不採用とし、製品差分と追加実験テストを戻した。** 現在のsrc/既存tests/E2E/CI/packageは製品HEAD8cb897e4と同一。

他案も比較した。公開worldの不変化、root metadataだけの信頼、公開前worldによるfresh readback代用は保証を引き継げず不採用。所有元確認+native JSONは楽観的Node試算でcanonical約24%減にとどまった。私有snapshot直接比較は速度・単独保持heapに余地がある一方、信頼できるproducer、getter/Proxy、intrinsic変更後も期待値を再定義しないfallback等を含む安全な製品実装は未成立。一般に改善不可能とは断定せず、今回は安全性・十分な性能・単純さを同時に確定できる案を採用できなかったと報告する。

**設計範囲の許可待ちではなく、実装した方式の性能受入未達による撤退。** 品質ゲートは未達、Draft維持、マージ不可。原因解消の局所受入ができていないため既知の6ケース/全体CIを反復起動せず、CI847の18/20のまま。schema1/DB5、乱数/ID/ゲーム結果/順序、既存assert/timeout/retry、一般annual OFFを維持。3年/30世代監査、5/10年、マージ/自動マージは実行していない。他機能の共通接続は既存テストで確認したが性能率は未測定。

詳細はローカルの `docs/validation/phase2d-three-year-played/common-foundation-attempt.md` と小集計JSON、README、ROADMAPへ反映した（文書だけの既知失敗CI起動を避け未push）。raw、退避差分、追加実験テスト、3組の保存world/計測、未統合設計スケッチは現在Cloudの `/workspace/phase2d/` にディスク存続中のみ保持する。

## Problem

同じ正式セーブを3年運営したときの契約・予算・所属・成績・履歴と、年度境界での完全終了後の復元が未検証だった。既存の単年度ブラウザ検証を3年へ拡張し、seed 20261129の1系統で検証する。

## Player experience / feature scope

- PR type: 統合検証 / 再現した進行阻害の修正
- 新規ゲームの正式constructorから、2026/2027/2028シーズンと各オフを同じセーブで進め、2029年初戦後の保存・完全終了・復元と次戦保存まで確認する。
- 既存Hook・Worker・共通取引・CAS・保存成功後の採用を使用。一般annual公開OFF、schemaVersion1/DB5、既存セーブ互換を維持する。
- これは内部経路での1seed実3年の検証。一般公開・実iPhone Safari・portable完全バックアップはPhase 3の別ゲート。

## Change / Why this approach

既存runner/auditへ年・段階・保存地点の識別と上書き防止を追加し、正式loaderとreceiptから再開する。全5store・主/予備2世代、既存fingerprintに加え全球歴generationと過年度archive/退団履歴を照合する。新しい検証基盤・保存形式・製品の自動GMは追加しない。

実セーブで再現した更改提示・CPU提示・オフ回答の3件の性能停止を修正した。既存不変snapshotを単一更改候補へ共有し、未公開のCPU提示/回答batchで履歴検証を共有する。各子操作の共通審査、先頭/末尾の全面検査、adapter成功後の採用とrollbackを維持する。単独API、保存条件、順序、乱数、ID、予算metadataの可変性は維持する。3修正とも同じ実入力の修正前後で全world SHA256が一致し、Node候補は採用せず正式保存からUIで再開した。新しいcacheや一般化した取引frameworkを作らない。

runnerの件数付き契約タブ指定を回帰化した。2028年の25試合候補24/25で観測期限へ到達した件は、未公開を正式保存で確認し、既存UIの10試合単位へ変更した。理由をattemptへ記録し、既存timeout/retry/assertは変更しない。

2029年初戦後の照合用object転送で8GiB cgroup OOM killが1件発生した。検証側の転送だけをJSON文字列へ変更し、既存の全world fingerprintと全球歴SHAを維持する。閉じた610のcopyで全world/全球歴SHA・13項目を照合し、正式610から初戦を重ねず残りを完了した。修正後の必須境界と全10地点監査で追加OOMは0件。

完走後のCI846は19/20ジョブ成功、既存の保存改変24ケースがreadonly例外で失敗した。更改提示の私有snapshotが公開ledgerへ凍結を漏らす回帰を `ca9d806e` で補修し、公開成功結果だけを複製して従来の可変性へ戻した。既存151件をRED24→GREEN、関連196件、既存Chromium5件が成功。実290入力の全候補SHAは従来と同一、閉copyの正式UIは30秒期限内click10.2秒で保存291/cold一致。保存値が変わらないため、成功済み3年本体611と10地点監査は再実行していない。

## Validation

- Actual browser: 同一saveIdで2026〜2028各143試合/AS/PS・3移行、全9必須境界の保存→process完全終了→復元を通過。2029年初戦610復元後の次戦611/day3保存までexit0。
- Archive/storage audit: 10地点×主/予備2世代（30正式load）、DB5の全5store/LS、全球歴5825行・過年度archive・引退/退団・契約/金融の累積保全を監査しexit0。重大不整合0件。
- Local: 原因別のRED→GREEN、関連Vitest、既存の更改保存/失敗/cold Chromium5ケース、CPU市場競合/cold/保留のChromiumケース、最新の関連8file119件とcomparison/checkpoint33件。詳細は検証記録。
- Independent review: 年度/保存のスクリプト差分と、3つの契約性能修正の設計・実装をレビュー。最終成果物: 独立レビューで実データ・年別集計・全30世代/5store・40ファイルhashの整合を確認。初期3attemptのrunner本文未保持を明記して証跡範囲を補正。指摘解消、P0〜P2残件0。完走後のCI可変性補修も設計/コードを独立レビュー済み。
- Required CI: [847](https://github.com/shotaro-hue/baseball-manager/actions/runs/50984890536) / HEAD `8cb897e4eb085f8d650817eab3ac74bb54ad604a` は18/20成功。build-and-testを含む18ジョブ成功、annual-formal-progression（6ケース）と依存するprogression-e2eが失敗。**必須CI未達**。初回846の可変性回帰24ケースは補修後の単体CIで解消。
- 詳細・年別時間/メモリ/容量・原データの保持先/期間/再現・コード対応は `docs/validation/phase2d-three-year-played/README.md`。

## Unresolved required CI

### 2026-12-26 追加調査 — 基盤変更許可前の記録

同じCI847 traceの正式生成fixture（33,313,071byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`）を再利用した。対象は最終戦fixtureの起動直後、143日目・142日程消化済みの会見回答であり、143試合目の試合計算時間ではない。

同じCloud/Chromiumで未計装3回ずつ比較すると、main `30345e27` は6726/6229/7230ms（中央値6726）、PR `8cb897e4` は6544/7858/7471ms（中央値7471）。全標本が既存5000msを超過した。PRの標本中央値は11.1%遅いが範囲は重なり、逐次群比較・GC/I/O等の変動を含むため安定した退行率とは断定しない。会見・保存/CAS・採用を担う5ファイルはmain/PRで同一であり、今回の製品差分が直接原因という証拠は得られていない。

別の計装標本では、約29.3M文字の全world canonicalが両revisionとも7回。main 2587ms、PR 2787msで、PRではdialog消失6551msの42.5%を占めた。保存baseのreadback前後、公開候補、採用前3回、採用後の照合があり、公開前検証と公開後のroot/chunk再読込も重なる。runnerの巨大world転送・fingerprint監査は測定区間から除外している。

main/PRの保存後worldは既存fingerprint version2の575成分が全一致し、strict hashは `11d97d9863fd7f946a1626a649ccb5483707594d1013d14a1e4f8d9fec1fdd5b`。保存値の差は世代を識別するsaveManifestだけ。CAS/採用失敗からの回復/canonical互換の既存40件も成功した。保存互換性や製品コードは変更していない。

独立設計レビューでも5秒へ届く安全な局所修正は確認できなかった。既存snapshotはledgerまでを保護し、全worldの不変性は保証しない。公開前検証worldの再利用はfresh readbackとrotation中のpeak heapに影響する。単に採用前照合を3回から1回にしても計装標本上は約0.75秒分で不足する。棄却済みserializer/raw比較等は再実験していない。

次の候補は1commit内の私有world・検証証拠の所有権と保存/Hook/reducer間の受渡し設計。非同期境界、削除/remount/回復時の失効、公開結果の可変性、fresh readback、保持メモリを含む共通境界の設計判断になるため、無断で実装を拡大せず開発者判断を待つ。期待する削減割合・5秒到達は未確定。

**修正未採用・品質ゲート未達・Draft維持。** CI847の18/20と失敗6ケースは未解決。原因解消を示す局所修正がないため、既知の6ケースや全体CIは反復実行していない。一般annual OFF、既存assert/timeout/retry/CAS、schema1/DB5を維持し、3年/30世代監査や5/10年は再実行していない。今回の局所実行はChromiumのみで、WebKitはCloudのsystem library不足により未実行。

追加調査記録 `docs/validation/phase2d-three-year-played/ci847-performance.md`、小集計JSON、README、ROADMAPはローカル差分として用意した。未解決の全体CIを起動しないため未push。今回のrawは現在のCloudの `/workspace/phase2d/` に保持し、旧Cloud限定のCPU計測/不採用差分等はここでは取得できていない。保持期間は現在のCloudディスク存続中のみ。

CI847の最終戦fixtureでは、通常の会見回答が「保存を確認しています…」のまま既存5000msのdialog非表示検査を超過した。Chromium/WebKitの360/390/1440pxの6ケースに共通し、他12ケースは成功。CI traceから同じ正式生成fixtureを取り出した局所試験でも再現したため、CIの再実行は行っていない。保存・状態採用は約6.8秒で正常完了し、会見receiptは1件、保存/復元不能・履歴欠落の証拠はない。今回の製品差分が遅延を発生させたという因果は未確定。

CPU計測では全状態のcanonical JSON照合が約44%を占めた。単純なserializer置換、キー整列の局所再利用等は十分な安定改善を確認できず、不採用。raw JSON比較の案も、Proxyのgetter読順や組込み関数変更時に従来のCASより弱くなる例を独立レビューで確認し、全試験差分を退避して戻した。同じ同期区間の重複走査削減だけでも既存5秒検査には届かず、これも戻した。**元のcanonical/CAS全照合、assert、timeout、retry、必須CIを維持し、実験コードは本PRへ含めない。** より広いCAS比較方式の変更へは拡大せず、このゲートを未解決として残す。

失敗artifact: [年度進行E2Eジョブ](https://github.com/shotaro-hue/baseball-manager/actions/runs/50984890536/job/157401444662)、artifact `progression-e2e-annual-formal-progression-report`（2027-01-05まで）。Cloud存続中の追加証跡は `/workspace/phase2d/ci-847-annual-formal-progression.zip`、`ci-847-fixture/final.json`、`ci-847-*-evidence`/`ci-847-*-test-results`、`press-ci847-before*`、`press-rejected-experiments.diff`、`completion-gate-status.json` と `/workspace/phase2d-ci847-*.log`。sourceは8cb897e4、入力SHA/CPU集計/退避差分SHAは各JSONへ記録。成功済み3年本体611と30世代監査は操作・再実行していない。

## Completion / limits

実ブラウザ連続3年・9境界・復元後の次戦保存と10地点の履歴監査は成立。品質ゲートは上記の最新HEAD CI/レビューを正本とする。最新CIが失敗しているためPhase 2-D全完了とは判定しない。5年は保留を推奨する。25試合操作の制約と、年数拡大後の所要時間・メモリが未検証のため、開発者判断を待つ。

1seedの成功を複数seed・5/10年・実機の合格へ外挿しない。2026年の一部試合batch時間はセッション中断で欠測し、後から再実行して埋めていない。Node診断は正式ブラウザ通年検証と区別し、単一pairや環境の異なる測定から安定した改善率を主張しない。自然発生しないイベントは実経路未検証として残す。初期3attemptのrunner本文は未保持（HEAD/runner SHAのみ）、旧2026診断exportを一度上書きした制約も明記し、正式境界profile/hash/logは保持している。

マージ・自動マージを設定せず、5/10年はこの結果を報告して開発者判断を待つ。

| 完成観点 | 結果・範囲 |
|---|---|
| 正式な画面・操作 | 内部OFF経路の既存画面を使用。一般annual公開はOFFを維持 |
| 選手・契約・予算・成績 | 全12球団と過年度の保全監査が成立 |
| CPU / 年度Worker | 既存の正式処理へ接続した実進行を使用 |
| 保存・再開・年度移行 | 同一セーブ3年、必須9境界、復元後次戦、全30世代を確認 |
| 正常・重要異常 | 保存失敗/再試行の既存ケースと再現停止の回帰、3製品修正の候補完全一致を確認。最新CIは上欄 |
| 結果・理由の理解 | UIの新仕様なし。停止理由・例外判断・未発生事項を検証記録へ保存 |
| 既存機能・旧セーブ | schema1/DB5・共通取引/CAS/乱数/IDを維持。関連局所検証と最新必須CIを使用 |

主な回帰リスクは未公開batchの各子操作の資金/枠審査、失敗時rollback、replay/revisionと再開guard。必須CI・assert・timeout/retryは削減していない。UI/CSSの製品変更はなく、画面証拠は実経路の受入を記録するもの。
