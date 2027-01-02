# 同期投影内snapshot試作の撤退と、確定契約履歴分離の承認案

**判断：局所案を撤回し、製品コードへ採用しない。** 通常1試合の正式commit/save/readback/adoptまでを独立process・順序反転3組で比較し、中央値19.86→19.19秒（3.4%減）、各組6.3%/3.5%/0.7%悪化だった。安定した15%以上の改善を満たさない。会見の既存5秒条件も達成したとは言えない。同種の微修正を続けず、以下の構造案を開発者の承認へ提出する。

基準main `5a90270c7d952dc18eab1172c68f1797ff23512f`。公開前の再取得でも同じSHAを確認した。PR #593の検証基盤とは分離する。AGENTS・ROADMAP・ARCHITECTURE、[#593の横断方針](https://github.com/shotaro-hue/baseball-manager/blob/1b4cd91d33d94f0b678c7971822936de57535e6f/docs/validation/long-term-data-boundaries/review593-policy.md)、[既存最終調査](../contract-history-final/README.md)、[所有権/Worker試作](../long-term-data-boundaries/README.md)を継承した。今回の製品src・保存形式・正本・schema1/DB5・公開OFF・既存CI/期限は最終的に不変。5/10年連続運営は実行しない。

## 根本原因と今回の一案

通常試合、会見、契約は`toAnnualState/projectAnnualState`を経由し、確定済み履歴を含む全体の審査・雇用/予算投影を行う。さらに保存前・候補・CAS・fresh readback・採用の各境界で、可変/別世代の入力を改めて審査・複製する。これらは異なる入力の安全性を守る境界であり、回数だけを理由に削れない。全量を繰り返し扱う構造が残り、private snapshotが未実装なこと自体が原因ではない。

既存`validateEconomySave`は既に台帳snapshotを共有し、CPU/回答/春joinには既存batchと留保証明がある。今回の計装でも保存検証1区間の台帳実検査は前後2回/2,118 record訪問で変わらず、支出prepare入口は2→3回だった。新しいsnapshotの構築費用もある。「snapshotを追加すれば未削減の走査を全部消せる」という仮説は成立しなかった。計装はinclusiveであり、時間を加算した因果推定はしない。

試作は**projectAnnualStateの同期一投影**だけに限定した。既存の全入口検査と退団証拠の検査から正規`offseasonDepartures`を作った後、既存`snapshotAnnualSpendingProposals`を使って後半の検査・雇用/予算/floor投影へ渡した。公開返却には元のterms・未知fieldを戻し、変更されたfloor値だけを反映する。新しい汎用cache、永続検証済flag、world owner、保存形式は追加していない。候補/保存/readbackの検査も省略していない。

最初の入口直後配置では、退団済み2選手の大きな保持更改計画を正規退団投影より先に集計して正常入力を拒否することを独立担当が再現した。正規証拠検査後へ配置を直し、正常/改変拒否を対で確認した。これは同一案の安全な配置修正であり、別の局所案の連続試作ではない。最終候補source SHA256は`a06bab818e03ef7f0fc9a6e9b736103ad5fc8b2f110ae2dffd3177881f36436e`。

基準側の実checkout HEADは計測時の`1b4cd91`/`9e832a8`だが、製品src treeは両方ともmain `5a90270c`と同じ`6b26752e9886ff12de437d3059ef8a37f0826a4f`である。候補はmain `5a90270c`上の未commit試作で、上記source SHAと保存patchで特定する。文書や検証runnerのHEAD差を製品差と混同しない。

## 同一入力の実測

入力は既存CI847 artifact `17517896936`（run `50984890536`）を再回収し、既存extractorでZIP/fixtureのbyte・SHA256を照合した`final.json`。33,313,071 byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9`。1年目142試合後の既存入力であり、r566や実3年の代わりではない。新しい連続シーズンは生成しない。

通常試合は既存probeの正式Worker handler、候補検査、打球seal、commit/CAS、保存、fresh readback、adoptを通す。初期fixture保存/復元と事後cold fingerprintは計時外。Node/fake-IDBでありnative IPC、UI、iPhoneの測定ではない。各modeを別processで直列実行し、pair 2は順序反転した。Cloud hostを専有する実機ベンチマークではなく、短い別検証の影響も完全には排除できない。小差を安定した高速化と認定しない。

| 組 | 順序 | 基準ms | 候補ms | 操作全体短縮 |
|---|---|---:|---:|---:|
| 1 | 基準→候補 | 19,863.9 | 18,608.1 | 6.3% |
| 2 | 候補→基準 | 19,971.1 | 19,267.4 | 3.5% |
| 3 | 基準→候補 | 19,057.9 | 19,191.5 | −0.7% |
| 中央値 | | 19,863.9 | 19,191.5 | **3.4%** |

全6標本で入力SHAと全world fingerprintが一致し、正式保存→cold後のfingerprint/contractEconomyも一致した。世代ID等を含む生JSON hashは一致条件にせず、既存fingerprintの除外範囲を維持する。rootだけで完全バックアップ受入とはしない。回収JSONに元の打球DBがなく、flushは既存同様`ok:false, scope:head`である。この欠測を完全な全打球受入へ読み替えない。

補足の代表経路は各**一組のみ**であり、安定改善の根拠には使わない。

| 対照 | 基準→候補 | 整合性・限界 |
|---|---|---|
| 会見：実React Hook/CAS/保存完了 | 回答14,778.6→14,382.4ms、ready含む全体15,926.0→15,585.4ms | 結果hash同一・主root公開各1回。既存press-trigger probe再利用。約2.7%の回答短縮からnative CIの5秒達成を主張しない |
| 更改1件：既存合成冬＋CPU処理後、reducer＋圧縮保存 | 5,269.8→4,811.3ms | 全world fingerprint/保存復元一致。一組約8.7%で、安定改善とはしない。既存resourceWorld(1)＋正式CPU reducerを1回だけ再利用、実プレイ/実r566ではない |

通常試合のcommitは約13〜14秒を占め、今回の同期投影だけでは保存・CAS・readback/adoptを含む残負荷を変えられない。commit内には審査・比較・clone・codecが重なり、単なる物理writeとはしない。最大RSSの分布は重なり、メモリ改善も主張しない。過去r566の80.53秒との条件差から劣化率や本案の長期効果を推定しない。

[results.json](./results.json)に全完了標本、source/probe hash、区間値・RSS・欠測を保持する。初期の予備game一組、入口配置の計装、同時実行された計装時間は採否から除外した。既存probeのstats参照が後段assertで変わる問題を避けるため、[派生probe](./probe.mjs)は区間終了時にcountsをcopyする。#592の不採用overlayは削除し再実行を拒否する。3組の未計装gameは既存probeそのものを使用した。

## 安全性と互換性の確認

候補に対して関連6ファイル134件成功。新規5件は、正規退団後の保持計画、退団証拠改変拒否、v1/v2の公開可変性/未知Date field、前回成功後の可変入力改変とJSON復元後改変の再検査を扱う。初回の追加v1テストでv2専用FA根拠を残した不正fixtureを作った失敗は、製品回帰とせずテスト入力を修正して再実行した。

独立担当は初期配置の拒否を再現し、最終配置で正常/拒否・未知field/公開可変性・全境界維持を確認、追加の確定P2以上なし。性能採用は別判断として留保した。最終の文書/全標本/撤退判断も独立確認し、追加の確定P2以上なし。効果不足を確認したため、製品差分と追加testは[rejected.patch](./rejected.patch)へ保存し、srcを基準mainのbyteへ戻した。型/正本/形式/DB/保存互換に変更はない。未採用候補を必須CI合格で受け入れたとは言わない。

この文書PRの最新HEAD必須CIと、#593の最新CIは各PR本文を正本とする。CI881の会見5秒9失敗・30分中断を成功に読み替えず、既存テスト/assert/timeout/retryを変更しない。無根拠の全CI再実行は行わない。

## 構造的改善への移行案（未承認・未実装）

**次の優先対象は確定契約・解決留保・取引の参照閉包を分離すること。** 単なる年度別matchHistory参照やWorker転送削減は再試作しない。既往の転送約36%減でも正式保存22.54→22.54秒だった結果を継承する。今回の操作全体でもcommit負荷が残るため、計算側だけでなくwriter/readbackでの全履歴再展開を含めた設計が必要である。

### 承認を求める限定範囲

対象を確定契約・解決留保・取引の**一つの不変履歴集合**とする。現役能力/当年成績や全careerを同時に再設計しない。論理上の正本は従来の正式台帳/取引記録の集合を維持し、物理表現を「確定payload＋現在必要な参照閉包」へ分ける設計・隔離writer/reader試作から始める。製品の新保存形式導入は、この方針と移行を承認してから行う。

- 現在/将来の雇用・保証債務・未解決留保・加入待ち・補償・過去予算/退団/春/収入receiptが参照する契約はlive閉包へ残す。endSeasonや現在所属だけでは分類しない。取消/再提示/契約/取引/解除合意IDの再利用拒否に必要な索引を全歴史から構成する。
- 確定payloadには原文/未知field/順序を含む正式記録を一度だけ保存し、saveId・確定世代・key・完全性証明に束縛する。現在向け投影や索引は再構築可能な従属物とし、別の確定台帳を作らない。根拠のない行削除・保持年数短縮はしない。
- 読込時のfresh全履歴検査から所有する不変payloadを確立し、通常操作は閉包と新差分を審査する。公開mutable/cold/Worker値・revision/dirty・永続verified flagを信頼根拠にしない。改変可能なAPIへはcopyを返し、不変性を確立できない経路は既存全量経路へ戻す。
- 保存では既存世代の準備→root公開→fresh readback→採用/復旧を維持する。再利用参照が指すpayloadのfresh完全性確認を省かず、検証結果を別candidate/外部rootへ暗黙共有しない。全履歴を旧形式へ毎回展開する互換writerだけで効果を主張しない。

### 効果・コスト・破損リスクと移行

期待効果は、通常のclone/転送/投影と保存の対象を閉包＋新差分へ限定し、無上限履歴の同じ意味検査を反復する範囲を減らすこと。**短縮率は未評価で、15%や5秒の達成を約束しない。** 同期snapshot一案よりコストは大きく、共通取引・Worker・保存世代/旧loader・復旧・backup/GCの各境界に変更が及ぶ。以下を実装前に仕様化する。

1. 旧セーブはreadで勝手に移行せず、原本を保持して隔離copyで全履歴・ID索引・閉包を作り、旧結果との完全照合後に明示移行する。旧欠測を推定補完しない。新形式を旧reader/writerが部分読込・上書きしない世代fenceとstorage epochを設計する。
2. 主/予備全世代・参照payload・打球receipt/全careerとの世代整合を維持する。rootだけで復元済みにしない。pin/lock/保守的GCを再利用し、共有payloadの早期削除を防ぐ。
3. 失敗前後、root公開後ack失敗、quota、削除、複数tab/Workerの古い応答、旧世代fallbackで閉包と履歴が混合しない。終了契約の保証や双方向receipt参照を落とすと誤予算/重複成立を生むため、最優先の拒否回帰とする。
4. 互換API/完全backup/旧世代復元を含め原文・未知fieldまで比較する。新しい集計正本や履歴の二重保存で逃げない。参照構造の導入自体を速度改善とは扱わない。

### 受入・撤退

通常試合・更改・会見を同一実入力/同一操作で各3組以上、順序反転し、全操作の安定15%以上と既存5秒/全CI条件を満たすことを採用目安とする。計装時間と未計装操作時間、bytes削減と速度を分ける。全5store/LS・主予備・全履歴・正常/重要拒否・旧形式/cold/失敗復旧の結果が一致することを必須とする。実r566が未回収ならその規模の受入は未達とし、新save/合成で代替しない。

効果不足、完全性確認/隔離/展開の費用が相殺、閉包の参照漏れ、旧reader拒否や復旧が不完全、完全バックアップ/実入力が確保できない場合は製品採用を止める。条件を緩める小修正を連打しない。新形式の隔離試作自体にも開発者承認を求める。

通算summary/recent3年/全career世代は既存実装を維持する。個人球歴I/Oは1人閲覧でも全chunk展開で未最適化だが、今回の共通commitの主要負荷と定量帰属できていない。選手単位のpayload/索引は別の形式移行となるため後順位。保存時の全career検査を単に省く案にはしない。

## 再現・保全・#593マージ条件

既存lockfileで依存を用意し、既存extractorでCI847 ZIP/fixture SHAを照合する。比較用の隔離checkoutでのみ`rejected.patch`を適用し、製品へ採用しない。

```sh
python docs/validation/long-term-data-boundaries/recover-fixture.py CI847.zip final.json
# BASE=基準mainと同一製品source、TRIAL=隔離checkout＋rejected.patch
node --expose-gc docs/validation/operation-contract-snapshot/probe.mjs "$BASE" game final.json before.json
node --expose-gc docs/validation/operation-contract-snapshot/probe.mjs "$TRIAL" game final.json trial.json
# 上記を順序反転して3組。--countsは別のprocessで実行し時間比較に混ぜない。
node --expose-gc docs/validation/press-trigger/probe.mjs "$TRIAL" final.json press.json trial derived hub
```

raw ZIP/world/log・全出力と元試作sourceは`/workspace/perf-operation-evidence/`、保持はこのCloud disk存続中のみで外部永続バックアップではない。Gitは小集計/全完了標本/再現source/不採用patchを保持する。既存raw・セーブは削除しない。

#593のHOLD反復証跡は別コミット`9e832a8`で初回/変化/最終へ制限し、同内容書込失敗警告も抑制、独立レビュー済み。原r566/元rawは確認できたローカル/接続先から未回収、永続保全未成立、新saveで代替しない。正式STOP・5年未完了・一般annual公開OFFを維持する。マージ判断には、HOLD回帰/独立レビュー完了に加え最新HEAD必須CIの成立、製品性能変更が必要なら別PRの承認/取り込み後に#593を再評価することが必要。マージと正式再開は別で、正式再開には原本回収・外部永続保全・元環境の容量/有限区間予算成立が先。自動マージしない。
