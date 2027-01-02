# 長期運営のデータ処理構造 — 調査・設計・隔離試作

**#593後の限定製品試作:** [同期投影内snapshotの3組比較・撤退・構造案の承認条件](../operation-contract-snapshot/README.md)。既存snapshotを一投影内へ接続したが、通常1試合全体は中央値3.4%減で安定15%に届かず製品採用しない。保存/正本変更は実装前承認とする。

**続編:** #588後の所有権・実Worker/commit試作は末尾の「#588後の続編」を参照。以下の1〜5は#588の年度別保存調査として保持し、再測定していない。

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

## #588後の続編：所有する履歴を通常処理から分ける実経路試作

起点は#588マージ後main `627bad3a305af846f25ea3c873e4abc963b1d0e4`。上記の年度別保存比較を繰り返さず、**同じ年度集合の通常試合・通常commit**でruntimeの処理範囲を変える。製品src/保存形式/正本/CAS/Worker protocol/一般annual公開状態は変更しない。[owned-path.mjs](./owned-path.mjs)は診断時だけVite SSRの読み込むsourceを変換し、実producer・Workerハンドラ・commit/回復・旧形式writer/loaderを使う。製品への導入とは別である。

### 所有権と接続経路

| 境界 | 候補の構造と確認した実コード経路 |
|---|---|
| 初期化/正本 | 旧形式の正式save→load→validateEconomySave後、限定経路の所有者closureが過年度entry全体を私有cloneしdeep freeze。固定の全内容期待値も所有。旧mutable worldから参照markerだけで自動昇格させない。現行永続正本は既存世代chunkのまま |
| 現役データ | world.scheduleArchiveにはyear/日程/未知meta/結果要約を残す。過年度gameResultsMapのlog/inningSummary/oppTeamとmyTeamResultsMapの詳細を通常worldに渡さない。元entry全体を所有するため、未知field・非表示情報も保存/閲覧で復元する |
| 更新入口 | 年度集合不変の間は過年度payloadを更新するAPIを作らない。marker/日程/要約/順序/年度/件数を所有者が固定projectionと全比較する。呼出元dirty/revision/ref署名だけは信用しない。正式な春の追加/5年sliceは今回の所有者では拒否、別のproducer境界設計が必要 |
| Worker | useGameState.commitAnnualGameRequest → useSeasonFlow.runAnnualGames → seasonBatchWorker.START → validateSeasonProgressStart → produceAnnualGames → validateAnnualGameCandidate → DONE。小さいsnapshotを送り、既存task/session/save/revision protocolに加えmain所有者が返却projectionを完全比較。Workerへ私有詳細/更新権限は送らない |
| clone/CAS | useGameState.commitEconomyOperationが渡すworldを所有projectionに限定し、commitEconomyCandidate入口clone・adoptionContent・adopt確認で小worldを処理。現在のmutable全world経路をこの方式へ無条件に置換しない。通常試合producer内部のstructuredClone(snapshot)も小さくなる |
| 旧形式での保存 | 診断overlayのsaveGameImpl入口で所有者が詳細の**独立mutable copy**を渡す。以降sanitize/prepareGeneration/root公開/主予備/旧loaderをそのまま実行。markerは保存しない。互換性のためwriterコピー/全履歴書込を残す選択で、保存I/O削減の設計ではない |
| fresh readback/回復 | readPublishedEconomyのstrict hydrateと既存validate後に、全過年度entryを**初期の固定期待値**と比較し、成功した時だけproject。readbackから期待値を再定義しない。実際のcommit/adopt/recoverEconomyCommitを通す。fresh root/chunk読込を省かない |
| 参照/閲覧 | saveId/epoch/所有session/原rootと結び付いたclosureをmain側が選ぶ。public markerは権限ではない。閲覧とwriterへはcloneを返し、私有原本を外へ返さない。キャッシュ/新しい永続store/年度別保存形式は追加しない |
| 失効 | base root → 自己公開pending root → fixed期待値でreadback確認 → adopt完了でbase更新。失敗後はpendingを固定して既存回復だけを許す。任意の新rootを許可しない。session/storage違い、削除、外部root変更、明示revokeで失効。診断では単調root/delete epochも照合し、削除→同raw復元のABAを拒否 |

診断の単調epochはfake storage wrapperの観測であり、実ストレージ/複数タブへの失効接続が完成したという意味ではない。製品では既存deletionEpochs/progress session/save lock、外部変更観測、自己公開/回復との接続を実装して検証する必要がある。現役の試合詳細・AS証拠、退団/引退/収入の日程検査、契約/金融/年度移行証拠は変更しない。

### 実行と測定の区別

入力は既に回収済みのCI847 fixture（SHA256既往一致）。0年度は実入力そのもの、5年度は#588と同じ既存helperの142試合entryを繰り返す合成負荷。新しい実3年データを生成していない。0年度は各mode/操作1 processの制御確認、5年度は各3独立process、組ごと順序反転。1年度は安全性専用で、時間比較へ混ぜない。

- Worker操作は実seasonBatchWorkerハンドラ・最終公式戦1試合・正式候補validator。既存seeded helper/固定観測時刻を使用。Node message shimで送受信をstructuredCloneし、postMessage引数のJSON相当byteを観測する。**native browser Workerの転送byte列/レイテンシ/別realm隔離は未測定**。
- commit操作は実reduceAnnualPress→commitEconomyCandidate→旧形式save→fresh readback→adopt。会見のUI待ち時間ではなく、通常commit代表例として使用する。試合計算も別に検証し、会見CIだけを目的にしない。
- 時間/メモリは計装なし、clone/CAS対象量・DB get/validate回数は別の計装付き実行。後者の時間を改善率へ使わない。cloneはglobal structuredClone（fake-IDB内部/ledgerを含む）への入力JSON相当量であり、実機の割当byteではない。CASは実adoptionContentの返す完全canonical値のUTF-8 byteを数える。
- JSONの`counts:false`標本にあるclone/CAS/DB計数の空配列・0は計装OFFを表し、実測0回ではない。処理量の比較には`countRecords`だけを使う。
- 私有archive/固定fullProof文字列の保持、保存展開時の全コピー、fresh readbackの全archive比較を残負荷へ含める。初期save/load・所有者構築時間、native browser操作、通常時peak heapは未測定。RSSは入力/初期化/最後のcold照合も含むprocess高水位、heapは操作後明示GCのcheckpointである。

処理結果は既存fingerprintWorld（transport/世代metadataを除き既存保存仕様で正規化する全component）の一致で比較し、全過年度entryは別途canonicalHashを完全一致照合する。保存byte列やランダムな世代metadataの一致は主張しない。旧形式保存の容量削減は今回測定していない。

| 5年度合成負荷・計装付き実経路 | flat | owned |
|---|---:|---:|
| 通常world / そのうち過年度情報 | 47.49 / 17.47 MB | 30.42 / 0.406 MB |
| Worker要求 / DONEのJSON相当量 | 47.49 / 47.60 MB | 30.42 / 30.54 MB（各約35.9%減） |
| Worker操作の全clone入力総量 / 回数 | 163.21 MB / 5193 | 112.02 MB / 5193（量31.4%減） |
| commit入口の候補clone対象 | 47,487,784 byte | 30,423,209 byte |
| commit操作の全clone入力総量 / 回数 | 216.93 MB / 6414 | 218.15 MB / 6417（量0.56%増） |
| commitのadoptionContent完全CAS総量 / 回数 | 284.92 MB / 6 | 182.53 MB / 6（量35.9%減） |
| 所有者による追加の全過年度readback比較 | なし | 34.94 MB / 2 |
| 保存中matchHistoryのget / validateRow | 4 / 4 | 4 / 4 |

MB=10^6 byte。Worker操作にcommit/CASは含めない（その経路のCASは対象外）。commitの新たなwriter全詳細copy（17.47MB）とreadback projection copy2回により、**commit全clone量は減らない**。従来chunk検査4回は維持し、所有者の全内容比較を追加している。局所projection比較の回数は未計装なので、CASだけを全検証量の改善率へ読み替えない。

CAS6回は今回の同期bindingsを使うNode commit境界で前後同じ。実Hookの追加canAdopt/React観測を含む#587のUI観測7回とは区間が異なり、既存検査を6回へ削減したものではない。

| 計装なし・5年度合成 | flat中央値（最小–最大） | owned中央値（最小–最大） |
|---|---:|---:|
| 実Worker通常試合+正式候補検証 ms | 7443（7255–7490） | 6468（6037–6674） |
| 実reducer+commit/save/readback/adopt ms | 24714（22892–26817） | 23193（19407–24608） |
| Worker操作後の保持heap MiB | 326.08 | 331.50 |
| commit操作後の保持heap MiB | 370.81 | 376.32 |
| Worker process最大RSS MiBの範囲 | 1186.7–1206.1 | 1166.9–1218.3 |
| commit process最大RSS MiBの範囲 | 1257.4–1299.5 | 1139.6–1224.0 |

Workerは全3組で短縮、中央値13.1%減。ただし合成負荷/Node handler shimの所見で実プレイ改善率ではない。commitは全3組で短縮したが範囲が重なり、安定した短縮率を確定しない。私有archive/期待文字列の常駐により保持heapは約5.4/5.5MiB増えた。process RSSとcheckpointから通常時peak改善・メモリ非悪化を主張しない。

過年度0の制御（各1process）はWorker6632→6395ms、commit13640→14316ms。通常world量は前後同じ30,017,146 byte。少数標本なので改善/回帰の率は確定しない。全16時間標本、4計装標本で対応する既存fingerprintの576componentが一致し、全過年度entryのhashも一致。初期化/ブラウザ/実多年度の数値を補完していない。

安全性の検証は、ref/日程/要約/Worker返却改変、全履歴worldのなりすまし、私有原本から独立した閲覧/writerコピー、foreign root、session、await中削除、非観測のdelete/root ABA、失効後再利用拒否を対象とする。実commitの公開後adopt応答失敗→既存回復、所有者を外した旧loaderによる破損primary/chunkからのbackup復元も別に確認する。直接owner.readbackへ改変値を渡す拒否試験と、保存中の破損注入は同一ではなく、後者は未実施。

旧世代5/legacy形式の新しい境界試験、持出し保存、実ブラウザ主予備/多tab試験は未実施。既存reader/writerを変えずmarkerを保存しないことが互換性の設計根拠であり、それらの受入を免除するものではない。所有projectionの局所照合回数は未計装（実行は確認）、DB get/validateRowと全内容readbackの回数と分ける。

独立レビューで指摘されたraw値pollのみのABA失効漏れを診断内の単調epochと拒否例で補修し、最初の計測開始分は除外保全した。修正後の再レビューで追加P0〜P2なし。製品境界の受入済みとは扱わない。

最終独立レビューでも、16時間標本・4計装標本・2安全性標本、source/overlay hash、表とJSON、通常save前deopt・非同期閲覧・React採用待ち/remount回復の次PR条件を再確認し、追加P0〜P2なし。ローカルは診断の実行・構文・リンク・raw manifest・製品差分0を確認した。製品build/単体/E2Eのローカル反復は行わず、PRの自動CI結果は別途最新HEADで扱う。

### 判断・次PRの限定範囲

**判断: Worker/CASの処理範囲を縮める限定実装の設計として採用を推奨する。製品への導入は未承認・未着手。** 通常処理で詳細を本当に外せることと結果一致は確認できた。一方、全保存のclone/メモリ改善案としては採用しない。旧形式I/Oを残すため保存全体の効果は限定的で、常駐私有コピーにも費用がある。以下の限定範囲と未検証境界の受入を開発者が承認する前に製品へ接続しない。一般的な長期負荷対策の完成、複数タブ/React/実機の安全性確認済みとは扱わない。

製品の限定実装を承認する場合の範囲は、**年度集合不変の内部annual通常操作の所有projection、通常試合Worker往復、同じownerを受け渡すcommit/readback、必要時の旧mutable経路への明示的な全詳細コピー**とする。製品に診断用global/transform/storage wrapperを持ち込まず、main側の限定contextで所有者を渡す。旧保存形式/世代5・6/主予備/career/打球pinを維持し、新store/汎用所有権基盤/キャッシュ/契約分離を追加しない。春追加の専用producerへ拡大する前は所有者を明示的に終了し既存経路へ戻す設計を先に確定する。

具体的な接続範囲は、useGameStateの内部snapshot/commit bindingsとcold hydrate、useSeasonFlowのWorker要求/返却確認、saveloadの限定context受渡し、ScheduleTab/HubContentRouterの過去結果閲覧selectorとする。現在直接読む過去box/logをselector経由のcopy読込へ接続し、取得不能を空結果にしない。従来の公開mutable getter/汎用commit/任意setterは丸ごと小worldへ置換せず、旧契約が必要な時点で全詳細copyを明示的に戻してownerをrevokeする。以降は既存の全内容CASへ戻す。新経路のUI表示・React lifecycle・旧可変APIとの混用は今回のNode診断では未検証。

最初のfast pathは**保存済みでdirtyのないbase、保存queue/他の処理が空の状態**に限る。commitEconomyOperationのflushPendingBase→queueSave(base)や通常autosave/enqueueSaveGameは今回のowner公開callbackへ未接続なので、新規の通常save開始/dirty検出時は**計算前に全詳細をcopyして旧経路へ戻す**方針を選ぶ。既存barrier内のpending owned commitは自己公開/採用/回復まで保持し、後続autosaveでそのrootを進めない。通常saveすべてにowner遷移を追加する拡大はしない。再昇格は新たなstrict cold load時だけ。dirty base flush・autosave重なり・Worker中のdeopt要求も次PRの必須受入とする。

過去モーダルの読込中にセーブ/年度/session切替・削除/remountがあれば、遅延した詳細応答を表示しない。実HookのadoptはReact commitの観測待ち（既存10秒timeout）があるため、pending ownerをack回復まで保持する。remount後は旧ownerを使い回さず、recoverLoadedEconomyCommitのstrict load/handoffで新所有者を作る。これらも同期bindingsの今回試験では未検証。

受入は、既存公開mutable full worldのnested改変検知を保ったまま新経路の不正ref/日程/要約/旧task/削除/remount/失効/複数タブ/公開前後変化を拒否すること、実storageで保存中破損readback/主予備回復/公開後ack回復を通すこと、旧readerに従来形式で完全復元できること、同一実入力で全結果一致と量削減を再確認し通常時peak/初期化費も評価すること。既存assertion/timeout/必須CIを削減しない。改善不足・安全性未成立なら製品採用しない。

### 増え続けるデータへの適用と次の優先対象

過年度試合詳細は最大5年度なので、今回の削減だけで10/20年の負荷を抑え切れるとは言わない。**次の優先対象は確定済み契約・取引履歴の参照閉包の設計**とする。実3年の春の取引2705→4286→6942件、台帳2099→2481→3387件と増え、#585/#586が全履歴反復を既存private snapshot/batchで抑えた根拠を再利用できる。今回その全面分離は実装しない。

今回のclosureを無上限履歴へそのまま適用すると、私有payloadとfullProofの保持自体が年数に比例する。通常処理のclone/CAS対象を縮めても、長期メモリ使用量を一定にする設計にはならない。契約への適用には、必要な参照閉包/証拠だけを現役へ残し、確定payloadを常駐させない所有/検証契約を別途設計する必要がある。今回のin-memory保持を汎用基盤として展開しない。

| データ | 適用の可能性と先に満たす条件 |
|---|---|
| 確定契約/取引 | private immutable recordの既存基盤を再利用しやすい。ただし有効/将来保証債務/未解決留保/replay・ID衝突/加入・退団の参照閉包を現役側へ保持する。単なるendSeason/closedThroughSeasonフィルタは禁止。初期/最終の全面審査を省く許可ではない |
| 退団/引退選手 | 確定snapshot所有と閲覧copyは類似するが、現行validatorはreceipt/元契約/market/teams.historyと双方向に全内容照合する。小さな証拠への移行契約なしに閲覧専用化できない |
| 金融/年度移行 | 年度payloadは固まりやすいが、spring finance/draft proof・収入補助枠/過去日程・二軍署名等の検証先がある。参照先の所有権とcold完全性を先に定義する必要があり、今回のmarker形式を汎用化しない |

今回の大型raw/計測logは `/workspace/owned-past-evidence/`、保持はこのCloudディスク存続中のみ。前回のfixture/rawは保持したまま。結果・元source/overlay hash・全標本は[owned-results.json](./owned-results.json)へ集約する。実3/5/10年連続運営、一般annual公開、製品保存形式/正本変更、マージ/自動マージは行わない。

```sh
# 最新mainの依存を使い、ユーザーの保存とは別のfake-IDBで実行
NODE_ENV=production node --expose-gc docs/validation/long-term-data-boundaries/owned-path.mjs \
  /workspace/long-term-data-evidence/final.json out.json owned worker 5 0
# flat|owned × worker|commit、5年度はpair0/1/2で順序反転。--countsは別実行。
# --safetyは1年度で別実行。前回のprobe.mjsは再実行しない。
```

## #589後の続編

[Worker往復限定試作・採否](./worker-only-trial.md)：通信量は約36%減少したが、正式保存までの時間短縮は安定しなかったため製品採用を見送る。試作差分・診断・全標本を保持し、次は無上限の確定契約・取引履歴の残コストを優先する。
