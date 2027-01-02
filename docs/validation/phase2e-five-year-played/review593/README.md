# PR #593 再レビュー対応

**追加依頼:** HOLDの同状態pollは初回/状態変化/最終だけを記録する方式へ変更。[対応・回収可否・マージ条件](./p2-followup.md)と[回収確認JSON](./recovery-availability.json)を参照。原r566は今回の接続元から回収できず、永続保全未成立。新規セーブで代替せず、正式運営STOPを維持する。

**追加P2対応:** [正常close/STOP・証跡一意化・回帰とレビュー](./p2-followup.md)。[長期データ横断管理・通算/球歴・性能候補と次工程条件](../../long-term-data-boundaries/review593-policy.md)。以下A〜Eは既往の診断として保持する。最新HEADのCIはPR本文を参照。

正式運営は再開しない。2028年offseason/day144/turn0のr566、提示留保57件、必須7/15境界のまま。5年・16地点×3世代監査は未完了で、10年着手は保留する。一般annual公開OFF、schema1/DB5、製品src、既存CI・テスト・操作期限は変更しない。

開始HEADはf9b5247b、mainは5a90270c（#592）。AGENTS・ROADMAP・Phase 2-D・#592の既存調査を継承した。過去の解消済み性能候補を再実装していない。以下の診断は別copyだけで、正式セーブの進行には加算しない。

## A: 保全と容量

正式profile `/workspace/phase2e/browser/restored-2028-year-end-attempt-41`、全checkpoint、report、STOP、MONITOR-DONE、ログ、可逆archive、今回の失敗を含むrawは全て保持する。元report/STOP/native読取証明/resourcesのSHAは既存preservation-complete記録と一致した。全3原本profileの前後manifestはtiming/summary.jsonを参照。

[再計算](./capacity-current.json)は2027-01-01採取。現active実割当112,410,624B、空き4,311,035,904Bに対し、既存の時系列モデルを実active差分で更新した必要量は4,977,681,188B。**名目でも666,645,284B不足**し、将来の未知の証跡増加分を含む不足上限は未確定。1GiB安全余裕、監査copy32MiB余裕は維持した。raw診断647,942,144Bは現在の空きに既に反映しており、必要量へ二重加算しない。ローカル作業中の小さな増加もあるため、再開直前に再採取する。

直近6試行のrunner/画像/小JSONは6,336,512B、probe archive/receiptは98,304B、監視は約182,312B/時の増加だった。今後の失敗回数・成功操作数・所要時間が不明なため、固定16MiBで足りるとは認めない。有限な次区間の中断条件と証跡予算を決めてから再計算する。2profile＋2reportの直列診断peak見込み3,892,406,962Bは全工程の成立を意味しない。[独立容量計算](./REPORT.md)、[入力・時系列peak](./capacity-analysis.json)も保持する。

追加1GiBの使用可能領域は同仮定で約407MBの名目余裕を作る条件付き候補で、完走保証ではない。既存の補助証跡圧縮候補の実サイズ効果は約4.87MBで単独では不足する。別の永続領域へ今後の監査archive（裸payload予測約1.35GB）を逐次移送する案もあるが、接続先・永続性・取得手段は未確立。

永続バックアップの受入先は未指定で、本Cloud diskの別directoryを環境消失対策と称しない。受入先が得られたら、現raw約2.3GiB全体（正式profileのLS＋DB5全5store、checkpoint全世代、archive＋receipt、report、STOP、ログ、計測、実行ソースとmanifest）を対象にし、全内容/metadataの展開照合・別pathからの取得を確認する。将来分、展開一時領域、複数世代の容量は別枠で実測する。Gitには小要約・ソース・hashだけを置き、大型raw/save/trace ZIPは追加しない。rawの現在の保持期間はCloud disk存続中で、外部永続化済みではない。

## B: STOPの競合

STOP記録は02:14:44.169892Z、次の提示準備のrequestは02:14:54.728Zで差10.558108秒。旧コードは各選手の直前にSTOPを確認せず、長い候補読取後に次のUI入力へ進めた。旧observerはSTOPで観測を打切る一方、finallyがcontextを閉じるため、保存が静止したという証明とは別だった。

全UI操作を共通gateへ渡す。資源/制御leaseのawait後とdispatch直前にSTOPを再確認し、認識したSTOPをラッチする。未実行関数として受け取り、最終確認と呼出しの間にawaitを挟まない。候補選手ループでも準備前に確認する。受理された操作ID・scope・時刻を小JSONLへ残す。後の画面移動は未確認のGM操作を隠さない。

停止時の読取専用drainは新しい操作を行わず、最後の受理操作に対応する新しい観測、既知の結果または検証済みsnapshot、UI非busy、保存queue idleを揃えてから閉じる。単試合/まとめ両方の結果を認識する。未知・読取失敗・資源不足ではHOLDを出し、child/contextと親の排他lockを保持して新操作を拒否する。元errorは成功に変えず、静止後も失敗として終了する。受理時刻はCLI dispatch時刻であり、ゲーム内save開始時刻とは主張しない。

停止中に巨大reportや画像を追加生成せず、小さなstop sidecarへrequest/最後の正式hash/count/errorを保全する。HOLD中のlauncher/inspect/archive/auditは拒否する。既存auditの別copy保存直前にもSTOP/資源/HOLDを確認する。HOLDを手で消して進行させる手順は設けない。

## C: 更改の共通検証

正常snapshot、inspect、Python cold復帰は同一 `renewalReadback.js` とCLIを使用する。同ID・healthy primary・許容archive receipt、revision厳密+1、対象/金額/年数/開始年度/guaranteed/pending、取引/留保各+1、他の全count不変、過去公式11hashを要求し、不一致で停止する。

追加の不変hashは同一proposal/action IDの新decision・transaction・holdを一意に除外し、残るeconomy全体（旧台帳/取引/回答/留保、順序、未知field、承認額）と全teamsを照合する。合法な派生変化のため除くのはhuman budgetと、humanの今回契約対象将来年度だけのminimumRosterReserveManYenの1field。過年度・他球団・term外floor、自軍選手を含む残りは保持する。公式native validatorも継続する。

旧r564実receiptに新hashを推定追加せず、証明欠落で拒否する回帰を残す。別の既存診断copyからr566を読み、公式pure reducerの未保存候補で共通照合が成立することを追加確認した（[小fixture](../../../../scripts/annual-played/fixtures/renewal-native-candidate-r566.json)）。候補r567は保存せず、native primaryはr566・全world SHA不変。これは新しい正式提示の成功や正常保存の実画面受入ではない。

## D: 再構築と継続手順

必須だったGit外controller、state reader、launcher、監視、境界pause、55件の既存controller回帰を `scripts/annual-played/` へ移した。廃止する旧待合wrapperは、新controllerがchildを起動/待機するため不要。今後Git外の旧コピーを実行しない。

5年childは排他的親lock、PID/startTicks、single-use token、正確なargv、canonical output/profileに束縛する。別CWD/別out/旧lease/HOLDから直接runnerを起動できない。serverはstrictPortを使用し、既存listener占有を拒否、実listenerのrepo/CWDと起動子孫PIDを照合する。5174へfallbackした別serverを5173の成功と認めない。

再構築にはGitだけでなく、上記rawの回収が必要。正式profileとreport/checkpointの絶対pathを保持して復元する。JSON worldだけではDB5全5storeの代用にならない。Node/Playwright/Pythonとseed/GM方針、5173 originは既存environment.jsonを参照。

```sh
# 依存未導入の再構築時だけ
npm ci
npx playwright install chromium
export PHASE2E_ROOT=/workspace/phase2e
python3 scripts/annual-played/launch-detached.py server
# STOPは保持。排他lock・閉原本・hash検証済み別copyで読むだけ。
python3 scripts/annual-played/continue-validated-save.py --preserve-inspect
```

inspectは原本をmountせず、STOPのSHAを維持し、GM flagなしで同ID/primary/revision/全hash/countを比較する。probeとpreservation-receiptは保持する。元reportに旧失敗が残る場合、後日容量方針が成立しSTOPを履歴保全して解除した後、同source全manifest・元report SHA・製品tree・全stageが一致するreceiptだけで `continue-validated-save.py --reviewed-native-receipt=絶対path` を起動できる。元失敗は保持し、未知差分は拒否する。STOPを解除する自動処理はない。**現在は容量不足なので、この解除/runner起動を行わない。**

正式再開時は容量の再採取、監視再開、同一r566、承認済みGM方針、既存の5試合/PS単試合例外を維持する。原則10試合、既存例外理由は履歴のまま。段階ごとに容量を再評価し、失敗原因が更新されない反復をしない。

## E: 増加原因の限定計測

[計測ソース・結果・hash](./timing/README.md)を参照。2027/day2の読取、2028/day2の1試合、r566の1更改、全browser終了後のcompact report出力を直列に測った。各関数はinclusiveで重複し、足し算して全体や改善率にしない。計装overheadは未定量。

| 分類 | 実測 | 解釈/限界 |
|---|---|---|
| ゲーム計算 | 1試合UI80.53秒、Worker producer29.62秒 | producerは審査込み。純試合物理の時間は未測定 |
| 契約/履歴 | 同試合Worker inspect19.27秒、main inspect14.84秒。r566確定区間inspect20.91秒 | 同一履歴の反復審査/ledger訪問が主要な観測負荷。親子を合算しない |
| 保存 | 同試合commit40.88秒、内save19.07秒、dev indexedDb1.52秒、LS main0.3ms | commitはCAS/読戻/採用を含み、indexedDbも準備/codec込み。純I/Oではない |
| 読込/整合性 | 2027/day2 load2.93秒、内economy審査1.97秒。2028/day2 load5.95秒 | 年/phase/量が違う単発。毎年同条件の速度曲線ではない |
| UI | r566契約tab14.85秒、fill29ms/select34ms/preview89ms。ゲームcommit後観測tail上限1.044秒 | 純React描画は未分離。確定clickは既存30秒失敗で未完了 |
| tool | 現compact111,296,597Bの整形3.16秒/write1.12秒、world hash2027標本0.689秒 | parse3.12秒はsetup。旧pretty標本は除外・保持。新しい不変hashの増分は未計測 |

大report出力/圧縮を並行しなくてもr566確定clickの30秒失敗を再現し、cold primary566/holds57/全world SHA不変を確認した。未完了async saveはnullで、0msや未開始と決めつけない。元の4.0→13.7→41.4秒/試合は操作/保存/観測込み・条件差があるためゲーム計算単体の劣化率にはしない。

**主要な観測要因は履歴量に伴う契約/取引の反復審査と、それを含むcommit/readbackで、単なるディスクwriteやreportだけでは説明できない。** 改善候補は同一immutable履歴の検証結果再利用や重複projectionの削減だが、#592で採用を見送った候補を再実装しない。安全性・見込削減率は未評価で、上表のinclusive時間をそのまま効果としない。製品側の変更を始めるかは開発者の判断を待つ。

## 検証・レビュー・CI

局所回帰はoperation gate/resource/checkpoint/共通更改、Python全60件、synthetic DOM12件、archive9件を対象とした。実セーブ由来の未保存候補とmetadata fixtureを区別する。Pythonは非同期子processでgeneral/renewal/admissionに分け、既存のテスト制限を維持する。実5年運営/全監査は再実行していない。ローカル全build/全テストの重複は行わず、最新HEADの必須CIをPRへ記録する。

独立レビューでP2の会見呼出し誤記、server誤認、不変履歴の検証不足、単試合結果の未認識、再開receipt欠測許容を修正し、修正後の近い正常例を確認した。最終差分の追加P2以上なし。さらにHOLD再検査、未確認GMを画面移動で隠さない点を確認。レビューは差分の安全性に限り、5年成立/容量受入ではない。

[CI879の2失敗調査](./ci879/ci879-load-block-evidence.json): f9b5247の必須20job中18成功。hub-navigationの72/74成功、2件は初期page.goto('/')のload待ちで30秒失敗。local309requestは約1.3〜1.4秒で完了し、外部Google Fonts CSSだけ未完了だった。mainからsrc/e2e/CI/依存差分なし。CSS応答を保持/解放する別診断で同じ30秒停止と解放直後loadを再現した。**既存の外部CSS依存が表面化した失敗で、新製品回帰の証拠はないが、CI879は失敗のまま。** ネットワークのDNS/TLS等のどの層かは不明。過去のfocus/press待機失敗とは別記する。既存受入テスト・期限・routeは変更しない。

推奨次工程は、永続保全先と追加容量/有限区間の証跡予算の確定、同じr566の読取確認、再開可否の再計算。製品性能の改善判断と正式5年再開の判断を分ける。5年成立前の10年着手・一般公開・自動マージは行わない。
