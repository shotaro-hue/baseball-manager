# 共通基盤の局所性能改善 — 実装と未達条件

基準 main `30345e27204f532b302609e790faf4be094243ff`、独立ブランチ `perf/long-term-foundation`。
**会見5秒検査は未達。完成・マージ可能とは扱わない。** #586はDraft・HEAD `8cb897e4` のまま保持する。
元Cloud限定の未pushファイル/実3年境界profileは取得できず、回収範囲は [引継ぎ](./README.md) のまま。回収待ちで実装を延期せず、回収済みCI847最終戦fixtureを使用した。再生成や3/5/10年連続運営は行っていない。

## 計測から選んだ変更

Chromiumの別計装標本では、全内容CASの `canonicalEconomy` とそのreplacerがself sample計約3312ms、試合証跡の `annualGameEvidenceProof` とreplacerが計約604ms、保存chunkの `signature` が約354msだった。
profile全体にはclick前後の観測・idle等も含み、会見時間と同じ母数ではない。球団・選手の保存整形はこの標本の主因ではなかった。既知のcanonical方式を再試行せず、以下の2箇所を変更した。

| 対象 | 変更・採用理由 | 維持した境界 |
|---|---|---|
| `saveGenerations.collectUnusedChunks` | 認識する固定key/namespaceより前にある無関係なキー群を `cursor.continue(next)` で飛ばす。別collectorの責務である打球archiveの蓄積に、通常の世代cleanupの訪問回数が比例しないようにする | 既存削除allowlist、保護root/chunk集合、transaction、削除件数、未知key/非string keyの保持、別archive GCのlock/pin/全体検査/cadence |
| `annualGameEvidenceProof` | 同じUTF-16コードを4回取り、配列へ4回書く内側ループを4個の32bit accumulatorへ展開。大きなstatsの証跡計算を短縮する。追加の仕組みを持たず、既存proofをそのまま読む | JSON生成、キー順、4本の初期値/乗数/32bit演算、出力32桁、検査対象・検査回数。CASのcanonical処理は無変更 |

製品は **2ファイル +20/-6行（純増14行）**。新cache、保存形式、schema、DB、framework、汎用抽象化は追加していない。
試合証跡の4固定互換vector（UTF-16の未対応surrogateを含む）と、cleanupの訪問数/保持内容/namespace境界/非string keyを既存テストへ追加した。

## 同一環境・同一入力の前後比較

[performance.json](./performance.json) にsource/input hash、全標本・結果・容量を保持する。Node v24.22.3 / AMD EPYC 9V74 / 同じlockfile、Chromium v1248。以下を混ぜて平均化しない。

### ネイティブIndexedDBの世代cleanup

既存DB5に同じ固定キー負荷を作り、前後を3組、組ごとに順序反転して実行。打球namespaceはlegacy rootの既存保全条件で保持し、別archive GCの初回passを測定前に終え、通常cadence内の世代collectorだけを比較した。
値は小さい診断用データで、実3年の保存や容量を再現したものではない。保護されるキー数に対する走査費用の評価である。

| 保持キー数 | 前 中央値ms | 後 中央値ms | 訪問key数 前→後 | 保持JSON byte 前=後 |
|---:|---:|---:|---:|---:|
| 0 | 1.3 | 1.5 | 2→2 | 2 |
| 1000 | 21.0 | 3.2 | 1002→3 | 79,781 |
| 10000 | 136.2 | 3.9 | 10002→3 | 817,781 |

全組で削除は既存allowlistの孤立2件だけ。保持内容のSHA256・件数・容量は一致。空の場合の約0.2ms増も残す。
save_chunks全体の容量削減や、別archive collectorの初回/5分ごとの走査の高速化ではない。ゲーム履歴を削除して短縮していない。

### 実fixture由来データのchecksum

CI847の33,313,071 byte fixture（SHA256は引継ぎ参照）の同じAll-Starデータと選手stats行を使用。
各mode 3独立Node process、各process内6回。前後の実行順を組ごとに反転した。表は各process中央値3個の中央値（範囲）。選手stats行は同fixtureのチーム順で構成し、IDソート等の呼出元処理は測定外。

| 対象 | 前 ms | 後 ms | 判定 |
|---|---:|---:|---|
| 選手stats行 | 376.4（350.0–438.6） | 261.2（213.2–334.4） | この処理は30.6%短縮。全3組で短縮、process中央値の範囲非重複 |
| All-Star | 82.0（67.3–148.3） | 98.4（59.7–106.8） | 中央値は悪化、範囲重複。安定した改善/回帰率は確定しない |

全process・全反復でproofは一致。process全体maxRSSの最大値は457,976→458,468KiBで、メモリ改善は示せない。入力読込/SSR/全反復を含む値であり、操作単独peakではない。
探索段階の標本は最終3組へ混ぜていない。Viteの依存初期化と重なった第2探索pairを含め、除外理由とrawを保持する。

### 会見・保存の全体

同fixtureの通常画面から回答する診断では、初段pairのclick開始前→dialog消失は9848.4→9305.6ms、追加afterは10180.3ms。初段pairの中央値差を安定改善率とは扱わない。
この観測区間はclick完了後に始まる既存5000ms assertionとは異なる。rawの初段 `withinExisting5s` は全体時間の参考値にすぎず、合否根拠には使わない。
**合否根拠は無変更の既存Playwrightケース。修正前後とも `answerInterview` の `expect(dialog).toBeHidden()` が5000msで失敗した。** 追加after診断でも同じassertionの失敗を確認した。

保存後worldは既存version2 fingerprint **575成分すべて一致**、strict hash `11d97d9863fd7f946a1626a649ccb5483707594d1013d14a1e4f8d9fec1fdd5b`。
採用した世代の生成識別子は比較契約どおり除外するが、ゲーム内情報を新たに除外していない。browser heapは診断の開始約256–259MB、終了約432–435MBで重なり、peak/GC条件が揃わないためメモリ非悪化や改善を断定しない。

## 保存安全性・代表経路・レビュー

- 関連Vitest **13ファイル200件成功**。CAS/採用確認/復旧、失敗後再試行、主予備世代、archive保持/cadence、旧save、通常試合/最終戦、契約回答、春移行と過年度careerを含む。追加cleanup回帰は変更前1014訪問でRED、変更後GREEN。assert/timeout/retryを変更していない。
- 同一fixtureの3回の保存/復元・全球歴3725行一致は基準mainで確認済み（既存 [main-save.json](./main-save.json)）。変更後の保存/復元・容量診断とbrowser検証結果は下記の最終追記を参照。
- 独立レビュー: 2製品ファイルと追加回帰の差分を、元main/要件/実入力入口付きで別担当が確認。P0〜P2指摘なし。checksumの符号付き中間値、IndexedDBの非string key/seek順序/最終key後のtransaction完了、保護集合/削除対象とpin/lock/cadenceの維持を確認。ネイティブブラウザの確認は別途実施する範囲とした。
- WebKitは固定v2370を取得したが、GTK4/graphene/harfbuzz-icu/manette/hyphen/GLESのsystem libraryがなく、非root環境にsudoもないためローカル実行不能。テストをskipへ変更せず、CIの適切な環境での結果と区別する。
- Chromiumの既存 `save-generations.spec.js` **35ケース成功**、既存 `archive-retention.spec.js` **5ケース成功**。別タブの保存/削除競合、公開後ack回復、旧annualのcold復元/降格拒否、契約履歴、主予備3世代、古いlive tab/未公開進行のpin、壊れたrootによるGC停止を確認。archiveの最終ケースは既存の20年相当の合成データ容量試験であり、連続したゲーム運営ではない。
- schema1/DB5、保存形式/世代、CAS/rollback/公開前検証/公開後fresh readback/競合検知、乱数/ID/順序、一般annual OFFを維持。#586へ変更を取り込んでおらず、3/5/10年を実行していない。

変更後も既存save benchmarkの3回の正式復元・全career 3725行が一致し、[基準](./main-save.json)と[変更後](./after-save.json)の全5store論理JSONは42,704,134 byteで同一。localStorage UTF-16は922→920 byteで世代識別子等の微差があり、容量削減の効果ではない。
保存msは初回/後続順に3571.8/4563.1/6044.9→4232.8/4332.2/5426.0、loadは1079.6/999.8/1291.2→1116.3/854.7/946.6。異なる時刻の各1 process診断で、安定した保存全体の改善率として扱わない。
process全体maxRSSは1,089,040→1,139,104KiBと増加しており、メモリ改善や非悪化は主張しない。回復可能な履歴やゲーム内情報を除いて容量/時間を合わせていない。

## 未達・次の判断

通常のcleanupがarchive蓄積に比例する不要な走査を除いた点と、大きなstatsのchecksum短縮に対して製品純増14行であり、局所改善としてレビュー対象に残す。会見5秒達成や長期のゲーム全体の改善とは区別する。
通常試合/契約/年度操作の結果・保存境界の回帰は確認したが、そのUI操作全体の安定した短縮率は未測定。今回のfixtureには実3年のarchiveがなく、過去の年別時間/メモリを再測定したとも扱わない。

**会見5秒と全必須CI成功が成立するまでDraft・マージ不可。** 効果不足の方式を微調整し続けず、残る大きな全内容照合・chunk検査・保存読込/複製を別の設計候補として扱う。
全内容照合を省く、既存fresh readbackを公開前worldで代用する、履歴を削る、撤回済みcanonical/serializer案へ戻る変更は行っていない。次の候補には同じ安全性を保てる具体的根拠が必要で、今回の結果だけで有効な代替実装が確定したとはしない。
最新HEADのCI・Draft状態の正本は本ブランチの独立PR。すべてのマージ判断は開発者本人が行う。

## 再現とraw

既存 `scripts/benchmark-phase2a.mjs`、Playwright spec、version2 `worldComparison.js` を再利用。局所測定用の小さな使い捨てscriptは `/workspace/performance-evidence/measure-{press,proof,cleanup}.mjs`、CPU profile、各world、log、探索標本も同ディレクトリに保持する。新しい検証frameworkは作らない。
script/入力/結果/ログのhashは [evidence-manifest.json](./evidence-manifest.json) と最終追記に記録する。大型rawの保持は現在Cloudディスク存続中のみ。元Cloud限定ファイルの回収完了や恒久バックアップとは扱わない。
