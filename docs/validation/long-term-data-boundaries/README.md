# 長期運営のデータ処理構造 — 調査・設計・隔離試作

対象は#586マージ後main **`85994b1d25e637b7b14a6a95adbbe8641d26eebb`**。製品コード・保存形式・正本・CAS・既存テスト/CIは変更しない。3/5/10年連続運営は実施しない。一般annual公開OFFを維持する。

## 1. 長期負荷の原因

長期に増えるのは、年度別の記録だけでなく、契約/解決留保/取引、退団選手snapshot、金融・年度移行の証拠である。これらには現在の進行・整合性検証でも使う情報があり、単純な年次フィルタは使えない。

保存上の分離と、通常処理の対象からの分離は別である。現行はmatchHistoryを別chunkへ保存しても、loadで展開し、公開可変worldの全内容CAS・cloneへ再度含める。#587の既知の保存後入力はteams17.74MB、matchHistory10.47MB、canonical約2935万文字。今回この原因やCAS回数を再計測しない。

実3年の年末全5store値JSONは **67.94→116.62→168.31MB**、春の台帳2099→2481→3387行、取引2705→4286→6942件、退団履歴87→203→334行。これは既存観測の流用で、新mainでの速度/メモリ測定や10/20年予測ではない。[分類表](./classification.md)に容量・年度増分・更新/読込条件・依存関係をまとめた。未回収の実3年field別byteは未計測とした。

## 2. 既存成果の再利用

| 成果 | 流用する根拠・限界 |
|---|---|
| [#584 / Phase 2-A](../phase2a-resource-efficiency/README.md) | quoteの不要な比較証拠生成768→0。CPU15433→12416ms。保存/メモリ全体の改善は未確認。合成1/3/5/10年は実プレイではない |
| [#585 / Phase 2-B](../phase2b-processing-simplification/README.md) | 既存private snapshotの接続により多数回答146767→86913ms、実正規化2905038→1020回。mutable/cold/Workerは再検査。台帳/回答全体を再最適化しない |
| [#586 / 実3年](../phase2d-three-year-played/README.md) | 年度別store容量/行数/時間/RSS、9境界・30世代監査、欠測・25試合制約。CPU市場/回答batchと公開可変性補修は実装済み。元閉profile/未push rawは本環境で未回収 |
| [#587 / 保存・CAS](../long-term-foundation/structural-followup.md) | 全world照合量、履歴codec/私有snapshot寿命短縮の不採用理由を継承。採用済cleanup seek/checksum効率化は再実装しない。manifest信頼、fresh readback代用、公開world一律freeze、canonical置換、同期preflight/proof共有は再試行しない |
| 既存fixture/計測部品 | CI847 artifactを再回収、ZIP/fixtureのbyte・SHA256が既存値と一致。matchHistoryForSave / nextSeasonMatchHistory / worldComparison.canonicalHash、benchmark-phase2aのVite SSR/fake-IDB手法と独立process方式を再利用 |

CI847 fixtureは**1年目142試合後**で、実3年セーブの代用ではない。元の3年rawを新規運営や生成fixtureで補完していない。#586統合の機能/CI結果と、旧性能値の新HEADへの非継承は[再統合記録](../phase2d-three-year-played/reintegration.md)に従う。

## 3. 改善候補の比較

| 候補 | 見込める効果 | リスク・判断 |
|---|---|---|
| **過年度matchHistoryを年度別参照にし、変更のない年度を再利用** | 世代ごとの過年度書込/重複保存を削減。年度単位の閲覧I/Oを限定 | 最有力の隔離試作対象。現行CAS/完全性検査を維持した場合の限界まで測る。これ単独で通常処理を一定にできない |
| 試合詳細を進行中worldから外し必要時読込 | 通常clone/CAS/Worker転送の対象量を減らせる可能性 | 公開可変API・既済結果改変検知・AS proof・失効/競合/復旧の新契約が必要。所有権未確定で数値効果は未検証。今回製品/代替CASを作らない |
| 終了済契約/解決履歴を別archiveへ | 全件投影・雇用検索・履歴検査を減らせる可能性 | 終了後保証/複数年/過去予算/ID再利用拒否/双方向receipt照合が残る。activeは「現所属」ではなく有効・将来債務/未解決参照の閉包。今回分離しない |
| 退団選手/旧成績/二軍archiveを必要時読込 | live teams/seasonHistoryの増加を抑制し得る | 退団/引退/加入/春/二軍検査が全snapshotを参照。careerと打球は既に分離済みで重複実装不要。実3年のbyte帰属未確定のため先行しない |
| 全dirty粒度の細分化/新cache/圧縮 | 書込・容量に効果の可能性 | dirty/revisionだけでは改変検知を保証できない。#587 codec不採用を覆す根拠なし。新しい汎用基盤は採らない |

## 4. 最有力案の設計と試作

### 承認に提示する設計

1. 進行中の試合、日程、勝敗/outcome/得点要約、AS証拠は従来の現在データに残す。最初の分割単位は**年度**。1試合単位はkey/manifest/I/O増、月単位は年度移行/過去閲覧との不一致があり、未測定で細分化しない。
2. 春の既存nextSeasonMatchHistoryが作る過年度entryを、未知fieldも含めそのまま年度payloadとする。複製正本は置かない。仮の参照はsaveId/年度/key/内容署名を結び付ける。実writerでは世代も含む既存chunk参照契約を拡張する設計が必要。試作の固定keyを製品へ流用しない。
3. 最初の互換経路では**全年度をfresh read/検査/再展開し、現行のmutable worldとCASをそのまま維持**。無変更の判断を呼出元dirtyだけに任せず、旧公開payloadとの完全比較を必要とする。比較費用が残ることを受け入れる。試作は公開worldを持たないため、この互換性は未検証。
4. 過去閲覧はsaveId/確定世代/年度を指定し、当該年度を検査して新しい可変copyを返す。最近傍年度や最新固定keyへの暗黙fallbackはしない。UIは読込中/取得不能を区別し、空履歴で成功扱いにしない。CareerTableの非同期表示パターンを再利用できるが、そのまま個別I/O最適化とみなさない。
5. 日程は退団/引退/収入日付の検証、過去plan/clubFinancesは春receipt、退団snapshotは契約/receiptの双方向検証へ供給し続ける。閲覧画面から分離しても検証経路を切らない。
6. 正式writerに進むならsaveGenerationsの準備→主root公開→fresh readback→採用/回復を拡張する。career世代と主予備rootを同時に保護し、既存archive pin/lock/保守的GCの規約を再利用する。今回GCや新しい所有権frameworkは実装しない。
7. 旧5/6 readerが参照objectを空履歴として誤読しない世代fence、旧保存/backup/rollback/career移行/持出し保存を設計する。現在の世代6へ参照objectを挿入しない。現行の過年度5年保持上限を長期全記録保持に置き換えるには、過去参照を保全する別の承認が必要。今回履歴を落とす処理はない。

### 隔離試作の測定範囲

[probe.mjs](./probe.mjs)は製品writer/loaderを呼ばず、専用fake-indexeddbを使う。flat=現行matchHistory相当の一括payload、yearly=現在分+年度参照+変更のない年度payload。主/予備相当の3世代を保持する。**製品の保存形式/CAS/呼出回数の実装ではない。**

回収済み入力の過年度archiveは空なので、既存helperがその入力から作る142試合分のarchive entryを0/1/3/5 block保持して比較した。同じ内容に異なる年度ラベルを付けた**表現比較用の合成負荷**で、正式な翌春・実3年・未回収raw・10/20年実績ではない。5は現行helperの上限に合わせた。日付/receiptが多年度の正式worldとして有効だとは主張しない。

各負荷でflat/yearlyを別process、3組（組ごと順序反転）、1processに3保存世代。全再利用年度の検査を保存準備とfresh readbackの両方で行い、全履歴1 clone/1完全内容hash照合を維持する。初期partition/署名作成は測定外、年度payload初回書込は別記録。全timeを製品保存の短縮率として使わない。

5 blockのpair1は補助inventory/fixture回収scriptの確認が一部重なったため、元の2標本を`excluded-overlap-*`として保全し、両modeをyearly→flatの順で独立に1組だけ再測定した。最終集計へ元標本を混ぜない。ゲーム・CIの再実行ではない。

数値・全標本・script/元データhashは[results.json](./results.json)。メモリはprocess最大RSS（入力/準備/GC/比較/監査を含む）と明示GC時の保持heapを別記録。ブラウザ/通常操作peak heap/iPhone/物理容量は未測定。

`getRequests`等は診断コードの経路から集計した論理回数・payload量で、製品呼出しの計装値ではない。明示clone1回のほか、IndexedDBの値転送（write1回+get回数分）にも複製がある。fake-IDB内部のclone実呼出し数を測ったものではない。

| 保持過年度block数 | 完全照合対象MB（前後同量） | 3世代値JSON MB flat→yearly | 診断合計ms flat（process中央値の範囲） | yearly（同左） |
|---|---:|---:|---:|---:|
| 0（実入力） | 10.47 | 31.41→31.41 | 1757（1614–2092） | 1971（1739–2197） |
| 1（合成） | 13.97 | 41.90→34.91 | 2219（2208–2472） | 2397（2199–2874） |
| 3（合成） | 20.95 | 62.86→41.90 | 4212（3802–4215） | 4511（3547–4607） |
| 5（合成） | 27.94 | 83.82→48.89 | 6461（6152–6640） | 4968（4863–5576） |

MB=10^6 byte。合計はprepare/write + fresh read/validate + 全clone + 完全hash照合（GC/監査時間を含まない）。各process3世代の中央値→3 process中央値で集約した。5 blockでは全3組で短縮（中央値23.1%減）が見られたが、0/1/3では範囲が重なり安定改善を示さない。初期年度書込は5 blockで別途中央値690ms / 17,470,766 byte、partition/初期署名準備は未計測。完全な移行/初回保存の短縮率ではない。

| 5 block・通常世代あたりの診断 | flat | yearly |
|---|---:|---:|
| 新規row書込量 | 27,941,482 byte | 10,471,628 byte |
| 再利用検査+fresh読込のpayload量 | 27,941,397 byte | 45,412,113 byte |
| get要求 / row検査回数 | 1 / 1 | 11 / 11 |
| 明示的な全clone / 完全内容照合 | 1 / 1 | 1 / 1 |
| clone/完全照合それぞれの対象量 | 27,941,397 byte | 27,941,397 byte |
| 1年度閲覧のpayload量（時間は評価除外） | 27,941,397 byte | 3,494,057 byte |
| 3世代合計値JSON | 83,824,450 byte | 48,885,653 byte（41.7%減） |

| block数 | process最大RSS MiBの範囲 flat→yearly | 明示GC時heap MiB中央値 flat→yearly |
|---|---:|---:|
| 0 | 509.0–519.4 → 505.4–516.1 | 95.7→95.7 |
| 1 | 569.7–591.1 → 558.0–570.1 | 124.2→124.3 |
| 3 | 738.0–796.0 → 620.2–627.3 | 181.3→170.0 |
| 5 | 953.9–978.0 → 712.8–748.1 | 238.4→215.7 |

fake-IDBは保存済み3世代もJS heapに保持し、最後の容量監査も全行を読むため、RSSの低下を製品の通常時peak改善とは判定しない。全clone/照合対象はblock数に比例したまま、yearlyのget/検査は1+2Nに増える。**通常処理の対象量を年数から切り離した検証ではない。** 現行の過年度5年度上限の外（10/20年全保持）は未測定。契約・退団等の無上限の履歴もこの表に含まれない。

全復元内容を既存canonicalHashで一致確認。欠損、古いkey、年度違い、内容改変を拒否し、未知field保全を確認した。日程も完全照合へ含める。これは診断用参照の正しさであり、製品のCAS/多tab競合/破損backup/公開可変性/原子的採用の受入ではない。

### 採否

**年度別参照だけを長期性能対策として製品採用しない。** 重複保存/年度閲覧の対象量は減らせても、完全検証・展開・clone・CASの負荷は残る。通常処理を10/20年でも小さく保つ目的には不足し、互換性移行の費用もある。保存容量対策として単独実装する場合も、別の費用対効果判断と設計承認が必要。

参照を検査せず信用する試作、過去不採用のserializer/codec/キャッシュ、検査回数の削減には進まない。今後の有力方向は「確定詳細の所有元/更新入口を限定し、通常進行へ渡す情報を縮める」設計だが、安全性・性能とも採用可能と確定していない。

## 5. 段階的な実装計画と承認点

| 段階 | 作業・受入 | この依頼での状態 |
|---|---|---|
| 調査/試作 | 分類、既存証拠継承、同一入力の量/回数/時間/RSS/容量、全内容一致 | 本資料。製品採用は見送り |
| 所有権・互換性の設計 | 確定詳細の正本/更新唯一入口、legacy mutable load/汎用commit/Workerとの境界、日程・receipt供給、cold/失効/復旧、世代fence/全履歴保全を具体化。旧3年rawは回収できれば利用し再生成で代用しない | **開発者の方針承認後の別工程**。この報告を根拠に製品変更しない |
| 限定実装 | 承認した1種類/1入口だけを既存保存世代へ接続。主予備・live pin・読込専用copy・既存可変経路を保全。整合性/改変/競合/失敗回復/旧保存/全球歴の回帰と独立レビュー | 未着手。単なる参照化でCASの対象から外さない |
| 受入判断 | 同一実入力で会見/通常試合/契約/年度境界の量・回数・時間・通常時peak・容量を評価し、既存assertion/timeoutと必須CIを維持。効果不足なら撤回 | 未実施。今回のNode表現比較で代替しない |
| 長期/実機 | 実5/10年、複数seed、iPhone、完全バックアップ/復元は既存ROADMAPの別承認 | 今回実行しない |

## 再現・証跡保持

依存は既存lockfileどおり（npm ci）。元ZIPはGitHub run `50984890536` / artifact `17517896936`。期限は既存記録上2027-01-05。回収したZIP/fixtureと今回rawは `/workspace/long-term-data-evidence/` に保持、**このCloudディスク存続中のみ**。恒久バックアップ/元Cloud全回収とは扱わない。小集計・全process標本・ハッシュ・診断scriptをGit対象とし、大型入力/ZIPは含めない。

```sh
python docs/validation/long-term-data-boundaries/recover-fixture.py CI847.zip final.json
node docs/validation/long-term-data-boundaries/inventory.mjs final.json inventory.json
node --expose-gc docs/validation/long-term-data-boundaries/probe.mjs final.json flat-1-0.json flat 1 0
node --expose-gc docs/validation/long-term-data-boundaries/probe.mjs final.json yearly-1-0.json yearly 1 0
# past=0,1,3,5、pair=0,1,2。偶数pair flat→yearly、奇数pair yearly→flat。
python docs/validation/long-term-data-boundaries/summarize.py RAW_DIRECTORY
```

初回smoke2件はsandboxのNode→git子process呼出しで計測結果出力前に失敗。診断のrevision読出しをファイル参照に直し、最終標本と混ぜない。依存取得のsandboxネットワーク失敗は通常の承認付き再実行で解消した。ゲームのテスト/CI/assertion/timeoutは変更していない。

独立レビューでP0/P1なし、P2は2点。閲覧計測はflatの署名計算2回/yearly1回と非対称なため、**viewReadMsを効果判断から除外**しI/O byteだけを使った。probeの`base`はorigin/main参照値なので、今回の実HEAD一致・製品差分ゼロ・対象source SHAを集計で別確認した。将来別checkoutで再測定する際は実HEADを外部から検証/記録する必要がある。レビューは診断・設計の範囲のみで、製品境界の受入ではない。
