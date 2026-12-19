# Phase 2-A — 長期運営前の資源評価

基準main: `0ca8222e66331c881d55ee62b0adad03ea196f43`（#583マージ）。一般annual公開OFF、schemaVersion1 / DB5を維持。実装対象は共通支出投影の比較用データ生成と、CAS比較文字列・保存base64復元の一時割当。正本・保存形式・審査条件・乱数・ゲーム判断は変えない。

## 入力と測定範囲

#583の[既存記録](../phase1f-annual-stability/README.md)・`benchmark-phase1f.mjs`・`annual-played/path.js`・保存/通算世代benchmarkを参照した。#583の大型rawは前Cloud環境のディスク存続期間のみの保持で、今回の環境には存在しない。453秒の回答・134秒のCPU整理を今回の速度比較へ混ぜない。

`phase2a/input.js` は既存initialWorld(seed20261129)の実名簿12球団・1059契約と正式な次年度予算forecastを使用する。入力生成だけで、実プレイやGM方針の採用ではない。過去の明示annualセーブが許す冬状態（native開幕/成長receiptなし）を構成し、契約回答は既存の正式提示reducer、CPU整理は既存reducerを通す。保存先は隔離fake-indexeddbのみで、ユーザーのプレイセーブへ操作を発行しない。

1/3/5/10は**履歴量の合成負荷**で、独立年の合計や連続プレイの完走ではない。各追加年に同じ選手の一年前の単年契約1059件を非重複期間として追加し、初期careerの内容を保持して年度を過去へずらし、同じ初期statsを各選手へ年1件追加する。現年度は2026のまま。実際の143試合・試合log・打球DB・FA/補償・退団・引退・新人・CPU親取引の多年度蓄積は含まれず、10年容量の上限予測には使えない。

Node v24.22.3 / Linux / AMD EPYC 9V74。各checkout/操作を別processで順番に実行し、CPUは順序を反転した2組×3反復、重い回答は2組×各独立process1回、純粋計算は6標本、保存は同一worldの初回と後続2回を区別して記録する。結果JSONのSHA256・入力不変を各反復で検査する。保存は通常の圧縮を有効にし、毎回localStorage wrapperを取り替えて既存weak観測を捨て、正式loaderと既存13成分fingerprintで復元照合する。同realmの再読込であり、別browser/processのcold起動や物理ディスク耐久性ではない。

最大RSSはVite起動・入力検査・全反復・結果hash/fingerprintを含む**process全体の高水位**。処理単独の最大heapや端末値ではない。保存容量は主/予備2世代を含む全5storeの論理JSON byteとlocalStorage UTF-16 byte。LevelDB・journal・quota・GC・実機物理容量とは区別する。

## ボトルネックと採用方針

[profile.json](./profile.json)は変更前CPU整理の計装標本のself sample集計（時間比較とは別）。台帳投影・支出prepare・雇用検索・ledger extension・clone/GCが残る。支出prepareは、読み取りquoteでも変更審査専用fingerprint/tokenSets/contractTotals/並替え配列を生成していた。

共通prepareに明示引数を設け、quoteは全検証・集計を終えたrowsだけを返す。変更審査と既存immutable snapshotは完全な比較証拠を作り続ける。保存の呼出回数/validatorは減らさない。新しいcacheや正本、world/revisionの信用、cold/Worker入力の検証免除は設けない。

単一ターンで台帳だけでなく支出全体をsnapshotにする試行は小規模回答で効果を確認できず撤回した。独立設計レビューでは、既存proposal snapshotの正規化が現在合法な旧proposal/contractの未知フィールドを除去し得ることも確認した。そのままworldへ返す案は履歴保全の根拠がないため採用しない（現行のledger-only隔離を維持）。clone・状態変換・複数回の保存検証は、共有可変state/旧保存/CAS/保存後採用の責務を保全するため今回触れない。次の候補は実3年の証跡から、増えた契約/回答履歴のどの再検査・雇用検索が支配するかを再profileすること。

## 実測結果と限界

初段の支出投影改善`bb3fa1e`対基準main。全56 process記録・26比較groupは[performance.json](./performance.json)。入力hashと全operation結果hashが前後一致し、保存8 process×3回の主世代読込fingerprintも一致した。CPUは981行（946更改/35継続）、回答入力はCPU整理後2005契約/946解決済留保と74件の人の回答予定を持つ。これは新規実名簿の人工的な冬からの計算で、#583の年間獲得済み実セーブの再測定ではない。

| 対象 | 前→後の中央値 | process最大RSS KiBの最大値 前→後 | 評価 |
|---|---:|---:|---|
| CPU契約整理（各6回） | 15433→12416 ms（19.5%減） | 704348→514772 | この入力で時間短縮。RSSの2標本はbefore 704348/507992、after 510516/514772であり、一般的なメモリ改善とはしない |
| 74件回答ターン（各2回） | 94746→89407 ms（5.6%減） | 779008→781196 | 前88101–101391、後88216–90598 msと範囲が重なる。安定した短縮やメモリ改善を断定しない |
| 10年相当の保存（初回+後続2回） | 2504→2526 ms（0.8%増） | 1050884→1047532 | 保存全体の改善は未確認 |
| 10年相当の保存検証（各6回） | 313→387 ms（23.6%増） | 799700→798240 | この標本で悪化。全体高速化を主張しない |

変更していないcloneにも5年相当で124→147 ms（18.1%増）、台帳投影にも25→33 msなどの揺れがある。別processのGC/JIT/ホスト負荷を相殺できない少数標本であり、上表の悪化も隠さず残す。中央値だけの差を確定効果としない。採用根拠はCPUの両process組で短縮、全結果一致、および不要な比較証拠の生成が確実に減ったこと。回答・保存・長期検証へ同じ率を外挿しない。

計装付きの予算quoteでは、前後ともprepare8 / viewsFor14 / rowsFor8472 / validateEconomySave1 / inspectEnvelope2 / toAnnualState1回を維持し、比較行生成のみ768→0回となった（[前](./counts-before.json) / [後](./counts-after.json)）。6 quoteと最終検証を含む別計装実行で、計装値を時間比較には混ぜない。

### 保存codecの追加評価

実ブラウザ会見のprofile（一般公開OFF・142日程消化後の最終日直前fixture）で、CASのcanonical JSON生成とroot base64復元が支配した。旧canonicalの`map`でキー/valueのペア配列を作る割当を、同じ順序の通常オブジェクト生成へ置換し、`__proto__`は従来同様のown data propertyとして保持する。CASの全内容照合・回数・非同期境界は変えない。base64はnative `atob`を維持し、そのbinary stringからのbyteコピーをindex loopへ変更。rootとcareerで同じ既存codec経路を使い、checksum・gzip/LZ/plain・JSON検査・readbackを維持する。保存形式の変更はない。

[save-codecs.json](./save-codecs.json)は実producer由来33,313,071byteの同一fixtureによる独立2 process×6反復のcodec比較と、最終コードの合成履歴保存比較。source/encoded/result hashは前後一致。最大RSSは旧変換によるexpected生成も含むprocess全体の値で、コピー単体のメモリとはしない。

| 対象（Node） | 前→後の中央値ms | 最大RSS KiB 前→後 | 評価 |
|---|---:|---:|---|
| CAS canonical文字列生成 | 778.9→616.7 | 1325636→1321152 | 20.8%減、全文byte一致 |
| root base64→byte | 286.5→11.3 | 696824→480820 | 96.1%減、全byte一致 |
| root展開全体 | 447.3→181.1 | 540216→569948 | 59.5%減、展開JSON一致。RSS改善は示せない |

JSONの手書きserializerやtree先行生成も調べたが、実fixtureで効果を確認できず採用しなかった。新cache・新正本・新依存はない。最後の10年相当保存pairは、今回のDockerイメージ取得と重なったため両modeを比較対象から外し、取得停止後に両方を再測定した。除外rawと理由は`/workspace/phase2a/codecs-contended/`に保持する。

### 履歴量の増加（最終コード・fresh比較）

各行は固定された合成負荷。保存は初回と後続2回を全て示す。loadは3回の中央値。サイズは全5store合計の論理JSONで、空打球storeも含む。

| 相当年数 / 契約数 | world JSON byte | 保存ms 前→後（初回 / 後続1 / 後続2） | 復元中央値ms 前→後 | 保存process最大RSS MiB 前→後 | 全store JSON byte 前→後 |
|---|---:|---|---:|---:|---:|
| 1 / 1059 | 10,752,224 | 906 / 916 / 1229 → 1159 / 897 / 814 | 263→184 | 869.7→842.4 | 1,864,093→1,864,093 |
| 3 / 3177 | 13,925,191 | 1006 / 1083 / 1798 → 966 / 1062 / 1482 | 330→279 | 870.1→865.2 | 2,087,977→2,087,986 |
| 5 / 5295 | 17,098,511 | 1296 / 1710 / 2207 → 1305 / 1414 / 1893 | 472→375 | 911.0→910.9 | 2,284,638→2,284,637 |
| 10 / 10590 | 25,031,811 | 1927 / 2596 / 3255 → 2430 / 2287 / 2640 | 704→643 | 975.5→1019.3 | 2,761,011→2,761,015 |

保存中央値は1/3/5/10年相当でそれぞれ2.2%/2.0%/17.3%/6.4%減だが、各1 processの初回と後続2回で条件が異なる少数標本である。保存全体の安定した短縮率を確定しない。rootの直接展開では大幅な短縮を確認したが、全loaderには検証/履歴読込が残る。worldは10.75→25.03 MB、storeは約1.86→2.76 MBへ増加。10年相当のafter保存最大RSSは約1GiBで、全体のメモリ改善は示せない。圧縮可能な初期statsを複製した人工入力なのでstore増分は小さく、試合/打球/取引履歴の実成長率ではない。保存容量は前後ほぼ同一で、世代メタデータを含む論理表現に数byteの微差がある。容量削減の変更・効果はない。localStorageは約2.7KiB（UTF-16表現）で、大きな本体はIDB側。

### 3年連続検証の着手判断

**資源面では、監視・正式保存/再開を区切るCloud上の3年連続試験には着手可。** 最新HEADの必須CI成功・独立レビュー完了とGM方針の開発者決定を着手条件とし、CI未達の時点では実際の着手を保留する。 CPU整理の改善と、10590契約を含むこの合成負荷の保存/復元が約1GiBのprocess最大RSSで成立し、8GiB Cloudに直ちに資源不足となる証拠はない。単に3年を一括実行する計画とはせず、同じ正式セーブを年度末/翌春/翌年初戦で保存・復元・履歴照合し、年度別の時間/RSS/全DB容量を残す。GM方針は別途開発者が決定する。

これは3年完了の合格や、5/10年への連続拡大・実iPhoneでの可否判断ではない。#583のrenderer約2.3GiBや今回の多数提示入力生成の長時間化を引き続き資源リスクとして扱い、実3年で超線形増加/保存・復元不能/整合不良を観測したら拡大を止めて支配的な再審査をprofileする。次は実3年の境界データを獲得し、resolved履歴の正規化・雇用検索・cloneのどれが増加を支配するかを測る。安易な履歴削除やsnapshot正規化による旧データ変更で短縮しない。

## 再現

```sh
# 同一依存を用意したbaseline checkoutをBASEとする
node scripts/benchmark-phase2a.mjs "$PWD" generate /workspace/phase2a/inputs
PHASE2A_WRITE_WORLD=/workspace/phase2a/cpu-result.json node scripts/benchmark-phase2a.mjs "$BASE" cpu /workspace/phase2a/inputs/history-1.json /workspace/phase2a/before-cpu.json
node scripts/benchmark-phase2a.mjs "$PWD" generate-replies /workspace/phase2a/cpu-result.json /workspace/phase2a/inputs/replies-cpu.json
# OP: cpu / replies / liabilities / budget / projection / validation / clone / save
node scripts/benchmark-phase2a.mjs "$BASE" replies /workspace/phase2a/inputs/replies-cpu.json /workspace/phase2a/before-replies.json
node scripts/benchmark-phase2a.mjs "$PWD" replies /workspace/phase2a/inputs/replies-cpu.json /workspace/phase2a/after-replies.json
```

各履歴年数とOPでbaseline/finalの独立processを順番に比較する。codecは `node scripts/benchmark-save-codecs.mjs ROOT canonical|base64|root INPUT OUTPUT`、実fixtureの生成は `node scripts/phase1d3-fixtures.mjs /workspace/phase2a/formal-inputs` の `final.json` を使う。要約は `node scripts/phase2a/summarize.mjs RESULT_DIR OUTPUT`。CPU/回答は次の組で順序を反転する。計装時は `node --cpu-prof --cpu-prof-dir=/workspace/phase2a ...`。raw入力・結果・profile・logは `/workspace/phase2a/`（このCloudディスク存続期間のみ）に保持し、Gitは小型数値・hash・再現scriptのみ。環境消失後は上記で入力を再生成する。初期legacyデータ生成の将来変更を跨ぐ比較では入力hashを確認する。

## 検証・レビュー

- 支出関連6file70件成功。追加4回帰はcold/full snapshot投影一致、給与/保証/留保/スタッフ/一時費、非空FA精算の片側欠落拒否、quote後の既存留保消去/許可改変拒否、重複/全年度許可/安全整数超過拒否。旧mutable入力を検証済みとして保持しない。
- 独立設計/コードレビュー（実装`bb3fa1e`）: P0〜P2指摘なし。全validation維持、snapshotに完全証拠を保持すること、測定限界を確認。最終文書・実測レビューと最新HEAD必須CIはPRのValidationを参照する。
- 保存失敗/再試行・旧セーブ互換性・年度境界の既存回帰と20件の必須CIを維持。テスト/保存検証/timeout/retryを削除・緩和しない。実機/連続3〜10年の受入をこの結果で置き換えない。

### 重複処理の責務

| 対象 | 調査結果・今回の扱い |
|---|---|
| 台帳投影 | #583のprivate immutable snapshot/sign追加を再利用。cold/raw/Worker cloneは再検証。`contractLiabilityRows`/`employmentAt`/extensionの費用は残る |
| 予算審査 | 読取quoteと変更審査が同じprepareを使用。不要だった比較証拠の生成だけをquoteで省く。変更審査のfingerprint/履歴/全年度headroomは維持 |
| 状態変換 | `toAnnualState`→取引→`fromAnnualState`→world再検査を反復。複数reducer間の正本・保存barrierを統合せず費用を計測 |
| structuredClone | saveQueue入口、CAS候補、Worker輸送、保存後採用で隔離を確保。clone単独の値も測るが、隔離解除やworld cacheで短絡しない |
| 保存検証 | writer入力、CAS候補、strict hydration/readback、旧世代読込で繰り返す。別段階の状態を審査するため呼出回数を減らさない。共通quote改善はこれら全てへ自然に反映 |

今回のCloudはcgroup memory.max=8GiB、3論理CPU、swapなし。3年の着手判断はこの環境での段階試験について行い、実iPhoneのメモリ/容量への可否判断とは分ける。単一rendererを無制限に保持する計画や、未計測の履歴まで線形に伸びるという想定は採用しない。

### 保存回帰・CIの切り分け

- codec/文字列契約の追加6件と既存保存/Hookを含む7file94件成功。全256byte・padding/whitespace/不正base64、gzip日本語/emoji・checksum拒否、特殊キー/数値キー/undefined/Date/toJSON/getter順序/循環・BigInt拒否を確認。既存世代/通算/二軍/会見/CASは保存失敗・再試行・backup・年度archiveを含む。
- 初回CI `bb3fa1e` は17/20成功。annual-formalの6件は会見の正式保存完了が既存5秒assertを超過し、hub-navigationの旧制度WebKit1件は検索focus復帰で失敗、集約がfailure。前者は同一fixtureを基準mainへ渡しても再現した。期限・retry・assertは変更していない。単に失敗を既存扱いして成功へ読み替えない。
- 局所Chromiumでは会見が保存/読戻し後に閉じること、エラー/recoveryなしを観測したが、元の5秒assertは最終codec案でも未達。profileは改善前の単一例で8561ms、Node値をこの実ブラウザ値へ外挿しない。headless/system Chromiumの観測で、実iPhoneではない。
- Host WebKitはライブラリ不足。公式Dockerイメージによる代替再現は展開時の空き容量不足で停止した。ホストのライブラリ・CI定義を変更せず、最終の両browser CIで確認する。検証用diagnostic spec/profileと除外logはGit外に保持し、必須CIに混ぜない。
- 最終HEADの全20件成功と独立最終レビューの結果は[PR #584](https://github.com/shotaro-hue/baseball-manager/pull/584)のValidationを正本とする。CI未達の間はDraftを維持し、3年試験へ進まない。
