# Phase 2-E — 5年間連続運営検証

## PR #593 再レビュー（2027-01-01）

[保全・停止・共通更改検証・再構築・6分類の実測・CI879調査](./review593/README.md)を追加した。正式r566とSTOPは保持し、容量不足のため運営は再開しない。現在の5年runnerは排他controller経由とし、以下の直接起動例は初期着手時の履歴。現行の再構築/STOP保持inspectはリンク先を使う。製品src/保存形式/既存期限は不変。最新HEADの必須CI結果はPRを正本とする。

## 現在の保全停止（2026-12-31）

正式セーブは2028年offseason/day144/turn0の **r566**。2026〜2027年各143試合/PSと2回の年度移行、2028年全12球団143試合/PS20試合、必須7/15境界まで成立し、更改提示57件を保存した。3回目の年度移行・2029/2030年・2031年開幕保存/完全終了/復元/次戦・全16地点×3世代の最終監査は未達。**5年未完了で、10年着手は保留。**

[停止時の年度別集計](./progress-through-2028-renewal-stop.json)と[容量P2・正式保存・再開条件](./capacity-stop-2028-renewal.json)を最新状態とする。下記の過去の「再開中」記述は当時の履歴。現STOPは容量方針が成立するまで保持する。

更改の既存30秒失敗後は、明示flag/同attemptのread-only180秒観測で実region消失・保存success・queue idleを確認しても元errorを再throwした。既存controllerが閉copy/nativeでexact pending proposal/金額/年数/base/revision+1・取引/留保各+1/他count不変・過去公式11hash・全12球団143日分・元manifest/product不変を確認した回だけ、保存済み提示を繰り返さず通常UIへ進んだ。実r559→560以降の証拠をrawに保持する。これは失敗した待機を成功と扱うものでも、保存処理単体の時間計測でもない。

直近attempt52〜57の画像・runner・失敗/観測JSONは6,336,512B、probe archive類98,304B、約42分の監視logは127,207B増加した。残余約1.4MBの固定予測に対し、今後の16MiB証跡見込みを実測頻度で満たす根拠がなく、独立レビューでP2となった。保持済み量は現在の空きに含まれ、再加算して不足額を作らない。1GiB安全余裕・監査copy32MiB余裕・既存検査/期限は維持し、原本や証跡を削って継続しない。追加容量の計画目安は1GiB以上だが、実測に基づく再評価が必要で完走保証ではない。

STOPを書いた後、controller/validator/browserが静止・終了したことを確認。STOPを残した別copy/inspect-only（GM flagなし）の正式primary読込でr566・13hash/count不変・全12球団143日分・元profile不変を確認し、停止時の次提示は未保存と確定した。読取結果は再開や全工程容量の合格に使わない。成功したprobe reportは実展開照合archiveに保全し、派生copyだけ回収した。監視logの無制限増加を防ぐためMONITOR-DONEを記録し、当該serverも停止。原本・全checkpoint・失敗・計測・元STOPは保持している。

停止時のfull summaryは元byteを検証済みarchiveへ保全した。既存の2028年度末集計と全league/restoreが完全一致したため、Git内の途中集計はその参照と新しい年度値/最終地点に絞る。full attempts/failures/observations/manifestはarchiveと元reportにすべて残り、欠測を0や推測値で補わない。raw保持期間はCloud disk存続期間で、永久external backupではない。

実装HEAD b7b79956のCI878は必須20/20成功。実装レビューに追加P0〜P2はなく、容量P2のみ未解決。最終文書HEADのCIはPRを正本とする。保全停止の文書追加ではゲームのlocal build/単体/E2Eを重ねず、差分・参照・保存証拠を確認する。


開始mainは `5a90270c7d952dc18eab1172c68f1797ff23512f`（#592 merge）。AGENTS、ROADMAP、[実3年](../phase2d-three-year-played/README.md)と[再統合](../phase2d-three-year-played/reintegration.md)、[#592](../contract-history-final/README.md)を確認。旧実3年の完全な閉profile・全5storeは本環境にもなく、既存の未回収判定を継承する。打球DBを欠くCI847のJSONを完全セーブとして使わず、正式constructorの新規ゲームから2026〜2030年を連続運営する。

## 範囲と再現

seed20261129、読売ジャイアンツ、内部検証入口 `/baseball-manager/e2e/fixtures/phase1d/index.html?new`。一般annual公開OFF・schema1/DB5・既存セーブ形式を維持。年・金額・能力・所属・成績の直接改変なし。承認済みの旧3年GM方針（毎春一括自動編成、引退受入、要求100%単年更改、2026年だけ低要求額の合法2年契約2人、ポスティング拒否、任意FA/トレードなし、金銭補償、ドラフト委任、正式新人条件、打撃Lv1と球場Lv1）を同じUIで適用する。

```sh
npm ci
npx playwright install chromium
npm run dev -- --host 0.0.0.0 --port 5173
node scripts/validate-phase1f-browser.mjs /workspace/phase2e/browser --years=5 --batch-cap=10 --gm-policy-approved --archive-closed-profiles
# 正式保存を確認して同一out/activeProfileから再開
node scripts/validate-phase1f-browser.mjs /workspace/phase2e/browser --years=5 --resume --inspect-only --export-world
node scripts/validate-phase1f-browser.mjs /workspace/phase2e/browser --years=5 --resume --gm-policy-approved --archive-closed-profiles
node scripts/verify-phase1f-checkpoints.mjs /workspace/phase2e/browser --archive-copies
python3 docs/validation/phase2e-five-year-played/summarize.py /workspace/phase2e docs/validation/phase2e-five-year-played/summary.json
```

既存1/3年モードを維持し、5年だけ10試合を既定とする。再開例ではbatch-capを省略し、reportに保存された上限を維持する（本runは2028年途中から5）。10年指定は拒否する。15境界（各年の年度末・翌春・翌年初戦）では正式保存後にChromiumを完全終了し、閉profileコピーの全5store/LS hash、13項目、全world fingerprint、全球歴SHA、同一saveIdを照合する。監査は最終2031年次戦保存地点を加えた16地点×主/予備2世代。既存の所属・給与・過年度成績・PS・順位・二軍・試合履歴・退団・契約台帳/取引/回答/予算の累積保全検査を維持する。

## 計測と保全

測定の単位・対象は旧3年と同じ。`gameBatches.wallMs` はUI操作・保存・Hub処理・観測を含む。`restores.wallMs` は観測・終了・コピー・起動・復元全体。監査コピー上の追加正式save/loadは元操作と別測定。世界JSON、LSのUTF-16 byte、全5storeのvalue JSON byte、物理ディスク容量を区別する。Chromium合算RSSは共有pageの重複を含み、瞬間値はpeakを保証しない。Node累積maxRSSはprocessごと。実iPhoneや物理バックアップへの外挿はしない。

5年の主要地点だけ既存 `rosterSummary` / 正式支出投影を読み取り再利用し、全12球団の人数・役割・年齢・能力分布・育成・成績・財務・年度別支出を記録する。編成のdry-run結果は読取専用の既存自動編成診断であり、保存への強制反映ではない。初期所属選手との差を新人指名数と混同しない。既存監査の読み取り結果へ全球団の戦績/不成立outcome件数と、春の正式新人留保（合意年度・球団・選手ID・登録区分・年俸・resolution）を追加する。新人の実加入はacceptedを集計し、forfeit件数は不戦勝側にも計上されるため編成不能球団数と同一視しない。既存assertion・保存比較は維持し、この追加の独立レビューでP0〜P2指摘なし。

Linux Cloudのcgroup上限は8GiB。別terminalで `python3 docs/validation/phase2e-five-year-played/monitor.py` を実行し、検証終了時は `/workspace/phase2e/MONITOR-DONE` を作成する。5秒間隔の[monitor.py](./monitor.py)が使用量・inactive file・空きディスク・OOMカウンタを記録する。実行中は `/workspace/phase2e/resources.jsonl`。768MiB未満のメモリ余裕または1GiB未満の空きディスクでSTOPを要求し、runnerは保存queue静止後に停止する。profileコピー前には必要コピー容量に加えて1GiBを確保。監査も同じ事前検査を使う。上限を超える瞬間allocationを防ぐ保証ではない。低資源のままSTOPを消して自動再試行しない。

大型raw・閉profile・復元profile・全画像・runner本文・各試行logは `/workspace/phase2e/`、Vite logは `/workspace/phase2e-vite.log`。保持は本Cloudディスク存続中のみ。恒久外部バックアップとは扱わない。Gitには小型集計・hash・再現手順・必要画像を保持し、既存証跡を削除しない。

### 容量確保の可逆アーカイブ

容量追加の依頼後、Cloud管理手順・利用可能な変更API・プラグインを確認したが、この実行環境の物理ディスク増量操作は利用できなかった。検証用コピーの内容を可逆アーカイブで保持して物理使用量を減らす。ゲーム保存形式の変更・不完全JSONへの置換は行わない。現activeProfile、全 `restores[].backup`、現report、現world exportは保護し、その祖先・子孫も対象にできない。

[archive_evidence.py](./archive_evidence.py) は明示した許可対象の閉コピーだけを扱う。Singleton、open descriptor、symlink、hardlink、特殊file、xattrは拒否し、作成と実展開に必要な一時容量に加えて1GiBを確保する。path/種別/全ファイルbyte・SHA256/mode/uid/gid/mtime(ns)を、元→tar.gz→別ディレクトリへの実展開→元再読の順で照合する。inode/ctime/atimeの同一性は対象外。archiveとmanifest/旧パス対応をatomic rename・fsyncで永続化してから、同じ証跡の未圧縮表現を撤去する。compact開始前の失敗なら元を保持し、開始後に失敗して元が一部/全部なくても検証・fsync済みarchiveと初回receiptが回復元として残る。

保持先は `/workspace/phase2e/archives/`。各 `.tar.gz.json` に旧パス、archive SHA、全ファイルmanifest、helper SHA、実展開結果、compact状態を保持する。旧reportのパスは書き換えず、この対応表で取得する。取得先は既存セーブへ重ねず、新しいディレクトリを指定する。

```sh
python3 docs/validation/phase2e-five-year-played/archive_evidence.py \
  --restore-receipt /workspace/phase2e/archives/ARTIFACT.tar.gz.json \
  --destination /workspace/phase2e/retrieved-UNIQUE
```

最初の実pilotは旧 `restored-2026-year-end-attempt-2` の74,757,608 file byteを31,153,136 archive byteへ保全。全812項目の実展開照合、別途CLIによる再取得も成功した（raw `archive-retrieval-pilot.json`）。独立レビューは保護対象、失敗順序、実展開、5年限定の直列接続を確認しP0〜P2指摘なし。7件のローカルテストで、実復元・保護対象拒否・リンク拒否・open FD・展開失敗・途中変更・低容量を確認した。

5年の明示 `--archive-closed-profiles` は、既存の全復元検査と新backup/target/record保存後に旧contextのprofileだけを直列に保全する。`--archive-copies` は監査の既存全検査とcontext完全終了後に作業copyだけを同様に保全する。主保存・checkpoint原本と既存assertionは無変更で、1/3年には適用しない。呼出元は保護対象だけの小JSONを直前に生成し、helperによる巨大reportの重複物化を避ける。元reportと最新exportの保護は同じで、追加の正常/拒否例を含む8テストと独立レビューで確認した。

[容量対処の実測・旧パス対応・再計算](./capacity-recovery.json)。使用済み16件の1,144,463,360 allocated byteを425,908,014 archive byteへ保全し、初期profileと容量パイロットも同様に保持した。未使用の通常版Chromiumとnpmダウンロードcacheは再取得可能な依存cacheとして整理し、使用中のheadless shellは残して実起動を確認した。正式セーブや検証証跡の内容を削減したものではなく、物理ディスク増量も行っていない。

既存監査の `--year-end-only --archive-copies` を別outで容量パイロットとして実行した。2026/2027年度末は全store/LS、worldの追加正式保存/再読込、主/予備2世代を通過し、copyの保存後膨張は3,092,480 / 1,556,480 byte、archiveは27,753,113 / 45,573,405 byte。未到達の2028年度末がないため既存監査はその地点で停止し、`complete=false` のまま記録した。これは5年の全16地点監査の代わりではない。

12実profile/copyの容量回帰＋最大正残差を用い、監査copyに各32MiBの膨張余裕、report増分、receipt/log、1GiB安全余裕と作成/実展開guardの時系列ピークを計上した。必要見込み5,184,774,056 byteに対し実空き5,312,450,560 byteで、残余127,676,504 byte。独立再計算も一致したが、観測範囲外への外挿であり上限・完走保証ではない。各年の3境界で実測から再評価し、逸脱時は既存guard/STOPで同じ正式セーブを保全して停止する。まず2028年度末まで再開する。

## 中断とレビュー

開始前の通常sandboxではVite listenとrunnerの子processがEPERM。ゲームを作る前に終了し、同じコマンドを環境の承認フローで実行した。製品修正で回避しない。

検証ツールの独立レビューで、資源確認を重いsnapshot/domainProofの前にも置くこと、監査copyにも適用すること、既存1/3年へLinux固有監視を持ち込まないことを指摘され局所補修した。2026年32日目revision15の正式保存後、監視補強の適用のため意図的にSTOPし、同じsaveIdでcold再開。ゲーム処理・既存CI期限は未変更。この停止時の22→32日目10試合は完了観測があるが、従来runnerが時刻配列を返却後に公開するためwallMsが欠測。再実行で埋めない。

環境中断後、実行processが停止していたためactiveProfileを別copyへ保全し、正式loaderでrevision76（2026年オフ第0ターン）をcold復元した。直前の記録revision75から更改1件が正式保存済みだった。再実行せずその先から継続。中断前後のログ・inspect exportを保持し、cgroupのOOM/OOM-killカウンタは0。

2027年オフの環境中断後はrevision323を正式loaderでcold復元し、profile・reportを退避して再開した。以後は対話による中断と実行processを分けるため、raw内の `launch-detached.py` でVite/既存runnerを独立起動し、5秒監視と正式保存境界のSTOP判定は維持する。保存形式・GM方針・期限は変更しない。再開時の診断によって同名stageが再観測されることがあるため、最終集計のleague行にはphase・observedAtも保持し、閉幕時とオフの再観測を混同しない。

## 結果・判定

**同一セーブで継続中。5年検証は未完了。** 2026〜2027年を完走し、2028年は全12球団143試合とPS20試合、年度末の保存・完全終了・復元を確認した。必須7/15境界を通過。残り8境界、2031年初戦/次戦、16地点×主/予備2世代の最終累積監査は未実施。[2028年度末までの固定入力集計](./progress-through-2028-year-end.json)と[Draft PR #593](https://github.com/shotaro-hue/baseball-manager/pull/593)へ途中証跡を保持する。

**初年度の途中記録:** [progress-2026.json](./progress-2026.json)。2026年は全12球団143試合・PS・更改96件受諾・正式ドラフト/新人・2027年春へ進み、同一saveIdの年度末/翌春/初戦3境界の完全終了/復元と2027年次戦revision205/day3保存まで通過した。2027年春の支配下人数65〜70、育成8〜54、既存一括編成診断は全12球団valid・二軍選出ready。予算・能力・年齢等の読み取り値は同JSONへ保持する。主/予備2世代の累積監査はまだ実施しておらず、この途中結果を5年合格や完全バックアップとみなさない。

**2年分の途中記録:** [progress-through-2027.json](./progress-through-2027.json)。2026〜2027年の各143試合/PS・2回の年度移行、必須6境界の完全終了/復元と2028年次戦revision416/day3保存まで通過した時点の集計。入力reportは `/workspace/phase2e/report-snapshot-f60eae3f432def0b.json.gz` に圧縮退避し、展開後SHA256を照合した。`summarize.py --report PATH.json.gz --partial` で当該入力を指定できる。2028年春は全12球団で支配下65〜70人・育成8〜54人、編成診断valid・二軍ready、当該年度予算残は全球団で正。累積世代監査は未実施のままであり、5年完了とはしない。

**2028年の10試合待機期限:** 3日目からの10試合は候補10/10後の「正式保存・採用確認」で、既存120000msの結果画面待機に達してrunnerが停止した。profile・失敗画面・reportを退避し、正式loaderでprimaryの13日目/revision417をcold復元、追加10試合すべての実試合logを確認した。archive読取は既存legacy_unverified（32672件）でincompleteはなく、pageerror/OOMは0。記録された失敗を成功扱いにせず、実行済み10試合も重ねない。当該10試合のwallMsは欠測。途中reportの圧縮保存も同時期にあり、単発から恒常的速度や原因を断定しない。既存UIで選べる5試合単位へ切替理由をattemptに記録し、同じ417から継続する。切替後は最初の5試合を18日目/revision422へ保存し、23日目まで既存の結果画面待機を通過した。製品の追加性能改善・assertion/timeout/CIの変更は行わない。

基準mainのCI861（run `52197891352`）は18/20成功。正式年度進行のmobile-webkit/1440px、`annual-formal-progression-cases.js:42` の会見回答後toBeHiddenが5000msを超過し、集約ゲートも失敗。#592のCI860等と同じ既知の会見待機assertionであり、今回HEADの成功や新規回帰判定の代用にはしない。追加の性能改善やテスト・CI緩和は行わない。

## 2028年88日目の保全と容量停止

[停止記録・正式読取・容量計算](./interruption-2028.json)。5試合単位で13→83日目の進行を確認した後、83→88日目でも既存120000msの「ホームへ戻る」待機に達した。[失敗画面](./2028-five-game-timeout.png)は保存・採用確認5/5と88日目を表示するが、結果画面の待機成功を示すものではない。停止した閉profileとreportを別退避し、既存 `--inspect-only --export-world` でprimaryの88日目/revision451をcold復元した。83〜87日目の自球団logは75/73/67/73/68件でoutcomeはなく、当該5試合を再実行していない。全12球団の戦績合計は各87試合。pageerrorなし、監視のOOM/OOM-killは0。打球receiptは既存legacy_unverified 40881件であり、完全検証済みと読み替えない。この5試合のwallMsも欠測のまま保持する。

容量の独立レビューでは、2026年と2027年の対応する閉profileの物理サイズ差を残り3年へ直線外挿した。これは上限保証ではなく、監査copy上の追加正式保存/LevelDB膨張や今後の退避copyは含まない。

| 追加保持対象 | 推計byte |
| --- | ---: |
| 残り9境界のbackup＋復元copy | 2,637,373,440 |
| activeProfileの残り成長 | 42,639,360 |
| 16地点の監査copy | 1,970,364,416 |
| 上記合計 | 4,650,377,216 |
| report増分＋1GiB安全余裕 | 1,282,603,447 |

退避・正式読取後の空き4,207,874,048 byteに対し、上記の不足見込みは1,725,106,615 byte。停止時点でディスクを使い切ったわけではないが、全工程の保存と安全余裕を確保できないため、指示に従い進行を再起動せずSTOPを保持した。この停止記録時点の全store/LSを持つactiveProfile・閉profile・ログ・計測・圧縮reportは保全されており、後続の使用済みコピーの未圧縮表現は上記の検証済みarchive/旧パス対応表で取得できる。メモリ不足による停止ではない。

当初は永続ディスク3〜4GBの追加を推奨したが、増量機能は利用できず、前述の可逆アーカイブで必要保持量を減らして再計算した。容量を再確認した後、`browser/STOP` を停止理由の記録として別名へ保全し、上記の同一out/activeProfileで `--resume --gm-policy-approved --archive-closed-profiles` を使う。初期化・別セーブ作成・保存済み試合の再実行は不要。資源監視と既存assertion/期限を維持する。5試合でも待機期限に達した事実は未解消として残し、容量手当てを製品の性能改善の承認と扱わない。

## 年度別の途中計測と未達

下表の2026/2027年は各運営年に属する観測（翌春・翌年次戦を含む）。batch時間は計測されたまとめ進行だけであり、1試合操作・オフ・中断時間を含む年間所要時間ではない。2026年の10試合、2028年の10＋5試合は前述の欠測で、補間しない。元値は途中JSONを参照。

| 運営年 | 進行/復元 | 記録済みbatch試合/時間 | 最大観測world JSON byte | CPU更改 / 翌春遷移ms |
| --- | --- | --- | ---: | --- |
| 2026 | 143試合/PS、翌年次戦、3境界 | 132試合 / 531,246ms | 45,443,834 | 140,816 / 63,777 |
| 2027 | 143試合/PS、翌年次戦、3境界 | 141試合 / 1,933,621ms | 62,295,511 | 144,321 / 97,664 |
| 2028 | 87試合、88日目/r451で停止 | 70試合 / 2,755,313ms | 60,014,962 | 未到達 |
| 2029・2030 | 未実施 | 未計測 | 未計測 | 未計測 |

表の2028行は88日目停止時点の固定集計。以後の公式戦完了/PS初戦の読取と未保存PS一括要求は後述の個別記録を参照し、年度末未到達のため年度全体の時間へ補間しない。

2026/2027年の最大観測Node RSSは859,090,944 / 828,760,064 byte、Chromium合算RSSは3,579,700 / 4,200,760 KiB。2028年途中はそれぞれ623,333,376 byte / 2,742,164 KiB。中断・別processをまたぐ観測なのでpeakや年ごとの単調変化を保証しない。物理profile容量と論理world byteも別物である。2027年末にはロッテの当年予算残186万円と余裕が小さい例もあるが、2028年春は57,682万円で正、支配下65〜70/育成8〜54、全12球団の既存編成dry-run valid・二軍ready。2028年87試合時点の全12球団のoutcome集計は各played87で不戦試合は記録されていない。資金補填・強制移籍は行っていない。ドラフト加入・引退理由・育成昇格・過年度成績/契約の累積判定は最終監査待ちで、初期cohortとの差だけで正常な世代交代と断定しない。

ローカルのcheckpoint/resource関連13テスト、runner/audit構文、Python構文/集計、diff確認を実施。独立レビューはツールの保存/資源境界、監査読取追加、今回の容量見積もりを対象とした。必須CIはPR #593の最新HEADのrunと結果をPR本文へ記録し、開始main・途中HEADの結果と区別する。5年の最終結果レビューは未実施。

途中HEAD `db4179b0` のCI863/run52425924092は17/20成功。年度進行は会見toBeHidden 5000msの既知assertionクラスで7/18失敗（幅/ブラウザは基準mainより拡大）。hub-navigationはmobile-webkitの `club-reading.spec.js:58`、通知検索toBeFocused 5000msで1/74失敗し、集約ゲートも失敗した。後者は記録済み基準mainにない新観測で、製品src・該当テストは未変更だが導入回帰かどうかは未確定とする。既知失敗へ一括分類せず、成功扱い・期限緩和・根拠のない全件再実行は行わない。これも最新HEADのCI成功の代用にはしない。

### 再開後の未保存5試合と限定観測

容量対処後の68ac3157では88→93日目の5試合も既存120秒の結果画面待機に達した。閉コピー/reportを検証済みarchiveへ保全し、正式cold読取では88日目/r452（primary、87試合、BB40881）を確認。インタビュー1件のみ保存され、当該5試合は未保存だった。保存済み試合を重ねず、未保存の88日目から試行する。

進行不能と遅延を区別するため、1回の試行に明示 `--observe-batch-timeout` を付けた。5年かつ該当結果ボタンの120秒assertion失敗だけで、元failure/捕捉時刻/失敗画像を先に小型JSONへ保持し、既存queueの2bool・画面status・結果ボタン可視性のみを追加観測する。初回attempt12は保存中/結果未表示を2件観測した後、3回目のreadが2秒予算に達して24秒でobserver-error終了。その後の正式coldで93日目/r453・92試合を確認し、今回の5試合は保存済みだった。元120秒assertionも初回observer-error記録も変更しない。

次の局所版は93日目から試行し、2秒を応答遅延の記録閾値とする。未完了readは1件だけで重ねて送信せず、その間も資源/STOP・総180秒を確認する。要求・ページ内採取・受信時刻とlatencyを分け、終了後のcallback追記を防ぐ。10秒間隔、資源read自体は2秒fail closedとし、STOP/総窓ではpendingを待たず終了する。操作・reload・loadGame・snapshot・assertion再試行は行わず、observerの例外を含め元errorを再throwして失敗終了・complete=falseを維持する。遅れて表示されても元assertion成功へ変更せず、窓内で表示されなくても永久hangとは断定しない。製品の追加性能改善や既存assertion/CI期限の変更は行わない。

attempt14は93→94日目を既存AS処理とともに通常保存した後、94日目からの5試合で同じ120秒失敗を記録した。追加観測は4件/応答遅延2件で、約75秒の窓内に結果画面表示とqueue idleを確認した。元errorはそのまま再throwし、CLIは失敗終了のまま。追加観測で『処理中のまま永久停止』とは確認されなかったが、元の待機条件に不合格という事実は変わらない。

[99日目の正式読取](./timeout-readback-2028-day99.json)では、primaryの99日目/r456と全12球団98試合、94〜98日目の全日付/outcomeなし、自球団log77/72/70/77/109件を確認した。元profileはinspectで開かず、コピー前後/検証後の全file manifestも一致した。照合用reportは実展開検証済みarchiveへ保持し、元の失敗を保持したまま99日目から継続する。

再開操作補助はraw `/workspace/phase2e/continue-validated-save.py`（状態読取は短命の別process）に保持する。元runに未知pageerrorがなく、該当待機失敗で、追加観測が結果表示/queue idleを確認した場合だけ、閉sourceの一時copyを全file manifest照合し、既存inspect-onlyをcopy側で起動する。主保存、同一saveId/year、要求後の日付、revision増加、全12球団の試合数と新区間の全day/outcome、自球団新log、receipt非incompleteを確認し、元sourceの不変更も再照合してから、元profileの次の未実行日付へ進む。原assertionの不合格・画像・観測・ログは保持し、未知不一致/未保存/STOPは自動再開しない。新規の派生検証profileだけは成功時に破棄し、固有のprobe reportは検証済みarchiveへ保持する。9件のローカル拒否/正常テストと独立レビューを実施した。5年成立の判定はこの補助で行わず、最終全境界監査とレビューを待つ。

### 2028年公式戦終了とPS初戦の読取

同じ補助で各失敗区間を正式cold照合し、全12球団143試合の144日目/r472へ到達した。次のPS第1試合で既存120秒の「正式保存済み」待機に達し、未知の失敗として自動再開を停止した。[閉コピーの読取・元失敗・hash](./postseason-readback-2028.json)ではprimaryのr473、9月19日のCS第1試合1–3と当年PS receiptのcompleted=1を確認。元profileの全file manifest不変、過年度・日程・二軍・公式戦結果/box hash不変、既存 `validatePostseasonSave` と `inspectAnnualPostseasonReceipts` の両方を通過した。年度末境界はまだ未到達である。

5年のresumeだけ、正式loaderが検証した当年PS receiptに実試合があれば `postseason-resumed` を観測し、余計なfirst操作をせず既存のcold→残り全試合UIへ進む。1/3年の操作は維持。明示 `--observe-batch-timeout` は同じPSの120秒待機失敗にも限定して使え、可視の正式保存済みstatus・busy表示なし・次戦/終了button enabledとqueueだけを読む。窓180秒・単一pending・元error再throwを維持し、未知の失敗やPSをraw補助が自動再開することはない。UIが落ち着いたことと日本シリーズ完了は別判定とする。実コールバックを空の別ブラウザで実行し、旧完了表示＋busy、無効button、非表示status等を含む9ケースを通過。ゲームセーブは作らず、独立レビューもP0〜P2指摘なし。

途中HEAD b9d3c1d7のCI868/run52511349861は18/20成功。年度進行6/18件が全幅のChromium/WebKitで既存会見toBeHidden 5000msに失敗し、集約も失敗。基準mainと同じassertionクラスだが対象は拡大しており、最新HEADや5年合格の代用にしない。

### PS一括未保存と単試合UIへの切替

fa3b1d2cでr473から既存PS一括40件要求を行ったが、元120秒待機失敗後の180秒読取窓でもbusy表示が継続した。正式coldではprimary r473と前回worldの全byte SHA一致を確認し、一括分は未保存と判定。[観測・正式読取・局所検査](./postseason-single-2028.json)。元の失敗/期限を保持し、5年限定の明示 `--postseason-single --postseason-step-reason="2028 PS bulk unpublished after original wait and bounded observation"` で既存の次の1試合UIへ例外切替する。以後はreportの方式を継承し、default40と1/3年の操作は維持する。単試合でも元の保存status待機120秒を維持し、古い保存表示が残る場合に備えてbusy非表示120秒と、新しい当年receipt/base/revision前+1/要求1step/game又はrest/累積playedを確認してから次へ進む。正当な負傷休養は0試合として扱う。

限定続行補助はPSの1step要求・元120秒失敗・UI settledが揃った場合だけ、既存正式loaderで閉copyを読取り、当年receiptと過年度/公式戦/日程/二軍hash、全12球団143日付/outcome、元profile/製品source不変を照合する。PS40、未知の失敗、未保存、STOPは再開しない。UI状態の確認だけで日本シリーズ終了や5年成立とはしない。古い表示のみでの次周進行を独立レビューで指摘され、上記receipt確認と6件の正常/拒否回帰をRED→GREENで追加し、checkpoint14件と続行補助17件を通過。観測コールバックはfa3b1d2cと同一で、空ブラウザ9ケースを再利用する。旧raw補助3ファイルは99日目記録の `versionedPath` に当時のSHAと一致する内容を保持する。

[CI869/run52529751775](./ci869.json)はHEAD fa3b1d2cで18ジョブ成功、年度進行がcancelled、集約が失敗。完了ログ16件は7成功・9失敗で、取得した9traceは全て既存会見toBeHidden 5000msを確認した。残2件は未完了で、18ケース完了やゲート成功とはしない。既存job上限は30分だが、connectorログから中断理由までは確定しない。artifact ZIPのSHAと取得先を記録し、timeout/CIは変更しない。

r473確認後の最初の再開操作は自動承認審査の利用上限エラーで実行されず、セーブを閉じたまま保持した。再試行可能時刻後のユーザー再開指示で審査を通し、15:20 UTCに同じr473から起動した。安全性による拒否やゲーム内保存失敗とは区別する。

### 検証レポートの保持量と正式停止

単試合の新receiptをr474の閉copyで確認し、次runでは通常待機を通過してr475/r476（累積PS4試合）の正式receiptも確認した。各stepの新receipt確認は実データで通過している。一方、PS再開3回だけでreportが約77MB増え、既存容量予測へ影響するためSTOPを要求し、runの完全終了を確認した。停止中に進めた試合はなく、次回は正式読込で最新の保存位置を確認する。

[保持量対処・全hash・再計算](./report-storage-2028.json)。同じ年度のregular-completeで、各11,146,156 minified byteの全12球団/財務観測を重複生成していた。5年resumeで当年の既存regular-completeがあり、最新stageが同年の新しいresume-coldでday144・revision・phaseも一致する場合だけ、その正式読込を再利用して既存143試合assertionを再適用し、id0〜11の12球団も確認する。条件外と1/3年は従来のsnapshot。再利用元label/time/revisionとassertion実施を小metadataで記録し、新しいcensus実測とは扱わない。実関数の早期return経路をmetadata-only doublesで実行する13ケースが通過した。

5年のreport.json writerはJSONの整形空白だけを省略する。ゲーム保存・DB/schema・全key/value・配列順序・既存431stageは不変で、1/3年は従来の整形を維持する。閉report全byteを既存helperで実展開/SHA/metadata照合してarchiveへ保全し、Nodeの共通canonical SHAを別processで再検証した後、tmp fsync→atomic rename→directory fsyncした。251,726,753→108,545,213 byte（差143,181,540 byte）で、元byte archive23,845,799 byteも保持する。Node既定heap上限2,348,810,240 byteに対し巨大graphを二重保持しない2processを使用した。archive containerの実size/SHA確認を独立レビューで補強し、P0〜P2未解消指摘なし。

現在より古いr451/r473のworld exportも、元126,607,360 allocated byteを16,734,777 archive byteへ実展開照合して保持した。旧パスは上記JSONのreceiptで取得する。全checkpoint原本・activeProfile・現reportはarchive対象にしていない。

実空き5,199,728,640 byteに対し、旧モデルの残active成長だけを実測115,093,504 byteへ更新した必要量は5,174,808,488 byte、差24,920,152 byte（約23.8MiB）。1GiB安全余裕・最大一時guard・32MiB/監査copy・旧report増分208,861,623 byteは全て据置。算式は独立一致したが、全工程の余裕は小さく完走保証ではない。次の2028年度末ピーク見込み1,835,370,935 byteには差があり、まず予定の年度末STOPまで限定継続し、翌春・初戦も各境界で実測再評価する。未知の増加を黙って吸収して進めない。

[CI870/run52556742906](./ci870.json)はHEAD b331e885で18/20成功。年度進行はmobile-webkitの390/1440px、会見toBeHidden 5000msで2/18失敗（16成功）、集約も失敗。基準mainと同じassertionクラスとして記録し、次HEADや5年成立の成功へ読み替えない。

**10年への提案: 着手保留。** まず同一r451から許可済み5年を完遂し、15境界＋最終地点と主/予備2世代、全12球団の累積整合性を確認する必要がある。今回の2年完走・6境界通過を5年/10年合格へ外挿しない。一般公開・10年実行・自動マージは行っていない。


## 2028年度末の保存・再開確認（2026-12-30）

2028年PS20試合の最終正式receiptはr491→492、Japan Series第4戦、championId=1。年度末checkpoint原本は `checkpoint-2028-year-end-attempt-41`、復元先は `restored-2028-year-end-attempt-41`。全5store/LS、13hash、full world fingerprint、full career SHA、saveIdが一致し、完全終了からの復元は220130ms、cold hydrationは33682ms。worldは66,634,444 byte。打球は既存 `legacy_unverified` 47012件で、incompleteはないが完全検証済みとは扱わない。3回目の年度移行はまだ終えていない。

集計の固定入力は `report-snapshot-2028-year-end-20261230T053608Z.json.gz`。圧縮14,275,050 byte / SHA256 `772a1a83b77d4883d031ea7a0155d52fbd3729a971d992dc8afe9844fbbdf074`、展開109,334,463 byte / SHA256 `2f3d4688cac00a9e27e4d61f271b30db45d1d8bcf8b802b2c54752574ad5b523`。元report不変と展開hashを照合している。2028年batch計測の71試合/2936992msは計測のあるまとめ進行のみで、待機失敗分・PS・年間全体を含まない。Node観測最大RSS997,027,840 byte、browser観測最大2,742,164KiB。操作単位・report表現・環境再起動が変わっており、年度比較を制御された性能実験とはみなさない。

年末復元の旧profileを実展開照合archiveへ保全している間に、予定STOPが到着した。その後の閉幕予算button clickが既存30000msで失敗し、offseason画面と保存確認中の表示を残した。元失敗を保持し、閉copyの既存native loaderで主保存r492/seasonを確認した。13hash・PS20 receipt/count・全12球団143日分の不戦なしが一致し、元profileの全file manifestも不変。閉幕処理は未保存であるため、その未保存操作から継続する。読取報告を実展開照合archiveへ保全してから派生copyを退役した。復元/archive完了後にも既存resourceGuardを1回確認する局所変更で、同じSTOP到着時に次操作へ入る経路を遮断した。実関数をmetadata-only doubleで実行し、旧attempt41は期待rejectなしでRED、変更後はSTOP/archiveなし正常/1年/3年を含む5件GREEN。保存・製品src・元assertion/期限は変更していない。この追加checkだけで全操作を一般的に中断可能にしたとは主張しない。

環境再起動により旧processは終了済みで、2026-12-30に監視とViteを再起動した。旧監視最終観測から再起動までの欠測を補間せず、ゲーム進行はその前から予定停止中。OOM/OOM-kill観測は0。年末原本実測を反映し、残り8復元境界と全16監査の時系列モデルを旧モデルと完全再現照合した。32MiB/copy・1GiB・旧report増分208,861,623 byte・実展開guardを維持し、[年末再開の証拠・容量・回帰・独立レビュー](./year-end-2028-recovery.json)へ保持。native読取証跡保全後の実空き4,998,217,728 byteに対し全工程見込み4,973,765,412 byte（1GiBと一時guard込み）、残余24,452,316 byte。まず2028-springまで進め、実測で再計算する。完走保証とはしない。

[CI871](./ci871.json)はcommit `3fb6ff9a` の20ジョブ中18成功。正式年度進行は17/18成功、mobile-webkit/360pxの会見 `toBeHidden` が5000msで失敗し、集約も失敗。基準CI861と同じassertion種別だが、幅・件数は異なる。以前のCI863のhub focus失敗は別記録のままで既知と断定せず、最新CIの全成功にも読み替えない。


## 2028年引退判断の待機失敗

閉幕は既存期限内でr493/offseasonへ正式保存した。その後、引退判断保存から次の「年度末成長・要求年俸を確認する」buttonがenabledになる既存120000msの検査に達した。controllerは未知失敗として自動継続せず停止。閉copyを既存inspect-onlyで読み、primary r493/全13hash・count・PS同一・全12球団143日分の不戦なしと元profile全file manifest不変を確認した。引退判断は未保存であり、3回目の世代交代成立とはしない。[元失敗・native読取・局所回帰](./retirement-readback-2028.json)。

同じ引退保存1種類だけに、既存の明示flag付き180秒read-only観測を適用する。5年・当該request・at offseason・同名button/toBeEnabled/120000msの全条件を要し、元error/画像を先に保持する。次の成長button visible/enabled、表示中dialogなし、保存確認中statusなしとqueue idleを揃えて観測する。元の120秒失敗を再throwして非0終了する。既存controllerの自動継続対象は増やさず、観測後は再び正式coldで保存状態を照合する。既存の総窓・単一pending read・2秒応答遅延記録・STOP/資源guard・1/3年を維持。actual catchのmetadata-only回帰11件、actual DOM callbackのゲームを作らない空ページ11件を確認し、旧attempt42は未観測でREDとなった。製品の性能改善、期限延長、保存形式変更は行わない。


## cold再開時の画面到達待ち

次の再開では引退保存に入らず、契約更改button待ちの既存30000msで停止した。正式観測点はr493/オフ開始、lastRetirementRequestなし、失敗bodyは引退画面で自球団2人とも未選択。既存「年度末成長の保存へ」のclick後、非同期の表示切替前にmain.offseason-reviewを即時判定してblockをskipし、表示切替後に契約buttonを探していた検証ツールのraceを特定した。製品の既存遷移先retire_phaseは正しく、製品修正は不要。[元失敗・再現・修正確認](./offseason-navigation-2028.json)。

growthLinkを実際にclickした5年経路だけで、main.offseason-reviewの到達をassertしてから既存分岐へ進む。画面未到達なら契約操作前に停止する。新しい到達検査は既存年度保存と同じ120000ms、元の契約click30000ms/保存120000msは変更しない。旧runner43のactual前半と空pageの300ms遅延描画でRED、修正後は遅延/即時/非offseason/未到達の4件GREEN。未到達は実120秒待ってGM操作0を確認した。1/3年の操作は維持、navigation失敗を保存済み継続対象に加えない。独立レビューはP0〜P2指摘なし。ゲームデータを改変せず同じr493から継続する。

[CI872/873](./ci872-873.json)はいずれも18/20ジョブ成功、正式年度進行と集約が失敗。872はmobile-webkit/1440pxの会見5秒1件（17/18成功）、873はChromium/WebKitの各360/390/1440pxの会見5秒6件（12/18成功）。全件が同じannual-formal-progression-cases.js:42のtoBeHidden種別で、基準mainにもある性能課題として扱うが、件数/環境差・過去のhub focus観測を消さず、最新HEADの全成功に読み替えない。CI/テスト/期限は変更せず、追加性能改善工程を開始しない。


## 2028年オフの正式保存と通常UIからの継続

[正式保存・実識別子・復帰経路・9ケース・独立レビュー](./offseason-saved-2028.json)。引退保存は元120秒失敗を保持し、追加read-only窓の98106ms後に次操作/queue idleを観測。要求から完了観測261412msは保存処理単体の値ではない。閉copyの正式読取は主保存r494、typed引退処理2→3、成長2据置、history/official等hash2〜12・PS・全12球団143日分不戦なしが不変、元profile全manifestも不変。引退保存を繰り返さず成長へ進み、成長は元の120秒検査内でr495/world69,131,268 byteへ保存した。

続く予約確定/希望確認の「受信箱へ」enabled待機は120000msで失敗。閉copyではprimary r496/world71,574,062 byteへ正式保存済みで、history/official等hash2〜12・PS20・全12球団143日分不戦なしが不変、引退/成長各3、元profile全manifest不変。元失敗を保持し、保存済み希望確認を再実行しない。既存native loaderを再利用した派生copyのread-only追加読取で、当年の実ID `["year-end-retirements",2028]` / `["year-end-growth",2028]` / `["annual-posting-phase",2028]` が各1件であることも確認した。引退判定対象51人、予約作成/確定16人。全native参照1851件の小型catalogをrawへ保持し、完全world exportは追加しなかった。主保存・checkpoint原本は追加読取で開いていない。

cold再開後、成長保存済みならgrowthLinkがなくなるため、5年offseasonでは既存「シーズン終了後の手続きに戻る」が可視なら通常UIで優先復帰する。HubShellの既存retire_phase経路を使い、到達を確認してから既存button有無で保存済み手続きをskip、受信箱の申請拒否を経て契約へ進む。buttonなしは既存contracts/growthLink fallback、既にreview画面ならそのまま。未到達は契約へfallbackせず停止する。1/3年・製品src・既存保存/契約期限は変更しない。旧runner45はcontractsへ先に進んでRED、actual前半/空DOMの直行4、申請拒否順序1、fallback4が同じsource SHAでGREEN。2つの未到達ケースは実120秒でGM操作前の停止を確認し、独立レビューはP0〜P2指摘なし。

[CI874](./ci874.json)は前HEAD819b619bの18/20ジョブ成功、会見toBeHidden5000msのChromium/WebKit各360/390/1440pxの6/18件と集約が失敗（12/18件成功）。基準mainと同じassertion種別、件数/環境差はそのまま残す。新HEADの必須CIはPR本文に記録する。5年・3回目の年度移行・全世代監査は未完了のまま。


## 2028年の申請拒否を同じ正式保存から継続

通常UIの復帰から受信箱へ進んだが、最初の「拒否を確定する」clickが既存30000msで入力開始後に失敗。閉copyの正式読取は主保存r496のまま、全13hash/count不変、当年自球団申請13件はすべてpendingで、元profile全manifestも不変。拒否は未保存だった。[失敗・実データ検証・限定継続・局所テスト・独立レビュー](./posting-denial-continuation-2028.json)。

既存read-only180秒観測を、5年/明示flag/当該baseline/at offseason/同名拒否click30000ms/performing inputの全条件へ限定追加した。入力開始logは保存証明ではない。表示中dialog・保存確認中を除外し、要対応button/queue idleの観測後も元errorを再throwする。既存controllerの閉copy/native照合を再利用し、revision+1、transaction/申請履歴各append1、新recordの一致、decide-posting/reject、requestIdによる当年・自球団ownerとの結合、元profile/product不変、全12球団143日分不戦なしを確認する。新規2appendとrevisionだけを除いたread-only economyコピーのhashが直前と完全一致し、非economy12hashも不変のときだけ同じ正式セーブへ進む。未知click・未保存・approve・余分変更・STOPは停止。引退保存は自動継続対象にしない。

通常の拒否成功経路にも同じbaseline/helperと全hash照合を適用し、確認してからposting-rejected stage/進捗を公開する。保存失敗でbutton名が変わり旧名toBeHiddenが通っても、次のGM前に停止する。レビューの両append/通常経路の2件のP2を解消し、追加P0〜P2指摘なし。actual helper13、snapshot9（旧sourceで未保存の誤受入をRED確認）、catch10（旧sourceで未観測をRED確認）、DOM9、controller31（旧17維持/新14）、拒否後照合をawaitする順序1件がGREEN。既存retirement等のcatch11/DOM11も維持した。

正式読込済みの派生copy上で、公式pure reducerを使ってメモリ内候補だけを作る別検証も実施した。前身hash一致、入力objectとnative全world不変、native revision496据置を確認し、保存/React採用はしていない。61,233.6msはこの別検証の値であり、実拒否の正式公開や保存処理単体の時間ではない。候補497を実運営結果として数えない。実際の拒否保存は次の通常UI操作とnative readbackで判定する。ゲームデータ直接改変による進行、製品性能改善、既存期限/テスト/CI変更は行わない。

レビューquotaによる待機中もvalidatorは停止済みで、正式r496・原失敗・ログ・連続資源計測を保持した。再開後にmain同SHA、原セーブ状態と容量を再確認。[CI875](./ci875.json)は18/20ジョブ成功、会見5秒の6/18件と集約が失敗。新HEADのCIを別途記録する。


## 2028年の更改提示保存と画面待機

申請拒否13件はr497〜509に一件ずつ正式保存し、その後の更改4件はr510〜513に保存された。5件目の中川皓太12900万円/1年提示は、click入力後の予定navigation待ちが既存30秒で失敗した。閉copyのnative主保存はr513のまま、13hash/countすべて直前と一致し、未保存と確認した。原error・正式保存・ログ・計測は保持する。[診断・保存証明・実データ/局所検証](./renewal-offer-readback-2028.json)。

5年ツールだけで入力30秒と保存受入120秒を分け、実際の確認region消失・保存成功表示・一覧戻り有効を待つ。次の操作前にnative保存を読み、pending更改decision/予約各1件・同じ選手/金額/年数/年度/actor・revision+1・過去/公式11hash不変を必須にする。旧dialog-only判定が保存失敗を受け入れるREDを確認し、actual helper15、stage公開前照合5、実DOM6件がGREEN。35秒navigationは実保存表示/照合まで待ち、保存失敗/未到達/不一致は次GM前に停止し、1/3年の30秒挙動は維持した。独立レビューで前回P2解消と追加P0〜P2指摘なしを確認。正式native513由来pure reducer候補514はメモリ内だけで、入力/native不変を確認し正式進行に数えない。製品・保存形式・既存期限・テスト/CIは変更しない。

資源見込みは派生検証copyだけを証跡保全後に回収して再計算し、1GiB余裕と全工程の一時容量込みで14.4MBの残余。完走保証とせず、まず2028翌春で停止・再計算する。必須7/15境界、3回目の年度移行・5年完走・16地点×3世代監査は未達。


CI876は初回・再実行後とも18/20成功、annual取消と集約失敗。[再実行後の観測](./ci876-rerun-observation.json)では18予定のうち5pass/9fail/4結果未完了で最終summaryがなく、取消理由と各失敗原因は未確定。CI875の会見失敗へ一括分類しない。対象jobの再実行を要求したが最新attemptに20jobが観測された。既存期限・retries0/workers1・CI定義は不変。新HEAD f2f982c2のCI877を別に確認する。


[CI877](./ci877.json)は実装HEAD f2f982c2で18/20ジョブ成功、annual-formal14/18成功。失敗4件はすべて記者会見dialogのtoBeHidden/5000msで、基準と同assertion種別だが件数/環境差を保持する。CI876の取消理由/未完了ケースの未確定は解消したと扱わない。

更改はr524まで15件を通常UIから正式保存し、追加提示の入力30秒失敗で停止した。[閉copy読取](./renewal-input-readback-2028.json)は主保存r524、全13hash/count不変・元profile不変で未保存。既存observerや自動継続の分類は増やさず、証拠保全後に同じr524の通常UIから再開し、当該提示をr525に正式保存した。原失敗は保持し、保存済み15件は重ねて提示しない。


## 更改入力の既存期限後を読取専用で確認

r537まで28件を保存後、別提示で同じ入力30秒停止が再発。閉copyは主保存r537・13hash/count不変・元profile不変で未保存だった。[正式読取・限定観測・継続条件・検証/レビュー](./renewal-observer-2028.json)。既存の5年/明示flag/read-only180秒観測をexact更改confirmへ再利用し、当該attempt/時刻/保存地点を必須化した。実確認region/dialog消失・保存成功status・戻り有効・queue idleでも元errorを再throwする。既存controllerの閉copy/native照合でpending proposal/留保/条件・revision+1・取引/留保各+1/他count不変・過去公式11hash・全12球団143日分・元manifest/product不変が揃う場合だけ、保存済み提示を繰り返さず通常UIへ進む。未保存/誤条件/未知/STOPは停止する。

actual catch19、DOM12、controller55（旧31維持/新24）がGREEN、旧sourceの正常受入例でRED確認。legacy catch10/11、DOM posting9/retirement11/regular-PS9を維持。要求記録を含む実UI tail6もGREENで現tail SHA一致を進行前に照合。原proposal helper15/snapshot5は関数不変の記録を再利用。独立レビューの追加P0〜P2指摘なし。旧r537失敗を新条件へ遡及適用せず、正式読取から手動再開する。製品・ゲームデータ・保存形式・元30/120秒・観測180秒・CIは不変。

利用上限による自動承認レビュー未完了で前回の記録commit/再開は未実行となり、正式r537で停止した。環境復帰後に差分/検証SHAを再確認し、正式読取と監視を復帰してから同一セーブを継続する。資源計測の空白は補間しない。


[CI878](./ci878.json)は実装HEAD b7b79956で必須20/20ジョブ成功。既存test/CI/期限/retry設定は変更していない。成功jobの全ログは再取得せず結果を再利用する。CI876の取消/部分結果、CI877の会見5秒4件失敗は履歴として別に保持し、今回の成功で原因解消とは扱わない。実運営5年と16地点×3世代の最終監査は未達。
