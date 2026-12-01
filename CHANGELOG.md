# 変更履歴

## 2026-12-01 CPU財務・初年度予算候補

- 新規annualゲームの初年度8年予算を既存収支profileと正式承認式で生成する明示producerを追加。非給与費控除後原資100%・支援0の候補を比較し、旧fixture/セーブへ自動適用しない。
- 初回CIで顕在化した既存の球歴fixtureの乱数依存を固定実在IDで解消。元assertを維持し、球歴未記録の対照を追加。製品のposting処理は不変。
- 財務E2Eの第2回価格確認にも既存のフォーカス準備assertを追加。保存hash等は保持し、3幅×Chromium/WebKit6件を確認。製品UI・保存方針は不変。
- 増減制限は明示nullで解除可能にし、旧数値100（0〜2倍制限）の意味を維持。予算0から回復不能となる候補設定を回避する。
- 5seed55CPUで最少支配下7→57、SB7/19人解消。初年度SB赤字、2球団の先発不足、自由契約供給0が残り、複数年運営/本番校正完了とはしない。schema1/DB5/公開OFF維持。[原因・比較・レビュー・限界](docs/validation/cpu-finance-health/README.md)。


## 2026-11-30 CPU契約整理の編成優先度

- 選手ID順の先着予算消費を、確定来季役割・受諾可能費用・現在/将来価値で審査する順序へ変更。育成を必要支配下より先行させず、成功時だけ層を更新する。
- #567の来季名簿を共通抽出。正式予算/保証/留保/受諾/70枠/保存形式は維持。5seed55CPUの平均56.24→58.24人、人数悪化0。SBの保証予算不足は残存し、年度運営可能とは認定しない。
- [全球団前後比較・再現・残存課題](docs/validation/cpu-roster-health/README.md)。年度完走/正式市場競争・公開は未接続、実iPhone Safari未実施。


## 2026-11-29
- GM-01: CPU来季編成・補強需要・FA/自由契約候補・全年度費用/補償・球団内仮想計画を読み取り専用で評価するAPIを追加。既存能力/人数/方針/共通取引審査を再利用し、正式提示・年度完走・公開には未接続。保存形式/既存履歴を維持。

## 2026-11-21
- PR #564 P2: 年度末成長・要求年俸の保存前は、正当な自球団更改/獲得pendingがない空ターン進行を共通reducerと契約画面で拒否。旧pendingの回答・取消/replay・第37/38の救済、成長後/旧native/旧posting/legacy、既存保存境界と期限を維持。

## 2026-11-20
- GM-01 A1-3c-1: native契約画面のオフ時計・回答予定・1ターン進行を既存更改/獲得schedulerと保存barrierへ接続。現在期日→1刻み→新期日を一保存にまとめ、失敗/復旧・旧session/revision・旧成長前pendingを検証。CPU更改/満了/FA供給は後続。公開OFF/schema1/DB5。

## 2026-11-05 ポスティング・FA資格統合
- ポスティングの認定季欠損による不明判定 → 固定した最初のプロ入り年から終了済みシーズンまでの経過年数へ統一。25歳以上かつ6年以上で契約金プール制限免除とし、申請・球団承認とは分離する。
- FAの120日換算・初期残高未記録 → 145日相当の7/8/9年、行使後580日、143ゲーム日の決定的換算へ統一。公式保有権と推定残高を分け、実在・架空選手の不足値を固定する。
- 旧保存は元カウンターと履歴を維持して別資格領域へ移行。過去v1 snapshotは旧ルールで検証し、新規v2には固定事実の一致を要求する。将来年度の市場補充も保存年度を使用する。
- #548依存、公開OFF/schema1/DB5を維持。初期人数・出典・回帰・独立レビュー・残る制度上の限界は[検証記録](./docs/validation/unified-eligibility/README.md)、最終HEADのCIは[PR #549](https://github.com/shotaro-hue/baseball-manager/pull/549)を参照。

## 2026-10-30 GM-01C-2G-2
- 保護名簿の候補表示から、人的補償の一括指名・競合裁定・既存/将来契約移管・減額金銭の両側精算・翌春二軍加入までを共通取引へ追加。同一リーグと当該年度勝率の優先を使い、競合敗者は再指名待ちを維持する。
- 過年度給与と契約条件を維持し、受取予算/70人枠を原子的に再検査。JSON後の再適用と履歴照合、過年度draft割当の再活性化防止を検証。通常トレードの既存退団参照除去を共用したが動作は維持する。
- 本番hook/CPU/Worker/UI、旧保存移行/年度更新は未接続。詳細はdocs/validation/gm-01c-2g2/README.md。

## 2026-10-30 PR #514 初期編成の回帰修正
- 初期編成中に降格した守備要員の再呼出しが、同じ計画で付いた待機日数に阻まれる問題を修正。二塁の守備配置が崩れて捕手3人の補充も止まるケースを固定乱数で再現し、以前からの待機制限を維持した。共有の全自動編成処理にも適用する。
- FA・保存形式は変更しない。詳細はdocs/validation/pr514-initial-coverage/README.md。

## 2026-10-30 PR #514 WebKit操作修正
- 通知・ニュース・OBで、オートセーブ成功の重複通知が本文を押し下げ、押下中の「一覧に戻る」が成立しない競合を修正。成功表示は共通ヘッダーに集約し、手動保存・警告・失敗の通知は維持する。
- 実保存を押下中に完了させるブラウザ回帰を追加。FA基盤の本番未接続・保存形式・ゲーム処理は維持。詳細はdocs/validation/pr514-webkit-return/README.md。

## 2026-10-29 GM-01C-2G-1
- 人的補償の名簿未記録 → 共通取引でFA補償案件ごとに独立した保護名簿を確定し、元の非保護選手と現在の対象を照合して候補を表示できる基盤を追加。提出/取引履歴のJSON照合と再適用を保護する。
- 給与・予算・名簿配置は変更しない。人的補償の選択/移管/精算はG-2、CPU/UI/年度更新/保存移行/本番接続は後続。詳細はdocs/validation/gm-01c-2g1/README.md。

## 2026-10-29 GM-01C-2F
- A/B FA他球団移籍の一律受諾保留 → 旧年俸・初回/反復の根拠付き案件では、補償額を留保した受諾と旧球団の金銭のみ選択による両側精算を追加。根拠未記録は受諾保留を継続する。
- 未精算の翌春加入を拒否し、精算・加入・後日の移籍をJSON再読込と取引履歴で保護する。本番hook/CPU/Worker/旧保存への接続、人的補償・人数上限・期限処理は後続。詳細はdocs/validation/gm-01c-2f/README.md。

## 2026-10-27 GM-01C-2A
- 新制度の契約区分を「現在名簿だけから分類」から「明示した契約区分と転換日の台帳境界を正本として分類」へ拡張。未記録のC-1基盤入力は従来どおり扱い、転換時に区分を推測しない。
- 共通取引で育成から支配下への転換を追加。70人上限、月割りの年俸差額、年度別予算/最低維持費、二軍残留、確定IDを原子的に更新し、契約の終了年と保証を維持する。本番hook・保存・UIの有効化は後続C-2/Dであり、既存ゲームには未接続。

## 2026-10-25 QA-04A
- 100試合まとめ進行で全球団のスコア履歴が直近20試合に欠落する不具合を修正。詳細ボックススコアの120試合上限と軽量スコアを分離し、勝敗・日程・両球団の得失点を回帰検証する。既に欠落した旧セーブの結果は推測復元しない。
- 新規から実143試合→オフシーズン→翌年初戦の保存再開を検証し、通常CI外の既存8specを継続ゲートへ追加。完全バックアップと実iPhone受入は別工程。

## 2026-10-24 UI-04D
- 通知・ニュース・記録・OB・設定をDES-01へ移行。検索/40件一覧、スマホの選択詳細と位置/フォーカス復帰、保存された状態と年度の表示を整備。
- ゲームルール・保存形式・完全バックアップは変更しない。検証結果と未検証事項はdocs/validation/ui-04d/README.mdとPR本文を参照。

> 最新エントリが最上部。過去のエントリは削除しない。
> 仕様本文を変更した場合は「旧 → 新」を明記、内部バグ修正のみの場合は概要のみ記録。

---

### 2026-10-24 — SAVE-CAPACITY-2: 不変打球履歴の参照付き回収

- 現在のセーブ・バックアップ2世代と、生存するタブの未保存/再試行中の参照を保護し、到達不能な打球versionだけを回収。通常は5分間隔、世代準備の容量不足時と削除後は強制確認する。
- Native Web Lockの生存参照を使い、タブ終了で孤立したデータを次の回収対象にする。取消は進行中のseal終了も待ってから自分の行だけを削除する。
- DB接続epochを4→5へ更新し、保護処理のない旧v4以下の版指定接続を拒否。既存5ストア・全データ・保持年数を維持。完全バックアップ・復元は保留。
- [計画](./docs/implementation/archive-retention-plan.md)・[検証と限界](./docs/validation/archive-retention/README.md)。

---

### 2026-10-24 — SAVE-01B-0C-FIX: 履歴再試行の順序と保存別の失敗判定

- 新しいbatchの待機/書込中に古い失敗を再投入せず、古い書込の失敗も後続の新しいbatchを置換しない。同期書込例外ではbatch/集計/meta全体をabortして二重集計を防止。
- receipt/保存の履歴判定と再試行をsaveIdで絞り、別セーブの失敗を保留したまま現在の保存結果を報告。同じ保存処理内で履歴修復できた場合はreceiptを再確認。
- 捕手診断の比較に同じ外部run IDを入力し、ゲーム状態/乱数の一致検証を維持。GC・長期容量・実iPhone・完全export/importは別工程。

---

### 2026-10-23 — SAVE-01B-0C: 採用した進行と不変の打球履歴を保存へ接続

- 通常・手動試合・1日Worker・まとめ進行の履歴を一意なrunへ段階保存し、進行結果の採用時にだけ対応するreceiptをstateへ反映。取消/staleの履歴を通常集計へ流さず、保存・再開・年度更新へ定長参照を引き継ぐ。
- 既存ストア内に圧縮した不変versionとSHA-256参照を保存。厳密読取はrootが参照する版だけを辿り、同IDの旧版・先行履歴・欠損/改変・別saveIdを混同しない。過去の対応不明データは未検証のまま保全する。
- 古い失敗runの再試行による新しい集計の巻戻りを防止。StrictModeの最初の手動試合を採用し、通常/手動試合の結果・ニュース・取引公開を採用後へ遅延。
- 主ゲーム保存と履歴の失敗を区別。旧コードによる公開の完全排除、採用済みversionのGC/削除時回収、長期容量・工程全体メモリ、実iPhone/Files、完全export/importは未完了。

---

### 2026-10-23 — SAVE-01B-0B: 旧版のDB接続拒否と保存失敗案内

- IndexedDBの接続版を3→4へ更新し、既存のストア・索引・全行を維持。更新後は版3以下を指定する旧コードの再接続を拒否する。更新を妨げる接続や応答のない待機は保存失敗として扱い、失敗した要求の遅延upgradeを中止する。
- 接続妨害・待機時間超過・旧版の保存失敗を診断と復旧案内へ接続。無版指定raw writer、localStorageへの直接書込、既に進行した旧公開、不変archiveとrootの対応、実iPhoneと完全export/importは未対応。

---

### 2026-10-23 — SAVE-01B-0A: 打球アーカイブの製品共通排他

- 通常書込・再試行・集計backfillの読取から置換まで・削除をorigin共通のarchiveロックへ統合。読取側が同ロックを保持中は、更新済みの別タブによる変更を待機させる。ブラウザでロック非対応なら変更せず再試行可能な失敗にする。
- 保存形式やroot公開処理は変更なし。旧版タブ/raw writerの排除、不変archiveとrootの対応、実iPhone、完全export/importは未完了。

---

### 2026-10-23 — SAVE-01B-0: 不具合再現テストの分離と大容量ZIPの独立検証

- 既知のroot/archive不整合・同ID置換・ロック非参加のassertionをcharacterizationへ移動。毎PRで別レポートを作り、変化はCI警告と生の失敗結果で示す。通常の正常動作の回帰ゲートには混在させない。
- 16/64 MiBの生成Fileを実ダウンロードし、Pythonで全manifest・件数・欠損/重複・SHA-256と決定的入力の全バイトを64 KiB単位で独立検証する。製品保存コード・スキーマは未変更、実iPhoneと完全export/importは未検証。

---

### 2026-10-18 — AI-03: CPU編成循環と新人機会の比較

- 実候補・観測を更改前に一度生成し、必要な主力・控え・捕手と契約を保護しながら、実指名できる新人による満了選手の更新を判断する。
- 若手比較対象なしの0基準を修正。同役割の代替候補の多重留保を避け、市場の例外獲得と失う新人機会を比較する。10/20点、初期65、通常67、70上限、給与/成長/成績式は維持する。
- 更改・市場・指名の理由を永続stateへ蓄積しない診断sinkへ出力。長期受入とCIの結果は[AI-03記録](docs/implementation/ai-03.md)へ記載する。
- 同条件3seed×10年の前後比較は70人82.7→4.8%、指名0最長4→1年、基準0の将来例外284→0。複数年連続無出場/支配下超過/負予算/二軍未実施0、補強後捕手6–9。[固定原本・途中不足と検証制限](docs/validation/ai-03/README.md)を保持する。

---

### 2026-10-18 — PR #479: CPU指名選手の継続的無出場を修正

- 二軍の能力優先選考で外れ続ける健康な野手に、当年度の実測出場数に基づく最多1人のDH機会を設ける。投手は通常の休養・状態条件内で実測BFの少ない候補へ先発機会を回す。実測は移籍前も合算し、旧推定は混ぜない。
- 前年度の編成・打線見直し日を翌年へ持ち越し、定期見直しが止まる不具合を修正。年度更新の保存候補で両日付をリセットし、保存失敗時は旧年度を保つ。
- 定期的な全自動見直しで、実測出場のない一軍控え野手1人へ二軍実戦の機会を作る。両打線の守備先発・捕手・登録制約・手動操作を保護し、試合前と試合後の実測contextを各進行経路へ接続。
- 人数・投打配分・捕手最低人数・10／20点の定数、成長式、給与式、既存セーブの所属・主位置・履歴は維持。校正の不合格原本も保存し、最終3シード×10年のCPU652コホートは初年度無出場・複数年連続無出場とも0。70人偏重と4年連続指名0等の残るP2・検証制限は[検証記録](docs/validation/roster-planning-65/farm-opportunities/README.md)を参照。

---

### 2026-10-17 — PR #479: 初期編成の特殊入力と長期検証の証跡

- 捕手と各守備位置の最低補充枠を投打目標より先に確保。実在情報を変更せず、65人を超える補充は必要な場合だけ70人以内で行い、両立不能な入力を明示エラーにする。既存セーブの強制移行・バランス定数の変更なし。
- 10年校正でCPU捕手が2〜3人へ減り二軍未実施が発生したため、既存の捕手6人の不足分を最後の実枠へ留保し、捕手補充だけに例外を追加。65/67/70・32/33・10/20点は変更しない。
- 長期検証は1workerへ制限し、全製品ソース・依存版の固定照合、年度別JSONの原子的保存、最終assert完了フラグを追加。長期結果と未検証範囲は実装記録へ記載する。
- 変更前後3seed×10年・保存再開280回を完了し、原本・年度別720行を保存。捕手枠修正後の二軍未実施0を確認したが、CPU新人の9年連続無出場が残るため、長期品質の受け入れとマージ判断はNO。

---

### 2026-10-12 — UI-02A: 共通の一軍・二軍編成概要をDES-01へ移行

- 打線・入替候補・投手・二軍の概要をネイビーの所属人数帯と白い表へ移行。スマホは名前の下に守備・指標をまとめ、打順・入替を横スクロールなしで操作可能にする。PCは役割・指標を列で比較。
- 能力の実測0を維持し、状態やHRの欠落を70／0へ補わない。一軍成績と二軍実測・旧推定を区別し、二軍の育成所属・再登録待ちも実データから表示。
- 既存のID=0、打順・DH・守備を引き継ぐ入替、負傷候補の禁止、選手詳細、詳細設定の昇降格・育成・継投と保存形式を維持。選手詳細・比較や詳細設定全体の刷新は後続。実操作・画面比較・未検証範囲は`docs/implementation/ui-02a.md`。
- ロードマップを#454までのマージ実績へ更新。新UIの適用範囲と残工程を区別する。

---

### 2026-10-12 — UI-01C: 1試合結果をDES-01へ移行

- 結果画面をネイビーの勝敗要約・白い記録表へ移行。スマホは概要→イニング→個人成績、PCはイニング・勝敗投手と個人成績を左右に配置。球団・選手名、数値、既存の打者／投手切替を維持。
- 数値を右揃え・同じ書体に統一し、球団／名前列を固定。長い名前の省略をなくし、44px以上の操作と表内スクロールを維持。先攻／後攻の行順とホームの最終回Xを表示上で対応付ける。
- 結果欠落・個人成績未記録・集計中・集計失敗を区別。集計失敗後に読み込み表示を残さない。保存成功は推測で表示しない。
- FIX-S4のW/L/S・集計処理、試合計算・保存形式・ナビ・戻り先を維持。旧CSSの該当する表指定のみ新画面から除外。ロードマップも#453までの実マージ状況へ更新。範囲・検証・例外は`docs/implementation/ui-01c.md`。

---

### 2026-10-12 — FIX-S4: 結果画面の勝敗・セーブ投手表示を保存履歴へ整合

- 結果画面独自のW/L/S判定を既存`computeBoxScore`へ接続。救援投手の決勝点失点・再逆転時に先発へ誤ってLを表示する問題を修正し、勝敗投手カードと投手成績表を同じ判定に統一。
- 自チームのホーム／アウェイを既存の表裏へ対応付け、`scorer`のみの旧ログは入力を変更せず表示時に変換。試合計算・公式成績更新・保存形式・デザインは変更しない。
- ホーム／アウェイの固定ログVitest、360/390/1440pxの実ブラウザ、オートシム保存／ロード／再開、既存DHあり／なし戦術試合の表示・履歴照合を追加。検証記録は`docs/implementation/fix-s4.md`。

---

### 2026-10-12 — UI-01B: DES-01ホームをモバイル・PCへ適用

- 旧Calmホーム → ネイビー要約帯・白い対戦面・青い主操作。順位、勝敗分、直近5試合、次の対戦、要確認、結果への導線を両描画経路で共有する。PCの実打線・選手詳細・比較を維持。
- 保存の実処理結果を非永続の表示へ接続し、保存待ち/中/失敗/成功と部分保存の注意を区別。ロード直後のidle/dirty=falseのみでは成功を表示しない。
- まとめ進行・自動編成の操作を共通部品へ移行。ゲーム処理・ナビID・保存形式・年度更新ルールは変更しない。
- PR #452の全件CIで発見した契約タブへのホーム履歴依存を解消。順位contextの計算をホーム分岐内へ限定し、既存の二軍契約解除回帰テストを維持。
- レビュー修正: 共通「1試合」の非表示をホーム設定内だけへ限定。HubShellへ結果mapを渡し、ホームと他タブで重複試合の進行禁止を一致させる。main追従時もFIX-S2/AI-02の履歴を保持。
- CIで再現した低速CPU初期化後の保存ボタン無効化を修正。初期保存の実成功時刻を既存自動保存間隔へ反映し、直後の重複保存を抑止。初期化終了時の実キュー表示も更新。既存初期化E2E・待機時間は維持。
- 検証・承認画像との差異は`docs/implementation/ui-01b.md`。

---

### 2026-10-12 — AI-02: CPUドラフトの投手役割別補強判断

**仕様本文への影響あり（§4.7 CPU補強評価）**

- 旧: 先発・中継ぎ・抑えのいずれかにニーズがあれば全投手へ26／24点。新: 既存組織評価に接続し、組織不足・先発将来層不足へ適合する役割に26／24点。所属層はあるが利用不能な稼働不足では13／12点。球威不足の役割横断加点は維持し、加点は累積せず最大値を使う。
- 確定指名配列の互換アダプタを設け、実ドラフトのpool／drafted／teamsから拒否・他球団・所属競合・重複・ID 0を再評価。取得や保存形式、乱数分岐、枠数は変更しない。
- 役割別Vitest、実DraftScreen回帰、保存→ロード→次巡CPU指名の既存draft E2Eを追加。係数理由と固定候補の前後比較は `docs/implementation/ai-02.md`。

---

### 2026-10-12 — FIX-S2: 球団比較の一軍成績・契約年俸整合性

- 旧: ERA/OPSの実測0が欠測になり、一軍から降格すると比較成績から消失。総年俸は一軍のみで、未記録の年俸も0扱い。新: 分母が成立した実測0を保持、一軍記録のある二軍選手を含め、`stats2`は除外。守備は現一軍打線を維持。
- 年俸は既存`contractPayroll`の一軍・二軍・育成の重複除外済み年額を使用。欠損／不正値があれば「確認済み額・集計不完全・人数」を表示し、総額として断定しない。
- 比較の母集団・年額・単位を明記。エンジン/React回帰と実Appの比較・保存・再開E2Eを追加し、既存比較specも通常CIへ登録。保存形式・OPS丸め・他画面の集計・ゲーム処理は変更しない。詳細は`docs/FIX_S2_CLUB_COMPARISON.md`。

---

### 2026-05-03 — fix: バッチシム完了後に画面が次へ進まない問題を修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `setAllTeamResultsMap` をチャンク方式（30件×16回）で更新していたため、チャンクごとに React が再レンダリングを行い、モバイルで著しく処理が遅くなっていた。`setBatchProgress(null)` と `setScreen("batch_result")` が呼ばれるまでに時間がかかりすぎ、プログレスバーが 65/65 のまま止まって見えた。
- 修正: チャンク分割ループを廃止し、全試合分の差分を先に `patches` オブジェクトにまとめてから `setAllTeamResultsMap` を1回だけ呼ぶ O(n) 方式に変更。書き込まれるデータ（打者・投手成績・スコア）は変更なし。

---

### 2026-05-02 — fix: 異常打高（打率0.425）の根本修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `LA_NOISE=12` / `LA_DEFAULT_MID=12` で打球角度が0°〜24°に集中、ライナー67%・フライ0%の非現実的分布（NPB実績: ゴロ45%/ライナー20%/フライ35%）
- 根本原因②: 「安全弁」コードがアウトの20%を単打に変換し、逆方向は5.5%のみで安打を大量に上積みしていた
- 根本原因③: フライ捕球率が0.66と低く、フライ発生時のBABIPも高止まりしていた
- 修正: `LA_NOISE 12→16` / `LA_DEFAULT_MID 12→8`、フライ判定閾値 25°→18°、フライ捕球率 0.66→0.88（浅）/ 0.50→0.78（中）/ 0.34→0.55（深）、ライナー捕球率 0.44→0.55 / 0.34→0.45、安全弁アウト→単打変換を削除
- 期待効果: BABIP 0.55→0.29、打率 0.425→約0.244（NPB基準相当）

---

### 2026-05-02 — fix: simulation.js の classifyBattedBallType 未import による ReferenceError 修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `classifyBattedBallType` が `physics.js` に追加されたが `simulation.js` の import 文に含まれておらず、1打席進む操作でエラーバウンダリが発動していた
- 修正内容: `src/engine/simulation.js` 3行目の import 文に `classifyBattedBallType` を追加

---

### 2026-05-01 — fix: 打球速度表示単位を km/h に統一（UI表記のみ）

**仕様本文への影響なし（表示文言の修正のみ）**

- `src/components/Baseball3DModal.jsx` の打球速度チップ表示を `mph` から `km/h` に変更
- 画面内の表示文言を検索（`mph`, `打球速度`）し、UI上で `km/h` 以外の打球速度単位が残っていないことを確認
- `src/components/ui.jsx` の用語説明（「打球の初速（km/h）」）と整合していることを再確認
- ⚠️ 既存セーブデータへの影響なし: 内部保存値の変換・マイグレーション【＝保存形式の変更処理】は実施していない

---

### 2026-05-01 — CPUフロントAI強化 + 球団方針UI（feat）

**仕様本文への影響あり（§4 CPU AI・§6 トレード）**

- `getFrontOfficePlan`（`trade.js`）: `rebuildYears`・`prospectDepth` をリビルド判定に追加、新シーズン検出バグ修正
- `getFrontOfficePlanPublic(team)` を公開エクスポートとして追加
- `weightedPlayerValue(p, mode)`: contend/retool/rebuild/neutral 4モードで選手評価を差別化
- `generateCpuOffer`・`generateCpuCpuTrade`: mode に基づく選手価値で買い手/売り手を判定
- farm 選手もトレード候補に含める（rebuild 球団は farm を売らない）
- `processCpuFaBids`（`contract.js`）: rebuild 時は若手(≤25歳)に+15, 老齢(≥32歳)に-10; contend 時はベテラン(≥29歳)に+10
- `StandingsTab.jsx`: 「🏢 球団方針」ボタン追加 — 各CPU球団のモード(🏆/🔧/🔄/⚖️)・トレード姿勢・再建年数・理由を表示
- `src/constants.js` に FA モードボーナス定数 3件追加（`CPU_FA_REBUILD_YOUNG_BONUS` 等）

### 2026-05-01 — スプリングトレーニング + 選手比較UI（feat）

**仕様本文への影響あり（§3 画面フロー・§4 ゲームシステム追加）**

- `draft_review` → `spring_training` → `new_season` の画面フロー追加
- `SpringTrainingScreen`（`Screens.jsx`）: 3タブ構成（キャンプレポート・コンディション・選手比較）
- `generateSpringTraining()`（`useOffseason.js`）: 全選手のコンディション変動（±15）を生成
- キャンプ台頭選手（ファーム若手・potential≥60・年齢≤26）に+20ボーナス
- 不調選手（一軍高齢選手）に-15ペナルティ
- `handleSpringTrainingComplete()`: condition 適用 → `handleNextYear()` の2段処理
- 選手比較タブ: 同一ポジション複数選手を並べてOV・昨年成績・コンディション変動を表示
- `src/constants.js` にキャンプ定数 6件追加（`CAMP_COND_VARIATION` 等）

---

### 2026-05-01 — 物理演算打撃シミュレーション Phase 3（df51cf8）

**仕様本文への影響なし（内部実装のみ）**

- physResult の走塁・得点への完全反映（Phase 2 残件）
  - d→hr 昇格時にランナー全員生還・rbi 正確加算
  - hr→d 降格時に打者 2 塁止まり・d の進塁ルールを適用
- lookup table 化（EV 60〜115 × LA -10〜50°、3416 エントリ）
  - scripts/gen-physics-lookup.js で事前生成
  - simulation.js の calcBallDist を O(1) の lookupBallDist に置換
- モンテカルロ検証スクリプト（scripts/monte-carlo-validate.js）
  - 25 打者×投手ペア × 2000 打席 = 50000 打席を検証
  - HR率・K率・BB率が NPB 2024 許容範囲に収まることを確認

---

### 2026-04-30 — fix: 飛距離過大・150mシングル問題を修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `EV_FLOOR=112mph` が非現実的に高く、弱い打球でも MLB 最強打者レベルの EV が生成されていた（NPB 平均 ~88mph に対し最低値が 112mph）
- 修正①: `src/constants.js` の `EV_FLOOR: 112 → 72`、`EV_POWER_SCALE: 34 → 33`、`EV_STUFF_SCALE: 16 → 14` に変更。power=50 打者の平均 EV が ~129mph → ~89mph に正常化
- 根本原因②: `adjustResultByPhysics` が `'hr'` と `'d'` のみを補正対象としており、シングル・トリプルは飛距離チェックを受けずログに「dist=150m, result=s」が残っていた
- 修正②: `src/engine/simulation.js` の `adjustResultByPhysics` を `'s'` と `'t'` にも拡張。フェンス距離+8m を超えた打球はすべて HR に変換

---

### 2026-04-30 — fix: 3D打球リプレイのスプレー角反転・軌跡距離ズレを修正、視認性を改善

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①（B1）: `BallTrajectory` のアジマス計算が `sprayAngle * PI/180` のため、小角度（左翼判定）が RF 方向へ飛んでいた
- 修正①: アジマスを `(sprayAngle - 45) * PI/180` に変更し `x=sin(az)*dist`、`z=cos(az)*dist` で LF/RF を正しく一致させた
- 根本原因②（B2）: モーダルが `DRAG_COEFF=0.18` の独自近似を使用しており、表示飛距離（`calcBallDist` 結果）と 3D 着地点がズレていた
- 修正②: `physics.js` に `calcTrajectory(ev, la)` を追加（同一 `DRAG_COEFF=0.35` で数値積分）し、モーダルのアニメーションをこの軌跡で統一
- 視認性改善: ベースダイヤモンド・投手マウンド・ファウルポール・フェンス距離ラベルを追加、カメラ低角度化・ズーム有効化・ボール影を追加

---

### 2026-04-29 — feat: CPU球団フロントAIを戦略モード対応に拡張

**仕様本文への影響あり（トレードAI挙動）**

- `frontOfficePlan`（`contend/retool/rebuild/neutral`）を評価する `evaluateFrontOfficePlan` を追加
- トレード評価を「現在価値・将来価値・契約価値」の重み付き計算へ変更し、モード別で優先度を切替
- `rebuild` 時の若手重視補正、`contend` 時の即戦力重視補正を `evalTradeForCpu` に追加
- シーズン進行中（CPUオファー生成・CPU同士デッドライントレード）にフロント方針を再評価して反映
- 関連ユニットテスト（戦略判定/モード別評価）を追加

---

### 2026-04-29 — docs: SPEC.md の最終更新日と変更履歴リンクを更新

**仕様本文への影響あり（ドキュメント整備のみ）**

- `SPEC.md` の先頭「最終更新」表記を 2026-04-29 に更新
- 目次の「変更履歴」リンクを `../CHANGELOG.md` から `./CHANGELOG.md` に修正（リポジトリ直下配置と整合）

---

### 2026-04-26 — balance: 打率過剰・盗塁数過剰を NPB 実績に近づける調整

**仕様本文への影響あり（§7 ゲームバランス定数）**

- `contact.hi`: 0.260 → 0.240（上位層打率の上限を旧値に戻し、首位打者を .370→.330 前後に）
- `hitMod`: 1.10 → 1.02（全体打率の底上げを縮小し投高打低への逆振れを防ぎつつ引き下げ）
- 盗塁成功率ベース: 0.65 → 0.60・上限: 0.92 → 0.85（NPB 実績 70-75% 目標）
- 自動盗塁試図確率: 速80+/技70+ 28%→22%、速70+/技60+ 18%→12%、速60+/技50+ 8%→4%

---

### 2026-04-26 — fix: 先発投手の異常投球回・先発のセーブ取得・コンディション未回復バグを修正（B27）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `initGameState` でブルペン構築時にローテーション登録投手（登板日以外）も含めていたため、先発投手が他の試合にロングリリーフとして登板し投球回が1シーズン 270+ IP に達していた
- 根本原因②: セーブ判定 (`applyGameStatsFromLog` / `computeBoxScore`) が今日の先発でないことしか確認せず、先発タイプ (`subtype !== '先発'`) チェックが欠如しており先発投手にセーブが付いていた
- 根本原因③: `applyPostGameCondition` で登板しなかった投手のコンディション回復処理がなく、シーズン中盤以降すべての投手が condition=20 (下限) に張り付いていた
- 修正①: `simulation.js:initGameState` — `myBullpen/opBullpen` から `rotation` 登録投手を除外
- 修正②: `postGame.js:applyGameStatsFromLog` / `computeBoxScore` — SV 条件に `p.subtype !== '先発'` を追加
- 修正③: `postGame.js:applyPostGameCondition` — 登板なし投手の日次コンディション回復を追加（+8〜+14/日、recovery 能力値に連動）

---

### 2026-04-26 — fix: CPUチーム1軍ロースターに先発投手が2人しか残らないバグを修正（B26）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `cpuAutoManageTeam` のファーム昇格ロジックが `effScore` 順（総合スコア）で投手を昇格させるため、複数シーズン経過後に先発が引退・FA離脱しても中継ぎ系が優先昇格。結果として `newRotation` が 2 人のみになり、1 投手が 70+ 試合先発する異常が発生していた
- 修正内容: Section 1 と Section 2 の間に「先発ローテ確保ステップ（1.5）」を追加。1軍の `subtype=先発` 投手が 6 人未満の場合、farm から `subtype=先発` 選手をスコア順に優先昇格させる。空き枠がない場合は最弱の非先発投手を降格させて入れ替える（`src/hooks/useSeasonFlow.js`）

---

### 2026-04-26 — fix: 自動編成バランスレコメンドが満員時に機能しないバグを修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `buildRosterRecs` でロースターが28人満員（openSlots=0）の場合、昇格フェーズが `slotsLeft=0` でスキップされ、同種別スワップのみ実行 → 投手/野手バランスを崩せない構造になっていた
- 根本原因②: 同種別スワップ（`fp.isPitcher===ap.isPitcher`）は投手↔野手のバランス調整を行えない
- 修正: `buildRosterRecs` にフェーズ3（クロス種別バランス調整）を追加。投手不足時は「最弱野手 → 二軍・最強farm投手 → 一軍」のswapレコメンドを生成。野手不足時も同様。仮想ロースターを使って変更を積み上げることで重複・矛盾のないレコメンドを保証
- `cpuAutoManageTeam` にも同一クロス種別ロジックを追加

---

### 2026-04-26 — feat: 自動編成バランス改善（投手/野手比率考慮 + 全件レコメンド）

**仕様本文への影響あり（§4 ロースター管理）**

- `buildRosterRecs` に投手/野手バランスボーナスを追加: 1軍の投手数が目標（13人）を下回る場合は昇格候補の投手スコアに+20、野手数が目標（15人）を下回る場合は野手に+20を付与。降格候補のソートにも同ロジックが適用されるため、過多の種別が優先的に降格推薦される
- 昇格推薦件数を「3件固定」から「空き枠すべて」に拡張
- スワップ推薦の件数上限（6件）を撤廃し、スコア差閾値を超える全候補を列挙
- `cpuAutoManageTeam`（CPU自動編成）にも同じバランスロジックを適用
- 定数追加: `OPTIMAL_PITCHER_COUNT=13`、`ROSTER_BALANCE_BONUS=20`（`src/constants.js`）

---

### 2026-04-26 — fix: CPUローテに中継ぎ混入で先発1回交代バグを修正（B25）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `cpuAutoManageTeam` が先発5人チームのローテを6枠埋めるため `relievers.slice(0,1)` で中継ぎを補充。その中継ぎが登板すると `autoSwapPitcher` で `isStarter=false` 判定され1イニング後に強制交代
- 修正: `newRotation = starters.slice(0, 6)` に変更。先発のみをローテーションに入れ、余った中継ぎは全員ブルペンパターンへ（`useSeasonFlow.js:172`）

---

### 2026-04-26 — fix: 試合結果の投手名「?」表示 / CPU先発無条件交代バグ（B23・B24）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `findPlayer(team, id)` が `team.players` のみ検索し `team.farm` を見ていなかった。試合後に怪我自動降格した投手が farm に移動すると名前が「?」になっていた
- 修正①: `findPlayer` に `?? team?.farm?.find(...)` フォールバックを追加（`Screens.jsx:68`）
- 根本原因②: `autoSwapPitcher` の先発交代条件 `(gs.inning >= 7 && lead > 0)` が疲弊度チェックなしで動作し、フレッシュな先発も7回リードで強制降板していた
- 修正②: 条件に `&& fatigueWarning` を追加。疲弊83%未満の先発は7回リード時も続投可能に（`simulation.js:644`）

---

### 2026-04-26 — balance: 投高打低緩和・中立化（bbMod / hrMod / hitMod 調整）

**仕様本文への影響あり（§7 リーグ環境係数）**

- `bbMod`: 1.00 → 1.30（四球率 5.6% → 目標 7.3%、NPB基準に合わせ四球を増加）
- `hrMod`: 1.00 → 1.35（HR率 1.3% → 目標 1.8%、NPB基準に合わせ本塁打を増加）
- `hitMod`: 1.05 → 1.10（打率 0.230 → 目標 0.244、安打率をさらに押し上げ）
- ERA は BB/HR/H 増加の連鎖で 2.26 → 3.5 台への改善を期待
- 変更ファイル: `src/engine/simulation.js`（DEFAULT_LEAGUE_ENV）

---

### 2026-04-26 — feat: バッチシム中自動編成オプション + リーグ全体成績ランキングタブ（U10・U11）

**仕様本文への影響なし（内部実装のみ）**

- **U10 バッチシム中自動編成オプション**: バッチシムUI（まとめてシムボタン）にチェックボックス「自動編成も実行」を追加。ONにすると7日ごとに自チームも `cpuAutoManageTeam()` で打順・ローテ・ロスターを最適化。`handleBatchSim` / `handleSeasonSim` に `autoManageMyTeam` 引数を追加。残り全試合シムボタンも同設定に連動
- **U11 リーグ全体成績ランキングタブ**: `LeaderboardTab.jsx` を新規作成し「分析」セクションに「ランキング」タブとして追加。全12球団の打者（PA≥10）・投手（IP≥5）を一覧。ヘッダークリックで昇順/降順ソート切替。現在のソート指標の上位3名を🥇🥈🥉メダルカードで強調表示。自チーム選手は青色バッジで識別
- 変更ファイル: `src/hooks/useSeasonFlow.js`・`src/App.jsx`・`src/components/tabs/LeaderboardTab.jsx`（新規）・`src/components/Tabs.jsx`

---

### 2026-04-26 — fix: トレード補強ポイント表示・バッチシムヤクルト戦スキップ（B21・B22）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①（B21）: `TradeTab.jsx` の `analyzeTeamNeeds(t).map(n=>"📌"+n)` で `n` がオブジェクト `{type, score}` のため `[object Object]` と表示されていた。`n.type` を参照するよう修正
- 根本原因②（B22）: `runBatchGames` の `oppId ? newTeams.find(t=>t.id===oppId) : null` が JavaScript の falsy 評価により、ヤクルト（チームid=0）を対戦相手とする日に `opp=null` になり試合を毎回スキップしていた。`scheduleMatchup ? newTeams.find(t=>t.id===scheduleMatchup.oppId) : null` に修正
- 変更ファイル: `src/components/tabs/TradeTab.jsx`・`src/hooks/useSeasonFlow.js`

---

### 2026-04-25 — fix: 二軍降格デッドロック・ドラフト選手支配下登録・FA一軍超過（B20）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因①: `demote` 関数 (`useGameState.js`) の `farm.length >= MAX_FARM` チェックに育成選手が含まれるため、ドラフト指名（育成:true）でファームが埋まると一軍超過時でも降格不能なデッドロックが発生
- 根本原因②: 国内・外国人FA獲得コード (`App.jsx`) に `MAX_ROSTER` チェックがなく、一軍が28人満員でも直接追加されて超過状態になっていた
- 修正①: `demote` チェックを `farm.filter(x=>!x.育成).length >= MAX_FARM`（支配下ファームのみカウント）に変更
- 修正②: ドラフト指名選手を `育成:false`（支配下）・`salary: max(MIN_SALARY_SHIHAKA, p.salary)`・1年契約で追加するよう `handleDraftComplete` を変更
- 修正③: 国内FA獲得・外国人FA獲得とも一軍枠満杯 (`players.length >= MAX_ROSTER`) の場合は二軍スタートへ誘導
- 変更ファイル: `src/hooks/useOffseason.js`・`src/hooks/useGameState.js`・`src/App.jsx`

---

### 2026-04-25 — feat: CPU球団自動ロスター管理（㊶）

**仕様本文への影響なし（内部実装のみ）**

- `cpuAutoManageTeam(team)` 関数を `useSeasonFlow.js` に追加。バッチシム中、`CPU_AUTO_MANAGE_INTERVAL`（7日）ごとに全CPU球団へ適用
- 処理内容: ① 一軍/二軍スワップ（昇格・降格・スコア差スワップ）② 打順自動設定（MRV ヒューリスティック）③ 投手ローテ・継投パターン自動割当
- スコアロジックはユーザー側の `autoSetFullRoster` / `buildRosterRecs` と同等（能力値×実成績ブレンド、育成加点）
- 外国人4人枠・クールダウン中選手の昇格禁止・育成フラグ（`isIkusei`）の一軍登録禁止を考慮
- `CPU_AUTO_MANAGE_INTERVAL = 7` を `constants.js` に追加
- 変更ファイル: `src/constants.js`・`src/hooks/useSeasonFlow.js`

---

### 2026-04-25 — balance: 投高打低緩和 + リーグ環境ノブUI

**仕様本文への影響あり（§7）**

- `kMod`: 1.00 → **0.89**（実NPBデータの stuff>50 標準による三振過剰を抑制）
- `hitMod`: 1.00 → **1.05**（安打率を NPB 実績水準に近づける）
- `BalanceTab` に「リーグ環境設定」セクションを追加: kMod/hitMod/hrMod/bbMod をスライダーで調整可能。変更は `myTeam.leagueEnv` に保存され次試合から即時反映
- 変更ファイル: `src/engine/simulation.js`・`src/components/tabs/BalanceTab.jsx`・`src/App.jsx`

---

### 2026-04-25 — feat: 一括自動編成・能力値×成績ブレンドスコア（U1c）

**仕様本文への影響なし（内部実装のみ）**

- ロスタータブのサブタブ行右端に「🔄 一括自動編成」ボタンを追加。野手打線・投手ローテ・ブルペンパターンを `replaceFullRoster` により1回のstateアップデートでアトミックに確定
- 昇降格レコメンド評価スコアを `rosterRecScore`（新関数）に刷新:
  - **投手**: 能力ベース×0.55 + ERA成績スコア `(5.0-ERA)×35` + WHIP成績スコア `(1.5-WHIP)×50`。登板ゼロの場合は能力のみ（ペナルティなし）
  - **野手**: OPS主体（既存式を維持）
- 育成加点ロジックを追加: `potential≥ROSTER_DEVREC_POTENTIAL_MIN(65)` かつ `daysOnActiveRoster<ROSTER_DEVREC_DAYS_MAX(20)` のファーム選手に `ROSTER_DEVREC_BONUS(+12pt)` を加算しスワップ・昇格推薦を優先
- 定数3件追加（`ROSTER_DEVREC_BONUS` / `ROSTER_DEVREC_POTENTIAL_MIN` / `ROSTER_DEVREC_DAYS_MAX`）を `src/constants.js` に追加
- 変更ファイル: `src/constants.js`・`src/hooks/useGameState.js`・`src/App.jsx`・`src/components/tabs/RosterTab.jsx`

---

### 2026-04-25 — feat: 投手自動編成・昇降格レコメンド（U1b）

**仕様本文への影響なし（内部実装のみ）**

- 投手・継投タブの先発ローテーションカードヘッダに「自動編成」ボタンを追加
- 先発スコア（スタミナ×2.0 重視）で `subtype==="先発"` を最大6枠の先発ローテーションに自動確定。不足分は中継ぎ系をスタミナ順で補充
- 中継ぎスコア（球速×2.0 重視）でローテ外投手をソートし、クローザー・セットアッパー・7回担当・middleOrder を自動割当
- ボタン押下と同時に野手側と同じ昇降格レコメンド（buildRosterRecs）を生成・表示
- `replaceRotation(rotationIds, patternPatch)` ハンドラを `useGameState.js` に追加し、rotation と pitchingPattern をアトミックに更新
- 変更ファイル: `src/hooks/useGameState.js`・`src/App.jsx`・`src/components/tabs/RosterTab.jsx`

---

### 2026-04-25 — feat: ロスタースワップレコメンド（自動編成拡張）

**仕様本文への影響なし（内部実装のみ）**

- 「自動編成」ボタン押下時に打順最適化と同時にロスター編成レコメンドを生成し、タブボタン下にインラインパネルとして表示
- レコメンド3種類: **昇格**（1軍枠に空きあり → 能力値上位の二軍選手を推薦）、**降格**（1軍枠超過 → 能力値下位の一軍選手を推薦）、**スワップ**（1軍枠満員でも二軍に有力選手がいる場合 → 入れ替えペアを提示）
- 各レコメンドに「▶ 実行」ボタン（個別実行）と「▶ すべて実行」ボタンを設置。実行後はパネルを自動更新
- 外国人枠（MAX_外国人_一軍=4）・登録抹消クールダウン・育成フラグ・怪我状態を考慮して候補を絞り込む
- `ROSTER_SWAP_SCORE_THRESHOLD=15` を `src/constants.js` に追加
- 変更ファイル: `src/components/tabs/RosterTab.jsx`・`src/constants.js`

---

### 2026-04-23 — balance: 財務収入カーブ調整 + fix: 契約延長オファー単位修正

**仕様本文への影響なし（内部実装のみ）**

- `calcRevenue` の計算式を見直し、予算に比例して無制限に収入が伸びる構造を廃止。予算影響は平方根ベース + 上限/下限クランプに変更し、試合ごとの収入を現実的なレンジへ調整
- 球場レベル倍率・スポンサー収入・グッズ比率を定数化し、ゲームバランス調整しやすい構成に整理
- 契約延長オファー画面の年俸入力を「万円」単位に統一修正（表示ラベルと内部値の不一致を解消）
- `finance.test.js` を追加し、収入レンジと球場投資による増収が維持されることを自動テスト化

---

### 2026-04-22 — fix: 盗塁ゼロバグ修正（realplayer.js の speed/stealSkill 基準値）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `realBatterToPlayer` が speed/stealSkill を `stats.SB`（2025 開幕直後スナップショット、最大 8）から算出しており、全実選手の値が 30〜38 に集中。`quickSimGame` の盗塁試行閾値 sp≥60 を誰も超えられず盗塁が 0 になっていた
- 修正内容: `bestSB = Math.max(SB, ...(history ?? []).map(h => h.SB || 0))` でキャリア最高盗塁数を取得し、speed・stealSkill・baseRunning の sc() 計算に使用。career-best SB 35 前後の走り屋が speed≈64、SB 50 の俊足選手が speed≈78 に正規化される

---

### 2026-04-22 — fix: 投手敗戦条件を go-ahead run 方式に修正

**仕様本文への影響なし（内部実装のみ）**

- `postGame.js` の `applyGameStatsFromLog` / `computePitching` を修正
- **旧**: L（敗戦）は常に先発投手に付与（中継ぎがリードを失っても先発の L になっていた）
- **新**: ゲームログを再走査し「相手チームが最終的に勝ち越したプレイの pitcherId」を特定して L を付与（先発・救援問わず）
- 同点以降にチームが逆転した場合は losingPitcherId をリセットし、最後の勝ち越し投手を正確に特定
- 特定できない場合（全イベント rbi=0 等）は従来通り先発にフォールバック

---

### 2026-04-21 — feat: 投手タブ画面リデザイン・7回担当指名投手追加

**仕様本文への影響あり（§4 ゲームシステム — 継投管理）**

- 投手ビューのセクション順を変更: 投手陣テーブル（削除）→ ①先発ローテーション → ②継投 → ③その他中継ぎ投手
- 「指名投手」セクションを「継投」にリネーム。スロットを 9回（抑え）・8回（セットアッパー）・7回担当の3本に拡張
- `pitchingPattern.seventhId` フィールドを追加。7回限定の指名投手を設定可能
- `simulation.js` に `'seventh'` targetRole を追加。7回ブリッジ状況（inning=7, lead -2〜+4）で `seventhId` 指名投手を優先起用
- 投手陣の全体テーブルを削除し、球速・制球・変化球・ERA・WHIP・強化フォーカス・↓二軍ボタンを各セクション行に移植

---

### 2026-04-20 — feat: 複数守備適正・コンバートシステム（e82bcc6）

**仕様本文への影響あり（§5 データモデル）**

- `player.positions: { [pos]: number }` フィールドを新設。選手生成時にポジションごとの習熟度（0〜100）を管理
- 生成時ルール: 遊撃手→二塁手・三塁手、二塁手→遊撃手・三塁手、中堅手→左右翼手、左右翼手→もう一方の外野、一塁手→左右翼手、捕手・三塁手→一塁手（各75%確率）
- `player.convertTarget: string|null` フィールド追加。コンバート指示中のポジションを保持し、試合進行ごとに+0.5習熟度上昇
- `simulation.js` の `fieldingLevel` 計算に習熟度ペナルティを適用（`0.7 + prof/100 * 0.3` 乗数）
- `RosterTab` の野手テーブルに「適正」列（副守備位置と習熟度）・「コンバート」列（目標ポジション選択）を追加

---

### 2026-04-20 — fix: 年度別成績タブの通算OPSがNaNになるバグを修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `CareerTable.jsx` の `totals` オブジェクトに `D`（二塁打）・`T`（三塁打）・`BB`・`HBP`・`SF`・`K` が含まれておらず、`saberBatter(totals)` 内でこれらが `undefined` → `NaN` に伝搬してOPSがNaNになっていた
- 修正内容: `totals` の `sumK` 呼び出しに欠けていた6フィールドを追加。また個別年度行・通算行のOPS表示に `>0` ガードを追加し、打席なし選手で "NaN" ではなく "---" を表示するよう統一

---

### 2026-04-18 — feat: 年度別成績欄に所属チーム列を追加

**仕様本文への影響なし**

- `src/components/tabs/CareerTable.jsx`: 打者・投手テーブルの「年度」列右隣に「チーム」列を追加。通算行はチーム名なし（空セル）
- `src/engine/realplayer.js`: `resolveTeamName` ヘルパーを追加し、`npb2025.js` の `career[].{team,from,to}` を参照して各年度の実際の所属チーム名を `careerLog` に反映

---

### 2026-04-18 — fix: 年俸の単位混在を修正（円→万円に統一）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `npb2025.js` / `TEAM_DEFS.budget` は万円単位だが、`fmtSal` が円単位を前提に `/10000` していたため、山田哲人（50000万円=5億円）が「5万」と表示されていた。また `MIN_SALARY_SHIHAKA/IKUSEI` が円単位（4200000/2400000）、`player.js` 生成式に `*100` が余分に入り、`POP_RELEASE_SALARY_THRESHOLD` も円単位だった。
- 修正内容:
  - `src/utils.js` `fmtSal`: 万円単位前提に変更。1億円以上は `X.X億円`、未満は `X万円` 表示
  - `src/constants.js` `MIN_SALARY_SHIHAKA`: 4200000 → 420（万円）
  - `src/constants.js` `MIN_SALARY_IKUSEI`: 2400000 → 240（万円）
  - `src/constants.js` `POP_RELEASE_SALARY_THRESHOLD`: 50000000 → 5000（万円: 5000万円相当）
  - `src/engine/player.js`: 投手・野手の年俸生成式から `*100` を削除（万円で 0〜60000 に統一）
  - `src/engine/contract.js`: moneyScore の floor を `100000`（円単位の誤り）→ `MIN_SALARY_SHIHAKA`（420万円）に変更

---

### 2026-04-17 — fix: シーズン開始年を2025→2026に修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `useGameState.js` の `useReducer` 初期 state で `year: 2025` とハードコードされていた
- 修正内容: `year: 2026` に変更。2026年はシーズン日程を `getDefaultParams(2026)` で自動算出（開幕3/27、交流戦6/3等）

---

### 2026-04-16 — feat: 他チーム試合結果閲覧・試合前バリデーション強化・エラーダイアログ

**仕様本文への影響あり**

#### 機能A: 他チーム試合結果の閲覧（全チームボックススコア対応）

- `computeBoxScore()` を `postGame.js` に追加: `log` / `inningSummary` からイニング別得点・打撃成績・投手成績を算出するピュア関数
- `allTeamResultsMap` 状態を新設（ランタイムのみ、localStorage 非保存）: 全チームの試合ごとにボックススコアを蓄積。`handleAutoSimEnd` / `handleTacticalGameEnd` / `runBatchGames` の3パスすべてで記録
- `TeamDetailScreen.jsx` を新規作成: チーム情報のフルスクリーン表示（ロスター・成績 / 日程・結果 / 移籍履歴タブ）。`TeamModal` のオーバーレイ形式を廃止し `screen="team_detail"` で専用画面へ遷移
- `BoxScoreModal.jsx` を新規作成: イニング別スコア表 / 打撃成績表（AB・H・HR・RBI・BB・K）/ 投手成績表（IP・H・ER・BB・K・結果 W/L/S）
- 日程・結果タブで試合結果ボタンをクリックすると BoxScoreModal を表示

#### 機能B: 試合前バリデーション強化

- `buildSimLineup()` を導入: CPU チームのラインナップを自動補完（外国人選手4人枠トリム + ポジション優先順で不足分補填）
- `handleStartGame` に試合前チェック追加: 一軍登録人数 MAX_ROSTER 超過 / 打順人数不足 / 外国人打順枠超過

#### 機能C: 試合前エラーダイアログ

- `pregameError` 状態を新設: バリデーション失敗時にオーバーレイダイアログを表示
- 「ロースタータブへ」ボタン（自動遷移なし）+ 「閉じる」ボタン

---

### 2026-04-16 — feat: 采配モード 攻守インジケーター＋当日成績表示

**仕様本文への影響あり（§15.9 追加）**

- スコアボード直下に全幅の攻守バナーを追加（攻撃中: 緑「⚔️」/ 守備中: 青「🛡️」）
- バナー右端に次打者名と当日の打撃成績（打数・安打数・HR）をコンパクトに表示
- 自チーム投手カードに当日成績（対戦打者数 / 奪三振K / 被安打 / 失点）を追加
- 次打者 vs 投手カードに当日打撃成績（打数−安打・HR・打点・四球）を追加
- 代打候補リストの各選手に当日成績をインライン表示
- モメンタムバー UI を廃止（ゲームロジックは維持）
- `getGameBattingStats` / `getGamePitchingStats` ヘルパー関数を TacticalGame.jsx に追加
- CSS に `.side-banner` / `.gstat` クラスを追加

---

### 2026-04-16 — fix: BalanceTab の ref 予約プロップバグ修正

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `Diff`/`StatusBadge` コンポーネントに `ref={...}` で NPB 基準値を渡していたが、`ref` は React 予約済みプロップのため受け取り側が `undefined` となり差分計算が NaN に。React StrictMode（二重レンダリング）でのエラー throw が ErrorBoundary を起動
- 修正内容: プロップ名を `ref` → `baseline` にリネーム（コンポーネント定義・行データオブジェクト・JSX 呼び出しの3箇所）

---

### 2026-04-16 — feat: リーグ分析タブ新設（BalanceTab）

**仕様本文への影響なし（内部実装のみ）**

- `src/components/tabs/BalanceTab.jsx` を新規作成
- ハブ画面タブバーに「分析」グループを追加し「⚖️ リーグ分析」タブを配置
- **Section 1: シーズン実績** — リーグ全12チームの打者・投手成績を集計し、打率/K率/BB率/HR率/ERA を NPB 2024 基準値と比較表示（5試合以上で表示）
- **Section 2: クイックシム** — 「実行」ボタンで合成選手 800 PA × 3 パターン（平均/強/一流）をその場でシミュレーション。実際のエンジン確率を NPB 基準と即時比較可能
- **Section 3: バランス設定値** — ABILITY_RANGE の天井値・単打抑制係数を読み取って表示。パラメータ変更の効果確認に使用

---

### 2026-04-16 — balance: 投高打低緩和（シミュレーションエンジン）

**仕様本文への影響あり（§7）**

- `ABILITY_RANGE.contact.hi`: `0.240` → `0.260`（一流打者の安打率天井を引き上げ。投手との能力幅の非対称性を緩和）
- `ABILITY_RANGE.p_stuff.hi`: `0.300` → `0.265`（最上位投手の K 率天井を 30%→26.5% に引き下げ）
- `calcPAProbs` 単打抑制係数: `/ 300` → `/ 400`（投手 stuff による安打率低下を緩和。pitStuff=70 で 6.7%→5%減、pitStuff=80 で 10%→7.5%減）

---

### 2026-04-15 — バッチシムニュース・過去日程閲覧・他球団情報拡張（U3/U4/U5）

**仕様本文への影響なし（内部実装のみ）**

- **U3: バッチシム試合結果ニュース** (`src/hooks/useSeasonFlow.js`)
  - `runBatchGames` のループ内で各ゲームの試合結果ニュース記事を生成・収集し、バッチ完了後に一括 `addNews` するよう修正
  - 勝利時: `NEWS_TEMPLATES_WIN`、敗北時: `NEWS_TEMPLATES_LOSE` テンプレートを使用
  - インタビューイベントも15%確率でバッチ中に生成
- **U4: 過去シーズン日程閲覧** (`src/hooks/useGameState.js`, `src/hooks/useOffseason.js`, `src/components/tabs/ScheduleTab.jsx`)
  - `useGameState` に `scheduleArchive` state（最大5シーズン）を追加
  - `handleNextYear` 実行時、現シーズンの `schedule` と `gameResultsMap` をアーカイブに保存
  - 日程タブに年度セレクターを追加。過去シーズンを選択するとアーカイブからカレンダーを表示
  - 過去シーズン表示時は最終成績（W/L/D）を `gameResultsMap` から集計して表示
  - 「今日のカード」「今後8試合」は現シーズンのみ表示
- **U5: 他球団情報モーダル拡張** (`src/components/TeamModal.jsx`, `src/App.jsx`)
  - `TeamModal` を3タブ構成に拡張: 「ロスター・成績」「日程」「移籍履歴」
  - **ロスター・成績タブ**: 野手（PA/AVG/OBP/HR/RBI/SB）・投手（W/L/SV/IP/ERA/K）を切り替え表示
  - **日程タブ**: 月セレクターで当該チームの試合スケジュール（H/V・交流戦バッジ付き）を一覧表示
  - `App.jsx` から `schedule`・`year`・`allTeams` props を追加渡し

---

### 2026-04-15 — バグ修正: 実選手の年度別成績で奪三振数が全て0になる

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `realplayer.js` の `historyPitcherEntry` が `npb2025.js` の `history` エントリから `K` フィールドを読もうとしていたが、実データは `SO` フィールドを使っているため常に `K=0` となり `Kp:0` が careerLog に格納されていた。同様に `realPitcherToPlayer` の現在成績読み取りも `K` を参照していたため投手能力値計算（k9）も誤っていた。
- 修正内容: `historyPitcherEntry` および `realPitcherToPlayer` の destructuring を `K` → `SO` に変更

---

### 2026-04-15 — 試合結果画面リデザイン（§15.8 追加）

**仕様本文への影響あり（§15 に §15.8 を追加）**

- `ResultScreen` を1行スコア表示から Yahoo Baseball スタイルの詳細画面へ再設計
  - **スコアヘッダー**: チーム絵文字・最終スコア・VICTORY/DEFEAT バナー・通算成績
  - **イニング別スコア**: `inningSummary` から 1〜9回＋計＋安列を生成（延長対応）
  - **責任投手**: 勝/敗/S を `log` から計算し表示（両チーム分）
  - **本塁打**: イニング順に全HR（ソロ/2ラン/3ラン/満塁）を列挙
  - **打者成績タブ**: 自チーム＋相手チームの打席成績（打率・打・安・点・本）
  - **投手成績タブ**: 自チーム＋相手チームの投手成績（回・安・振・四・失）＋勝/敗/S ラベル
- 変更ファイル: `src/components/Screens.jsx` のみ（engine/hooks/App.jsx への変更なし）
- `log` または `inningSummary` が空の場合も安全にフォールバック

---

### 2026-04-15 — バッチシム結果サマリー改善 U8（TBD）

**仕様本文への影響なし（UI拡張のみ）**

- `BatchResultScreen` に4つの情報カードを追加
  - 「順位変動」: バッチ前後のリーグ順位・勝敗推移を▲▼アイコンで表示
  - 「打撃ハイライト」: 全試合ログから自チームの本塁打打者・最大得失点差試合を集計
  - 「負傷アラート」: バッチ中に新規負傷した選手の名前・部位・日数を一覧表示（深刻度で色分け）
  - 「同日リーグ注目試合」: CPU vs CPU の大差（4点差以上）・接戦（1点差）試合を最大5件表示
- `useSeasonFlow.js` `runBatchGames` にバッチ前後の順位・成績・負傷リスト・CPU注目試合を収集する `batchMeta` state を追加
- 既存の個別試合ボタン・スコアボード詳細表示は変更なし

---

### 2026-04-14 — 投手画面・継投画面の統合（TBD）

**仕様本文への影響なし（内部実装のみ）**

- RosterTab の「⚾ 投手」「📋 継投」2サブタブを「⚾ 投手・継投」1タブに統合
- 上部：投手能力値テーブル（球速・制球・スタミナ・変化球・球種・ピンチ・ERA・WHIP・勝敗）
- 下部：先発ローテーション・指名投手・中継ぎ優先順カードを縦積み表示
- タブ数を5→4に削減（`view==="pattern"` 分岐を削除）

---

### 2026-04-12 — ロースター打順スワップ＋守備配置バリデーション（0578dd4）

**仕様本文への影響なし（内部実装のみ）**

- 打順変更を「挿入」から「スワップ」に変更し、選手の位置が直感的に入れ替わるよう修正
- DH ポジションを POSITIONS に追加、FIELDING_POSITIONS を新規エクスポート
- buildTeam() に dhEnabled フラグ追加（パリーグ: true、セリーグ: false）
- ロースタータブ離脱時に守備配置バリデーションを実行、不正状態では遷移をブロック

---

### 2026-04-12 — 日程タブ翌年バグ修正 B15/B16（3e1acf2）

**仕様本文への影響なし（内部実装のみ）**

- `handleNextYear()` に `setAllStarResult(null)` を追加し、前年オールスター結果が翌年に引き継がれないよう修正
- `buildMonthGrid()` で `monthEntries` を日付昇順ソートし、7月グリッドの終端が AS エントリ日付（7/16等）に引きずられて7/20以降が消えるバグを修正

---

### 2026-04-11 — ロースター打順・守備位置プルダウン化（コミットハッシュ）

**仕様本文への影響なし（内部実装のみ）**

- 野手ビューの打順列を "—/1〜9番" プルダウンに変更
- 指定スロット占有時は既存選手を押し出し方式で再配置
- 守備位置列を POSITIONS 定数ベースのプルダウンに変更
- 「入れる/外す」ボタンを削除し打順プルダウンに統合
- useGameState に setLineupOrder / setPlayerPosition を追加

---

### 2026-04-11 — ドラフトくじ引き2バグ修正（コミットハッシュ）

**仕様本文への影響なし（内部実装のみ）**

- fix: Draft.jsx の processLottery / advanceToNextConflict にて `String(t.id)===tid` で型不一致を解消
- fix: App.jsx の _r1winner を `Number(winner[0])` で数値保存し、全球団1巡目入団を修正

---

### 2026-04-11 — ドラフト指名結果バグ修正＋くじ引きループ演出（04925a0）

**仕様本文への影響あり（§4.7 ドラフトシステム）**

- [fix] handleDraftComplete: 全12球団の1〜6巡目指名を farm に反映（B-A）
- [fix] DraftScreen.cpuPick: _drafted 選手を avail から除外し2巡目以降の重複指名を防止（B-B）
- [fix] DraftScreen.myPicks: 1巡目指名（_r1winner）を自チーム指名済みリストに追加（B-C）
- [feat] DraftLotteryScreen: CPU間の重複排除を廃止し実際の競合が発生するよう変更
- [feat] DraftLotteryScreen: 複数競合を順番にくじ引き解決するループ（最大3回）を実装
- [feat] くじ引き画面に「競合N/M件目」インジケーターを追加

---

### 2026-04-11 — 翌年開幕時の日程タブ旧スケジュール表示バグ修正（a3d84b3）

**仕様本文への影響なし（内部実装のみ）**

- `handleNextYear` に `setSchedule` / `setGameResultsMap` / `setAllStarTriggerDay` の即時更新を追加
- 新シーズン開幕時に前シーズンの試合結果が日程タブに残る問題を解消

---

### 2026-04-11 — Playwright E2E テスト拡充（35ad9d0）

**仕様本文への影響なし（テストコードのみ）**

- `e2e/hub.spec.js`: HUB 画面・成績タブ・ロースタータブの基本動作テスト
- `e2e/game.spec.js`: オートシム 1 試合の実行〜成績反映（投手成績テーブル表示確認）
- `e2e/batch.spec.js`: 5 試合バッチシム〜HUB 戻り〜勝敗カウント確認
- ROADMAP の T7-E2E を 🔶 部分実装 → ✅ 完了に更新

---

### 2026-04-11 — 投手成績集計バグ修正（610620b）

**仕様本文への影響なし（内部実装のみ）**

- postGame.js: 盗塁企図イベント（isStolenBase:true）を投手 BF の集計から除外
- CareerTable.jsx: 通算統計の pitcherフィールド修正（BB→BBp, HRA→HRp, HBPp/Hp 追加）→ キャリア WHIP/FIP/xFIP が正常値に
- simulation.js: initGameState の myStarter フォールバックを全投手対象に緩和（全先発故障時の pitcherId undefined を防止）
- simulation.js: Math.random() 直接呼び出し5箇所を rngf(0,1) に置換

---

### 2026-04-09 — バグ修正: 成績タブ・投手ビューで ReferenceError

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `StatsTab.jsx` で `fmtIP` を使用していたがインポートに含まれておらず、投手タブ切り替え時に `ReferenceError: fmtIP is not defined` が発生
- 修正内容: `import { fmtAvg, fmtPct } from '../../utils'` に `fmtIP` を追加

---

### 2026-04-06 — バグ修正: 残り全試合シムで黒画面（B12）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: `runBatchGames` 内の `results` 配列に CPU 間トレード通知（`trade_news` 型）が混在していたにもかかわらず、`setRecentResults` / `setGameResultsMap` の functional updater が全エントリに対して `r.score.my` を参照。`trade_news` エントリは `score` フィールドを持たないため `TypeError` が発生し、React レンダーフェーズでクラッシュして黒画面になっていた
- 修正内容: `gameResults = results.filter(r => r.type !== 'trade_news')` で除外変数を作成し、`setBatchResults` / `setRecentResults` / `setGameResultsMap` の3か所すべてをゲーム結果のみに変更

---

### 2026-04-06 — 怪我の詳細化（コミットハッシュ）

**仕様本文への影響あり（§4.10）**

- 故障箇所（肩/肘/膝/腰/脇腹/足首）をランダム決定し player.injuryPart に記録
- injuryHistory（最大10件）で過去2シーズンの怪我歴を追跡
- 同部位の再発リスク: 怪我発生確率 ×1.2 倍・同部位が選ばれる確率 2倍重み
- PlayerModal・StatusBadge（CondBadge）に故障箇所を表示
- injury.test.js を新規追加（再発リスク・部位クリアの検証）

---

### 2026-04-05 — トレードデッドライン（84eb867）

**仕様本文への影響あり（§4.6 トレードシステム）**

- TRADE_DEADLINE_MONTH=7 定数を追加し、8月以降トレード不可の判定を gameDayToDate() ベースに変更
- classifyTeam() で球団を buyer/seller/neutral に分類
- tryGenerateCpuOffer() のデッドライン期間（7月）確率を最大40%に引き上げ
- CPU vs CPU デッドライントレード（generateCpuCpuTrade）を実装し runBatchGames / handleAutoSimEnd / handleTacticalGameEnd に組み込み

---

### 2026-04-04 — ドラフト1位指名クラッシュ＋ニュースバッジ修正（3e2f4c4）

**仕様本文への影響なし（内部実装のみ）**

- Draft.jsx `buildCpuPicks()` / `cpuPick()` で analyzeTeamNeeds 戻り値のオブジェクトを文字列として .includes() していた TypeError を修正（n.type.includes に変更）
- useGameState.js `tabBadges` に `news` キーを追加し、未回答インタビューがあるときニュースタブにバッジ表示
- handleInterview 呼び出し時にニュースアイテムへ `answered: true` フラグを付与し、タブ再訪後もバッジが消えたまま維持

---

### 2026-04-04 — メール・ニュース通知配信改善（ac0704f）

**仕様本文への影響なし（内部実装のみ）**

- メールオブジェクトの `subject` → `title` フィールド統一（championship / owner_trust / morale_warning / overseas_fa / hof）
- 全メールに `from`・`timestamp`・`dateLabel` を補完（MailboxTab の差出人表示が正常化）
- `handleTacticalGameEnd` 後に試合ニュース記事・インタビュー（35%確率）を生成するよう修正
- CPUトレードオファー発生確率: 5% → 15%
- 試合後インタビュー確率: 20% → 35%
- `handleAutoSimEnd` 時、自チーム選手の重傷（7試合以上離脱）をニュース記事として追加

---

### 2026-04-04 — バグ修正: 「ドラフトへ」ボタン押下でドラフト画面へ遷移しない（TBD）

**仕様本文への影響なし（内部バグ修正のみ）**

- 根本原因: PR #83 で `analyzeTeamNeeds` の戻り値が文字列配列 → `{type, score}` オブジェクト配列に変わったが `Draft.jsx` が未更新だった。`DraftPreviewScreen` レンダー時に `x.includes(...)` が `TypeError` を投げ画面がクラッシュしていた
- 修正内容: `Draft.jsx` 内の `analyzeTeamNeeds` 呼び出し箇所 3 箇所を `.type` プロパティ経由へ修正（`predictTeam`・overview tab の指名予想表示・teams tab のニーズラベル）

---

### 2026-04-04 — CPU球団の積極的補強 + 補強情報 UI（cfdc431）

**仕様本文への影響なし（内部実装のみ）**

- `analyzeTeamNeeds` 戻り値を `{type, score}` オブジェクト配列に変更（ニーズスコア導入）
- `processCpuFaBids` を多重獲得対応に改修（ラウンド制ループ・予算15%リザーブ）
- ヘルパー `calcNeedMatch` 追加（先発/抑え/中継ぎ/捕手/若手ニーズ対応）
- 定数 `CPU_FA_BUDGET_RESERVE_RATIO`・`CPU_FA_MIN_SCORE` を `constants.js` に追加
- オフシーズン終了後に `cpu_fa_summary` メールで他球団の補強情報をプレイヤーに通知
- `TeamModal` を新設（球団名クリック → ロスター + 移籍履歴表示）
- StandingsTab の球団名をクリッカブルに変更

---

### 2026-04-04 — 外国人選手獲得（コミットハッシュ）

**仕様本文への影響あり（§13.4）**

- 毎シーズン開幕時に外国人FA選手 5〜10 名を自動生成してFA市場に追加
- 代理人交渉 UI（最大2ラウンド: 年俸→年数）を FA タブに実装
- gameDay > 100 で交渉期限終了（7月末デッドライン）
- 外国人一軍枠超過時は二軍スタート契約に対応（枠自体は獲得を阻まない）
- CPU チームの外国人FA入札に farm 配置ロジックを追加

---

### 2026-04-04 — オールスタートリガー日の動的計算（コミットハッシュ）

**仕様本文への影響なし（内部実装のみ）**

- `ALL_STAR_GAMEDAY=72` の静的定数参照を廃止し、スケジュールから動的算出するよう修正
- `calcAllStarTriggerDay()` を `scheduleGen.js` に追加
- `useGameState.js` に `allStarTriggerDay` state を追加
- `useSeasonFlow.js` の発火ロジック3箇所を `allStarTriggerDay` 参照に統一

---

### 2026-04-04 — 日程タブのオールスター実施日カード削除（コミットハッシュ）

**仕様本文への影響なし（内部実装のみ）**

- ScheduleTab のオールスター情報カード（冗長・日付ズレあり）を削除

---

### 2026-04-03 — オールスターゲーム（78e915b）

**仕様本文への影響あり（§13.4 NPB固有システム）**

- ゲームDay 72 到達でセ/パ各29名を自動選出し、オールスター簡易試合を実行するフローを追加（通常進行は専用画面、バッチシムはニュース追記のみ）
- ファン投票（野手各ポジション + 先発3/中継ぎ1/抑え1）と監督推薦（セ16・パ15）による二段階選出ロジックを `src/engine/allstar.js` に実装
- `player.allStarSelections` カウンターを追加し、選出58名の通算選出回数を加算
- `AllStarScreen.jsx` を新規作成し、スコア・MVP・ファン投票/監督推薦一覧を表示
- `allStarDone` フラグを導入し、バッチシムを含めてシーズン中の重複発火を防止。年度更新時にリセット

---

### 2026-04-02 — 日程タブ UI 改善（週グリッドカレンダー・スコア表示・結果モーダル）

**仕様本文への影響なし**

- `src/components/tabs/ScheduleTab.jsx`: 月別カレンダーを chip フラット一覧から月曜始まり7列週グリッドに全面改修。ホーム（緑）/ビジター（青）/交流戦（紫）でセルを色分け。今日セルをゴールドでハイライト
- `src/hooks/useGameState.js`: `gameResultsMap` state（`{[gameNo]: {won,drew,oppName,myScore,oppScore}}`）と `pushGameResult` callback を追加
- `src/hooks/useSeasonFlow.js`: シングルシム・バッチシム・タクティカル試合終了の3か所で `pushGameResult` を呼び出し全試合スコアを蓄積
- `src/App.jsx`: ScheduleTab に `gameResultsMap` prop を追加
- ScheduleTab: 過去試合セルに ○/●/△ + スコアバッジを表示。クリックすると結果サマリーモーダル（日付・対戦相手・スコア・勝敗）をオーバーレイ表示
- ScheduleTab: シーズン進捗バー（X/143試合消化・勝敗・勝率）をタブ上部に追加
- ScheduleTab: 内部変数名の露出（`schedule[X]`等）を自然な日本語ラベルに修正

---

### 2026-04-02 — ㉝ ドラフト拡張（高校生/大学生/社会人区分・即戦力度）

**仕様本文への影響あり（§4.7 ドラフトシステム・§13.4 NPB固有システム）**

- `src/constants.js`: `PROSPECT_TYPE_WEIGHTS` / `PROSPECT_ENTRY_AGE` / `PROSPECT_READINESS_RANGE` を追加
- `src/engine/draft.js`: `initDraftPool` を `prospectType` → `entryAge` の決定論的フローに変更。`readinessScore`（0〜100）を全候補に付与。`recommendForTeam` が勝ち越しチームの即戦力需要を `readinessScore` で加点評価
- `src/components/Draft.jsx`: ドラフト展望「おすすめ」タブに即戦力/素材型フィルタボタンと readinessScore バーを追加。ドラフト会議画面の候補一覧に `prospectType` バッジ（社会人=緑/大卒=グレー/高校生=紫）を表示

**旧 → 新**: `makePlayer(pos, q, isPitch, rng(18, 22))` でランダム年齢 → `pickProspectType()` で区分先決定・`entryAgeFromType()` で年齢を導出

---

### 2026-04-01 — ㉛ ファン感情

**仕様本文への影響あり（§4.8 財務システム・§5 データモデル）**

- `src/engine/fanSentiment.js` **新規**: `calcPopularityDelta` / `calcOffseasonPopDelta` / `driftPopularity` / `applyPopularityDelta` の純粋関数。全てテスト可能
- `src/constants.js`: `POP_WIN_BASE` / `POP_WIN_STREAK` / `POP_LOSS_BASE` / `POP_LOSS_STREAK3` / `POP_LOSS_STREAK5` / `POP_DRIFT_RATE` / `POP_RELEASE_PENALTY` / `POP_RELEASE_SALARY_THRESHOLD` を追加
- `src/engine/player.js` / `src/engine/realplayer.js`: `buildTeam()` / `buildRealTeam()` に `winStreak: 0, loseStreak: 0` を追加
- `src/hooks/useSeasonFlow.js`: `handleAutoSimEnd` / `handleTacticalGameEnd` / `runBatchGames` の3経路（myId・opponent・CPU-CPU ループ）すべてに `applyPopularityDelta` を挿入。CPU-CPU ループに `calcRevenue` による CPU 収益計算も追加
- `src/hooks/useOffseason.js`: `handleRetirePhaseNext` でオフシーズン終了時に全チームの popularity をリーグ順位・優勝結果に基づき補正 → 50へドリフト。`handleNextYear` / `handleWaiverPhaseNext` にも streak リセット・放出ペナルティを追加
- `src/App.jsx`: `WaiverPhaseScreen.onRelease` / `ContractTab.onRelease` に年俸5000万超の選手放出時 popularity -3 ペナルティを追加
- `src/components/tabs/FinanceTab.jsx`: 「📊 ファン感情」カード追加（人気バー・連勝連敗バッジ・トレンドテキスト）

**popularity 変動一覧:**
- 勝利: +1（3連勝以上: +2）/ 敗戦: -1（3連敗: -2 / 5連敗: -3）
- 優勝: +15 / ペナント: +8 / CS進出: +3 / 最下位: -5 → 50へ10%ドリフト
- 年俸5000万超の選手放出: -3

---

### 2026-04-01 — T8 useReducer 移行

**仕様本文への影響なし（内部リファクタリング）**

- `src/hooks/gameStateReducer.js` **新規**: `SET_TEAMS` / `UPD_TEAM` / `SET_GAME_DAY` / `SET_YEAR` / `SET_MY_ID` の 5 アクションを持つ純粋 reducer。action.value が関数の場合は functional update として処理
- `src/hooks/useGameState.js`: `teams` / `gameDay` / `year` / `myId` の 4 つの `useState` を単一の `useReducer(gameStateReducer)` に置き換え。`upd()` も `dispatch({ type: G.UPD_TEAM, id, fn })` 経由に変更。外部 API（返却値）は完全に変わらず

---

### 2026-04-01 — ㉜ ポスティングシステム（二段階方式）

**仕様本文への影響あり（§5 データモデル・§13.4 NPB固有システム）**

- `src/engine/posting.js` **新規**: `calcPostingRequestProb(player)` / `calcPostingBid(player)` 純関数。`POSTING_FEE_RATE=0.20` / `POSTING_OVERSEAS_THRESHOLD=60`
- `src/constants.js`: `POSTING_FEE_RATE` / `POSTING_OVERSEAS_THRESHOLD` を追加
- `src/engine/player.js`: `makePlayer()` に `postingRequested: false` を追加
- `src/hooks/useOffseason.js`:
  - `handleRetirePhaseNext` — 海外FA処理の直後に自チーム選手のポスティング申請確率判定を追加。overseas≥60 の選手がオフシーズン一回判定で申請メール送信（overseas=80で50%、overseas=100で90%）
  - `handleMailAction` — `type==="posting_request"` を処理するブランチを追加。承諾→`calcPostingBid`で入札額計算・移籍金budget加算・選手ロスター除外・結果メール送信。拒否→モラル-10
  - `handleNextYear` — `postingRequested: false` リセットを追加
- `src/components/tabs/MailboxTab.jsx`: `type==="posting_request"` 専用UI（✅承認/❌拒否ボタン）を追加。typeIcon/typeColor に ✈️/💰 を追加

**フロー**: オフシーズン確率判定 → GMがMailboxTabで承認/拒否 → 承認時に即座にMLB移籍・移籍金収入（拒否時はモラル低下）

---

### 2026-04-01 — ㉚ 記者会見（簡易版）+ T7 Vitest 拡充

**仕様本文への影響あり（§13.3 フロント・メディア関係、§14 保守性）**

- `src/constants.js`: `PRESS_CONFERENCE_INTERVAL = 15` を追加
- `src/engine/pressConference.js` **新規**: `PRESS_QUESTIONS`（5パターン）、`calcPressDelta(choice)` / `pressCycleIndex(gameDay)` / `pickQuestion(gameDay)` 純関数を実装
- `src/engine/frontend.js` **新規**: `calcOwnerTrustDelta(myId, myTeam, playoff)` を App.jsx から抽出してエクスポート（テスタビリティ向上）
- `src/hooks/useGameState.js`: `pressEvent` / `lastPressDay` state を追加。`gameDay` 変化時に `PRESS_CONFERENCE_INTERVAL` チェックして自動発火する `useEffect` を追加。`handlePressAnswer(choiceIdx)` コールバック（人気度・全選手モラルに反映）を追加
- `src/components/PressConferenceModal.jsx` **新規**: 質問+3択回答モーダル。回答後に効果を表示（人気±/モラル±）
- `src/App.jsx`: `calcOwnerTrustDelta` を `./engine/frontend` から import に変更。`PressConferenceModal` を HUB に配置し `pressEvent`/`handlePressAnswer` を接続
- `src/engine/__tests__/frontend.test.js` **新規**: `calcOwnerTrustDelta` の全目標×シナリオ 12 ケース
- `src/engine/__tests__/pressConference.test.js` **新規**: `calcPressDelta` / `pressCycleIndex` / `pickQuestion` 14 ケース
- **合計テスト数**: 32 → **58** 件（+26）

---

### 2026-03-31 — ㉙ 選手個別コミュニケーション + T6 JSDoc 型注釈

**仕様本文への影響あり（§5 データモデル・§13.3・§14 保守性）**

- `src/constants.js`: `TALK_COOLDOWN_DAYS = 18` を追加
- `src/engine/player.js`: `makePlayer()` に `lastTalkGameDay: 0` を追加。`makePlayer` / `buildTeam` / `developPlayers` / `calcRetireWill` / `rollRetire` に JSDoc (@param/@returns) を追加
- `src/engine/simulation.js`: `calcEffectiveFatigue` / `initGameState` / `processAtBat` / `quickSimGame` に JSDoc を追加
- `src/hooks/useGameState.js`: `handlePlayerTalk(pid, talkType)` コールバックを追加。会話タイプ（praise/playing_time/contract/trade_rumor）別のモラル変動ロジック + 18試合クールダウン。`TALK_COOLDOWN_DAYS` を import
- `src/components/tabs/RosterTab.jsx`: `TALK_OPTIONS` 定数を追加。5番目のサブタブ「💬 会話」を追加。モラル昇順で全一軍選手を列挙し、1選手ごとにインライン4択会話パネルを表示。クールダウン中はカウントダウン表示
- `src/App.jsx`: `RosterTab` に `onPlayerTalk={gs.handlePlayerTalk}` と `gameDay={gameDay}` を渡すよう更新

---

### 2026-03-31 — ㉘ フロント目標・信頼度 + U4 ナビゲーション整理

**仕様本文への影響あり（§5 データモデル・§13.3・§15 UI改善計画）**

- `src/constants.js`: `OWNER_TRUST_BUDGET_LOW/HIGH`・`OWNER_TRUST_FACTOR_LOW/HIGH` 定数を追加
- `src/engine/player.js`: `buildTeam()` に `ownerGoal: "cs"`・`ownerTrust: 50` を追加
- `src/engine/realplayer.js`: `buildRealTeam()` にも同フィールドを追加（`stadiumLevel`・`revenueThisSeason` も補完）
- `src/hooks/useOffseason.js`: `handleNextYear()` に信頼度ベース予算補正ロジックを追加（trust<30: ×0.8 / trust>80: ×1.15。自チームのみ適用）
- `src/components/Screens.jsx`: `NewSeasonScreen` に今季目標選択 UI を追加（4種類の目標カード: 日本一/ペナント優勝/CS出場/再建）
- `src/App.jsx`: `calcOwnerTrustDelta()` ヘルパーを追加。プレーオフ `onFinish` にて目標達成度→信頼度変動を計算・反映し、オーナー評価メールを送信。14タブを「試合」「編成」「球団」3カテゴリのグループ化ナビに変更（`TAB_GROUPS`）
- `src/components/DashboardTab.jsx`: オーナー目標・信頼度カードを追加（目標ラベル・信頼度ゲージバー・予算影響警告）
- `src/styles.css`: `.tabs-nav`・`.tab-group`・`.tab-group-label` スタイルを追加

---

### 2026-03-31 — ㉗ 選手育成目標設定（devGoal）

**仕様本文への影響あり（§5 データモデル・§13.2）**

- `src/constants.js`: `DEV_GOALS_BATTER`・`DEV_GOALS_PITCHER` を追加。各6〜7種類の育成目標定数（設定なし／一軍レギュラー狙い／打撃特化／守備強化／走力強化／支配下昇格目標 ほか投手版）
- `src/engine/player.js`: `makePlayer()` に `devGoal: null` を追加。`resolveTrainingFocusFromGoal(player)` 純粋関数を新規実装（devGoal → trainingFocus 自動マッピング。投手・野手で分岐し、「一軍レギュラー狙い」「支配下昇格目標」では選手の最弱能力を自動算出）
- `src/hooks/useGameState.js`: `setDevGoal(pid, goal)` コールバック追加。設定時に `resolveTrainingFocusFromGoal` で trainingFocus を自動更新。一軍・二軍両方に適用
- `src/components/tabs/RosterTab.jsx`: 二軍タブに「育成目標」列を追加。野手/投手で選択肢が異なるセレクタ（DEV_GOALS_BATTER / DEV_GOALS_PITCHER）を表示
- `src/App.jsx`: `onSetDevGoal={gs.setDevGoal}` を RosterTab に渡すよう追加

---

### 2026-03-27 — ㉖ 怪我降格・登録抹消10日ルール・支配下70人枠

**仕様本文への影響あり（§4.10・§7・§13.2）**

- `src/constants.js`: `INJURY_AUTO_DEMOTE_DAYS = 10`・`REGISTRATION_COOLDOWN_DAYS = 10`・`MAX_SHIHAKA_TOTAL = 70` を追加
- `src/hooks/useSeasonFlow.js`: `tickCooldowns()`・`autoInjuryDemote()` ヘルパー追加。全3ゲームパス（autoSim / tactical / batch）で ① 一軍クールダウンデクリメント ② 二軍 `tickInjuries` + クールダウンデクリメント ③ 怪我>10日の一軍選手を自動二軍降格 を適用。`useEffect([myTeam])` で自動降格・回復の通知を検知して `notify()` 発火
- `src/hooks/useGameState.js`: `demote()` で `registrationCooldownDays = 10` セット。`promote()` でクールダウン残りを事前チェック。`convertIkusei()` で支配下70人枠上限チェック
- `src/components/tabs/RosterTab.jsx`: 「支配下 XX/70」常時表示チップ。二軍行に怪我アイコン(`🤕N`)・クールダウンアイコン(`🔒N日`)表示。クールダウン中・怪我中の昇格ボタン無効化。一軍枠空き時に昇格推薦バナー表示（能力上位3名）

---

### 2026-03-27 — Playwright E2E テスト基盤追加（T7-E2E）

- `playwright.config.js`: Playwright 設定追加（Chromium・`webServer` で `npm run dev` 自動起動・baseURL=localhost:5173）
- `e2e/title.spec.js`: タイトル画面 E2E テスト（ゲームタイトル表示・セ/パ全12チーム表示・チーム選択→HUB遷移を検証）
- `SPEC.md`: ディレクトリ構成に `playwright.config.js` / `e2e/` を追記
- `ROADMAP.md`: 保守性セクションに `T7-E2E`（部分実装）を追記
- 方針: Tier 8 完了後にコアフロー（HUB・保存/ロード・試合シム）テストを拡充予定

---

### 2026-03-27 — ㉕ 育成→支配下昇格とFA管理

- `src/constants.js`: `ACTIVE_ROSTER_FA_DAYS_PER_YEAR = 120` を追加
- `src/engine/player.js`: `makePlayer` に `entryType`（高卒/大卒/社会人/外国人）・`daysOnActiveRoster: 0` を追加
- `src/engine/realplayer.js`: 実選手生成に `entryType` / `daysOnActiveRoster` を追加
- `src/engine/saveload.js`: `migratePlayer` に `entryType` / `daysOnActiveRoster` マイグレーションを追加
- `src/engine/contract.js`: `getFaThreshold` を `entryType` ベース・日数返値（高卒/外国人=960日、大卒/社会人=840日）に変更。FA比較を `daysOnActiveRoster` ベースに切り替え
- `src/hooks/useSeasonFlow.js`: 全3ゲームパスで一軍選手の `daysOnActiveRoster += 1`/日
- `src/hooks/useOffseason.js`: 海外FA判定を `daysOnActiveRoster` ベースに更新
- `src/components/PlayerModal.jsx`: 「FA まで X日（Y年相当）」・外国人は「外国人枠免除まであとX日」を表示
- `src/components/tabs/RosterTab.jsx`: 支配下登録直後に「↑一軍昇格」ボタンを表示する1フロー化
- `src/components/Draft.jsx`: ドラフト候補一覧に `entryType` バッジを表示
- `src/engine/__tests__/contract.test.js`: `getFaThreshold` テストを日数ベースに更新

---

### 2026-03-27 — ㉔ 二軍簡易シミュレーション（Tier 8 第1弾）

- `src/engine/simulation.js`: `farmSimGame(farmA, farmB)` 追加（期待値ベース高速シム、打席単位の解決なし）
- `src/engine/simulation.js`: `applyOneFarmGame()` 追加（1試合分のstats2デルタを各選手に加算）
- `src/engine/simulation.js`: `runFarmSeason(teams)` 追加（143試合バッチ処理、セ→イースタン/パ→ウエスタン）
- `src/engine/player.js`: `makePlayer` に `stats2: { PA, H, HR, W, IP, ER, K }` 初期化を追加
- `src/engine/saveload.js`: `migratePlayer` に `stats2` マイグレーションを追加（既存セーブの後方互換）
- `src/engine/awards.js`: `calcFarmAwards(teams)` 追加（首位打者・HR王・最多勝をリーグ別表彰）、`calcSeasonAwards` の戻り値に `farmAwards` を追加
- `src/hooks/useSeasonFlow.js`: シーズン終了時（3か所）に `runFarmSeason` を呼び出してfarm stats2を蓄積
- `src/components/tabs/RosterTab.jsx`: 二軍一覧に「二軍成績」列を追加（打者: 打率/HR、投手: 勝利数/ERA）

---

### 2026-03-26 — T5: セーブデータバリデーション（ローリングバックアップ・フィールドマイグレーション）

**仕様本文への影響なし（内部実装のみ）**

- `src/engine/saveload.js` に `validateAndMigrateSave()` / `migratePlayer()` を追加
- ロード時に必須フィールドの null チェックを実施し、欠落フィールドにデフォルト値を補完
  - 選手: `entryAge` / `serviceYears` / `ikuseiYears` / `condition` / `morale` / `trust` / `injuryDaysLeft` / `growthPhase` / `recentPitchingDays` / `careerLog` / `peakAbilities`
  - チーム: `pitchingPattern` / `stadiumLevel` / `revenueThisSeason`
- ローリングバックアップ2世代（`bk1` / `bk2`）を実装。`saveGame()` 時にローテーション、`loadGame()` 時にフォールバック
- `deleteSave()` でバックアップキーも合わせて削除

---

### 2026-03-26 — T3/T4 ファイル分割完了 + SPEC.md 同期

**仕様本文への影響あり（§2・§14）**

- **T3: App.jsx 分割完了**
  - 旧 63KB の App.jsx を `src/hooks/` 以下 3カスタムフックに切り出し
  - `useGameState.js`（258行）/ `useSeasonFlow.js`（402行）/ `useOffseason.js`（259行）
  - App.jsx は 198行の render coordinator に縮小
- **T4: Tabs.jsx 分割完了**
  - 旧 81KB の Tabs.jsx を `src/components/tabs/` 以下 12コンポーネントに分割
  - `Tabs.jsx` は 13行のバレルファイル（re-export）に縮小
- **§2 ディレクトリ構成更新**: `src/hooks/` ディレクトリ追加、`src/components/tabs/` サブディレクトリ追加、`src/engine/__tests__/` 追加
- **§14.2 Error Boundary**: 計画中（P0）→ ✅ 実装済み（fb47d0f）に変更
- **§14.3 ファイル分割計画**: 計画中（P1）→ ✅ 完了に変更（実装結果を記録）
- **§14.4 Vitest**: 計画中（P2）→ 🔶 部分実装（`contract.test.js` / `simulation.test.js` / `utils.test.js` の3ファイル）に変更

---

### 2026-03-25 — Tier 7 全完了: マルチシーズンフランチャイズ基盤（c1c404b）

**仕様本文への影響あり（§3・§4.3・§4.11・§4.12・§5・§9・§13.1・§15.4）**

#### ⑳ マルチシーズン継続

- `handleNextYear` 完全実装。`setSchedule` 呼び出しを含む全状態リセットを実行
- **予算リセット式**: `max(baseBudget × 0.5, baseBudget + revenue×0.6 − seasonalPayroll)`
- 選手全員の `age++`, `serviceYears++`, `ikuseiYears++`（該当者のみ）
- ローテーション・ラインナップ引き継ぎ（退団・引退選手を自動除外）
- **careerLog コンパクト化**: 25フィールド形式（CS/R/BS/evSum/evN/laSum/laN 除去）+ `teamId`/`teamName` 追加。25年分のプレイで localStorage 5MB 上限に余裕あり
- **NewSeasonScreen 新設**: ドラフト完了後に `new_season` 画面遷移。引退選手数・ドラフト指名数・ブレイクアウト選手名一覧を表示し「開幕！」ボタンでハブへ
- `newSeasonInfo` state（App.jsx）で オフシーズンサマリーを NewSeasonScreen に受け渡し

#### ㉑ 選手加齢・引退パイプライン

- **calcRetireWill 精緻化**: 旧テーブル（40歳:+50 / 38-39:+30 / 36-37:+15 / 35:+5）→ 新テーブル（42歳+:+80 / 41歳:+65 / 40歳:+50 / 38-39歳:+28 / 36-37歳:+12 / 35歳:+3）。シーズンエンド怪我（injuryDaysLeft ≥ 100）で +25 追加（§4.11 参照）
- **CPU alumni 修正**: CPU チーム引退選手が `t.history[]` に記録されていなかったバグを修正。`teams.map()` 内で直接 `history: [...t.history, ...cpuAlumni]` をマージ

#### ㉒ 能力自然変化（成長/衰退）

- **PITCHER_DECLINE_WEIGHTS 導入**: 投手衰退時の能力別ウェイト（velocity:1.4 優先低下）を追加（§4.12 参照）
- **晩年ブレイクスルー**: 28〜34歳・成長バジェット負の場合、2% 確率で衰退反転（1.5倍成長）
- **peakAbilities スナップショット**: `"peak"→"earlyDecline"` 遷移時に打者/投手能力値を `player.peakAbilities` に保存。衰退下限（peak × 0.6）計算に使用
- `growthPhase` 文字列を `"earlydecline"` → `"earlyDecline"` に統一（realplayer.js も修正）
- **GrowthSummaryScreen 衰退警告**: 33歳以上・能力低下幅 ≥ 5 の選手に「⚠️ 衰退警告」を表示

#### ㉓ 歴史データベース（完成）

- **RecordsTab 5サブタブ再編**: 今季表彰 / タイトル歴代 / 通算記録 / 年度別順位 / 殿堂
- **calcTitles()**: セ/パ別8タイトル（首位打者・HR王・打点王・盗塁王・最優秀防御率・最多勝・最多奪三振・最多セーブ）を計算し `standingsSnap.awards.titles` に保存
- **セ/パ別 MVP**: `calcSeasonAwards` を `{ central: ..., pacific: ... }` 形式に変更。RecordsTab の `getMvp()` ヘルパーで旧形式との後方互換を維持
- `standingsSnap` に `awards`（mvp/sawamura/rookie/bestNine/titles）を含めて蓄積

#### U5 選手能力グレード表示

- `PlayerModal.jsx` に `abilityGrade(v)` 関数と `AbilityBar` コンポーネントを追加
- S（90+）/A（80+）/B（65+）/C（50+）/D（35+）/E（<35）の色付きバッジ表示（§15.4 参照）

---

### 2026-03-25 — B9: 起動時の黒画面バグ修正（1394edd）

**仕様本文への影響なし（内部実装バグ修正のみ）**

- `App.jsx` 内で `news` / `mailbox` / `cpuTradeOffers` / `draftPool` / `draftResult` / `playoff` / `draftAllocation` の7つの `useState` がコンポーネント中盤に後置されていた
- `tabBadges` useMemo（旧 line 85–97）の依存配列が `mailbox` を宣言前に参照し、JavaScript TDZ（Temporal Dead Zone）`ReferenceError` が発生
- React レンダリングがクラッシュしてタイトル画面から先が真っ黒になる起動不能バグ
- **修正**: 7つの `useState` 宣言を `schedule` 宣言の直後（line 62 以降）に移動し、全フックをコンポーネント先頭に集約

---

### 2026-03-25 — U2: ダッシュボード画面 / U3: 通知バッジシステム（345c0f3）

**仕様本文への影響あり（§2 ディレクトリ構成、§15.2、§15.3）**

#### U2: ダッシュボード画面（DashboardTab.jsx 新規）

- `src/components/DashboardTab.jsx` を新規作成
- 表示: チーム概況（順位・GB・勝率・得失差・勝敗・予算）/ 次の試合 / 直近5試合バッジ / 要対応アクション
- 要対応アクションのクリックで該当タブに遷移（`onTabSwitch` prop）
- `recentResults` state を App.jsx に追加（`{won,drew,oppName,myScore,oppScore,gameNo}[]`）
- `pushResult` useCallback で handleAutoSimEnd・handleTacticalGameEnd・runBatchGames の3パスから結果を蓄積
- デフォルトタブを `"roster"` → `"dashboard"` に統一変更（useState・handleSelect・handleLoad・リセット処理）
- §2 ディレクトリ構成: `DashboardTab.jsx` を `# 【計画中】` → `✅ 実装済み` に更新

#### U3: 通知バッジシステム

- `tabBadges` useMemo を App.jsx に追加（roster赤・contract黄・trade橙・mailbox橙/黄・fa灰）
- タブバー描画を `tabBadges` に統一 — 旧 mailbox 専用ハードコードバッジを削除
- §15.2 を「計画策定済み」→「実装済み」に更新、§15.3 同様

---

### 2026-03-25 — T2: Error Boundary / F2/F3/F4: 歴史データベース先行実装 / U1: グローバル選手詳細モーダル

**仕様本文への影響あり（§2 ディレクトリ構成、§3 画面フロー、§13.5、§15.1）**

#### T2: React Error Boundary 追加（fb47d0f）

- `src/components/ErrorBoundary.jsx` を新規作成し、App.jsx の各主要レンダリング箇所をラップ
- シミュ中エラー（null 参照・不正 state 等）で画面が白くなる現象を防止
- エラー発生時: 「リセット」ボタン付きのリカバリー画面を表示し、ハブ画面に戻れる
- §14 T2 → ✅ 完了

#### F2: standingsHistory 蓄積（8056f2c）

- `seasonHistory.standingsHistory: Array<{year, standings: [{id, name, emoji, wins, losses, draws, rf, ra}[セ], [...パ]}>`
- シーズン終了時の `onNext` コールバックでスナップショット蓄積（セ/パ独立配列）
- RecordsTab に「年度別最終順位」セクション追加（新→旧順）
- 古いセーブデータとの互換は `|| []` でフォールバック

#### F3: 年度アーカイブ UI（c6a19f7）

- RecordsTab「年度別最終順位」を `<details>/<summary>` で折りたたみ可能に（最新年のみデフォルト展開）
- 「歴代シーズン表彰」を「歴代 MVP」から「歴代シーズン表彰」に拡張
  - MVP（金）・沢村賞（青）・新人王（緑）を全年度分カラーバッジで表示

#### F4: 記録更新ニュース通知（f0594b0）

- `updateRecords(players, records)` 戻り値を `records` 単体 → `{ records, broken }` に変更
- `broken`: 更新された記録エントリ配列（`{key, name, value, playerName}`）
- ニュース通知対象: シーズン本塁打・打率・奪三振の記録更新（初年度・通算記録は対象外）
- 変更ファイル: `src/engine/awards.js`、`src/App.jsx`（呼び出し箇所で broken を消費）

#### U1: グローバル選手詳細モーダル（d7885d0）

- `src/components/PlayerModal.jsx` を新規作成（§13.5 仕様通り実装）
- `App.jsx` に `selectedPlayerId` state と `handlePlayerClick(id)` / `handleCloseModal()` を追加
- モーダル内タブ: 基本情報 / 能力値 / 今季成績 / 契約情報
- 開き方: `onPlayerClick` props を各 Tab コンポーネントに配布
- 閉じ方: ESC キー / 背景クリック / × ボタン
- PlayerLink コンポーネントは作成せず、`onPlayerClick` コールバックを直接 props で渡す方式を採用
- §15.1 → ✅ 実装済み

---

### 2026-03-24 — E1: スタミナ連動疲弊度計算 / E2: 継投パターン設定画面

**仕様本文への影響あり（§4.4 疲労補正、§7 定数表、§5.1 チームデータモデル）**

#### E1: スタミナ・コンディション連動疲弊度計算（`calcEffectiveFatigue`）

- **旧**: 疲労判定を投球数の固定閾値（`PITCH_WARNING=100` / `PITCH_LIMIT=120`）で行っていた。スタミナ差が交代判断に反映されなかった。
- **新**: `calcEffectiveFatigue(pitchCount, pitcher)` を導入。`effectiveStamina = stamina × (condition / 100)` でコンディションも加味した補正スタミナを算出し、疲弊度パーセントで閾値判定（`FATIGUE_WARNING=83` / `FATIGUE_LIMIT=100`）。スタミナ高の投手は同球数でも疲弊度が低く長く投げられる。
- **定数変更**: `PITCH_WARNING` / `PITCH_LIMIT` を廃止し `PITCH_NORM=120` / `PITCH_HARD_CAP=130` / `FATIGUE_WARNING=83` / `FATIGUE_LIMIT=100` に置換（§7 参照）。
- **影響範囲**: `simulation.js`（`checkStopCondition` / `autoSwapPitcher` / `simAtBat`）、`TacticalGame.jsx`（疲労バー表示・球数カラー）。

#### E2: 継投パターン設定画面（RosterTab「📋 継投」タブ）

- **新機能**: ロスター画面に「📋 継投」サブタブを追加。試合前に抑え・セットアッパー指名と中継ぎ優先順を設定できる。
- **データ**: `team.pitchingPattern = { closerId, setupId, middleOrder[] }` を追加（§5.1 参照）。未設定または指名投手不在の場合は従来のスコアベース自動選択にフォールバック。
- **UI構成**: ①先発ローテーション管理（↑↓並び替え・✕除外・追加ドロップダウン）、②抑え/セットアッパー指名（同一選手の重複指定を禁止）、③中継ぎ優先順（＋追加・↑↓並び替え・✕削除）。
- **エンジン反映**: `pickBullpenArm(bullpen, targetRole, pattern)` に `pattern` 引数を追加。`initGameState` に `myPitchingPattern` / `opPitchingPattern` を追加し `autoSwapPitcher` 経由で `pickBullpenArm` に渡す。CPU側は常に `{}` でスコアベース選択。

---

### 2026-03-18 — バグ修正 B8: 相手チーム投手が絶対に交代しないバグ修正（本当の根本原因）

**仕様本文への影響あり（§4.4）**

#### B8: `initGameState` に `opBullpen` が存在せず `quickSimGame` が相手投手を管理しない（P0）

- **根本原因**: `initGameState()` は `myBullpen`（自チームのブルペン）を生成するが `opBullpen`（相手チームのブルペン）が一切存在しなかった。
  `quickSimGame()` のループは `myPitcher` の疲労のみチェックし `opPitcher/opPitchCount` を管理するコードがゼロだった。
  結果として、全オートシム・バッチシム・CPU vs CPU ゲームで相手先発投手は何球投げても絶対に交代しなかった。
  B7 fix（isTop フラグ修正）は自チーム投手の交代タイミング改善だったが、本問題（相手投手の未管理）は未タッチだった。
- **修正 1**: `initGameState` の return 内に `opBullpen: oppTeam.players.filter(p => p.isPitcher && p.id !== opStarter?.id)` を追加
- **修正 2**: `quickSimGame` のループに相手投手疲労チェックを追加:
  `!gs.isTop && gs.opPitchCount >= PITCH_WARNING && gs.opBullpen?.length > 0` の場合に `opPitcher` を交代
  （`!isTop` = 自チームが打席 = 相手が投球中。自チーム投手チェックの対称的な実装）
- **変更ファイル**: `src/engine/simulation.js`（initGameState line 312、quickSimGame lines 467–470）

---

### 2026-03-18 — バグ修正 B7: バッチシムで中継ぎが起用されず先発が必ず完投するバグ修正

**仕様本文への影響あり（§4.4）**

#### B7: `checkStopCondition` の `isTop` フラグ反転により投手交代条件が発火しない（P1）

- **根本原因**: `checkStopCondition()` のピッチカウント閾値条件（PITCH_WARNING/PITCH_LIMIT）が `!gs.isTop`（自チームが打席の回）を条件としていた。
  `isTop=true` が「相手チームが打席 = 自チームが投球中」を意味するため、自チーム投手の投球数が閾値を超えても交代条件がトリガーされなかった。
  結果として `quickSimGame`（バッチシム）で投手交代が一切行われず、先発が常に完投していた。
- **修正**: `simulation.js` の `checkStopCondition` 内 2 箇所を `!gs.isTop` → `gs.isTop` に変更
- **変更ファイル**: `src/engine/simulation.js`（lines 436, 438）
- **補足**: 同関数内の `scoring_position_crisis`（line 440）・`closer_time`（line 450）は元々 `gs.isTop` を正しく使っていた

---

### 2026-03-18 — バグ修正 B6: エントリーポイント誤設定による日程タブ完全未表示バグ修正

**仕様本文への影響なし（ビルド設定バグ修正のみ）**

#### B6: src/main.jsx が combined-artifact.jsx を参照しており src/App.jsx が使われていなかった（P0）

- **根本原因**: `src/main.jsx` の import が `'../combined-artifact'` を指していた。
  `combined-artifact.jsx` はモジュール分割前の古い全結合ファイルであり、日程タブを持たない。
  そのため B4/B5 を含む `src/App.jsx` への修正が一切アプリに反映されていなかった。
- **修正**: `src/main.jsx` の import を `'./App'` に変更（1行修正）
- **変更ファイル**: `src/main.jsx`（line 3）
- **補足**: `src/App.jsx` は `combined-artifact.jsx` の上位互換（13タブ vs 10タブ）であり、
  B4/B5 修正・日程タブ・歴代タブ・記録タブなど全追加機能が含まれている。

---

### 2026-03-18 — バグ修正 B5: handleNextYear 翌年開幕時の日程タブ旧スケジュール表示バグ修正

**仕様本文への影響なし（内部バグ修正のみ）**

#### B5: handleNextYear でスケジュールが翌年分に更新されない（P1）

- **根本原因**: `handleNextYear` は `setYear(y=>y+1)` + `setScreen("hub")` を発火させるが、`setSchedule` を明示呼び出ししていなかった。React 18 の passive effects（`useEffect`）は render 後に非同期スケジュールされるため、ハブ画面の初期レンダリング時点では `schedule` が前年分のまま残る。翌年開幕直後に日程タブを開くと旧年の日付が表示され、状況によっては「読み込み中…」固定になる
- **修正**: `handleNextYear` に `setSchedule(generateSeasonSchedule(year+1, teams))` を追加。B4 修正（handleLoad / handleSelect）と同じパターンで全 hub 遷移パスで schedule を明示確定
- **変更ファイル**: `src/App.jsx`（`handleNextYear` 行 590）

---

### 2026-03-18 — バグ修正 B4: 日程タブ「読み込み中」固定バグ修正

**仕様本文への影響なし（内部バグ修正のみ）**

#### B4: handleLoad/handleSelect でスケジュールが再生成されない（P1）

- **根本原因**: `schedule` state は `useEffect([year, teams.length])` でのみ生成。同年セーブをロードする際は `year` も `teams.length`（常に12）も変化しないため useEffect が再実行されず、`schedule` が `null` のまま ScheduleTab に渡され「読み込み中…」が永久表示されていた。新規チーム選択（`handleSelect`）も同様のタイミングリスクを持っていた
- **修正**: `handleLoad` および `handleSelect` に `setSchedule(generateSeasonSchedule(...))` を明示追加。useEffect への依存を排除し、ハブ画面遷移時には常にスケジュールが確定する
- **変更ファイル**: `src/App.jsx`（`handleLoad` 行 109・`handleSelect` 行 135）

---

### 2026-03-18 — バグ修正 B1/B2/B3 + NPBリアル日程システム実装

**仕様本文への影響あり（§2 / §4.1）**

#### B1: CPU選手個人成績未更新（P0）

- **旧**: CPU vs CPU 試合では勝敗・得失点のみ更新。`applyGameStatsFromLog` / `applyPostGameCondition` / `tickInjuries` / `checkForInjuries` が未呼び出し → MVP・沢村賞・個人タイトル・記録が破綻
- **新**: `runBatchGames` の CPU vs CPU ループ、および `handleAutoSimEnd` / `handleTacticalGameEnd` の CPU 試合処理で両チームの全選手に対して個人成績更新を適用

#### B2: handleStartGame 二重カウント（P1）

- **旧**: `handleStartGame` がモード選択画面への遷移前に CPU 試合をシム・状態を commit → ハブに戻って再び試合ボタンを押すと二重集計
- **新**: CPU 試合のシムをモード確定後（`handleAutoSimEnd` / `handleTacticalGameEnd`）に移動。`handleStartGame` は対戦相手決定と画面遷移のみ実行

#### B3: CS Final シード誤り（P2）

- **旧**: `PlayoffScreen.simAllRemaining()` で `cs1_se.teams[0]`（CS 1st ステージの2位チーム）を CS Final の1位側に使用 → アドバンテージが逆転
- **新**: `state.se1` / `state.pa1`（リーグ1位・アドバンテージあり）を正しく参照するよう修正

#### NPBリアル日程システム（§4.1 大幅改定）

- **§2 ディレクトリ構成**: `engine/scheduleGen.js`・`data/scheduleParams.js` を新規追加
- **§4.1 シーズン構成**: 「毎試合ランダム対戦相手」→「143日分事前生成スケジュール参照」に変更
  - `ScheduleDay = { gameNo, date, isInterleague, matchups[] }` を新設
  - `Matchup = { homeId, awayId, isInterleague, venueNote }` を新設
  - Berger 方式ラウンドロビン（6チーム5ラウンド）× 25回 = 125日リーグ内日程
  - offset-based rotation で交流戦全18日程（各チームが全6相手と3試合ずつ）
  - 甲子園ブラックアウト制約: 阪神ホームに `venueNote:"kyocera"`、オリックスはブラックアウト期間をアウェイ優先配置（ホーム試合数57→69に改善）
  - `gameDayToDate(gameDay, schedule)`: schedule 参照対応（後方互換あり）
  - `getMyMatchup(schedule, gameDay, myId)` / `getCpuMatchups(schedule, gameDay, myId, oppId)` を App.jsx から呼び出し
- **§4.1 交流戦**: gameDay 60〜94 の固定判定 → `schedule[d].isInterleague` 参照に変更

---

### 2026-03-18 — Tier 5 ⑭⑮⑯ カウンター交渉・球場投資・ドラフト予算配分

**仕様本文への影響あり（§4.6 / §4.7 / §4.8 / §5）**

#### ⑭ トレード交渉 UI 深化（§4.6）

- **カウンター交渉のラウンド制**を追加（最大3ラウンド）
  - Round 1: `fair` 時に 55% で承認、それ以外はカウンター
  - Round 2: 承認率 30% に低下、追加要求現金を 1.5 倍に増加
  - Round 3: 最終判定（50% or favorable で承認、否で拒否）
- **CPU 交渉理由の表示** — `evalTradeForCpu` の戻り値に `reasons` 配列を追加
  - 「対価が不足（差: N点）」「投手/打線強化を優先したい」「若手選手が欲しい」等
  - カウンターカード内に「CPU の本音」として最大2件表示
- **「✏️ 修正して再提案」ボタン** — カウンター受領後にラウンドを維持したまま条件変更可能

#### ⑮ 球団財政・球場投資（§4.8 / §5）

- **球場レベル制（Lv 0〜3）** を Team オブジェクトに `stadiumLevel` フィールドとして追加
  - 旧: チケット = `budget * 0.3 * ... * 1000`
  - 新: チケット = `budget * 0.3 * ... * 1000 * STADIUM_MULT[lvl]`
  - STADIUM_MULT = [1.0, 1.25, 1.6, 2.0]
  - 投資コスト: Lv0→1: 500万 / Lv1→2: 1000万 / Lv2→3: 2000万（即時予算減算）
- **シーズン累積収益追跡** — Team に `revenueThisSeason` フィールドを追加
  - 3 ハンドラ（handleAutoSimEnd / handleTacticalGameEnd / runBatchGames 内ループ）で毎試合累積
  - 年度切り替え（handleNextYear）でリセット、stadiumLevel はシーズン間で保持
- **FinanceTab 更新** — 「🏟️ 球場投資」カード + 「📈 シーズン収益サマリー」カードを追加
  - シーズン累計 / 球場レベル（倍率） / シーズン収入予測（進捗ベース）を表示

#### ⑯ ドラフト戦略深化（§4.7）

- **スカウト予算配分スライダー** — DraftPreviewScreen に「⚙️ 予算配分」タブを追加
  - 投手/野手スカウトへの予算比率（10〜90%）をスライダーで設定
  - 精度（±ノイズ幅）と自動開示人数のプレビュー表示
  - 配分設定は `draftAllocation` として App.jsx で管理し DraftScreen へ受け渡し
- **自動事前開示** — DraftScreen 開始時に配分に応じた選手を自動スカウト済みに
  - 自動開示数 = `round(share × 8)` 名（高ポテンシャル優先）
- **ノイズ付き能力値表示** — スカウト済み選手の statView / ovView を `scoutedValue` 経由に変更
  - `budgetFactor = 1.0 - share × 0.5`（高配分ほど精度UP）
  - `fromScout` 選手（事前スカウト済み）は常に真の値を表示

---

### 2026-03-18 — Tier 4 ⑪⑫⑬ 試合内戦術・コーチ効果・フランチャイズ記録

**仕様本文への影響あり（§4.4 / §4.12 / §4.13 / §8）**

#### ⑪ 試合内戦術詳細化

- **エンドラン（hitrun）実装** — `simulation.js` `processAtBat()`
  - 一塁走者ありの場合に hitrun 後処理を適用
  - 単打: 1塁走者が3塁へ進塁（通常は2塁）
  - 2塁打: 1塁走者が生還（通常は3塁）
  - 三振: 50% で CS（走者アウト、outs+1）
  - アウト（ゴロ/フライ判定 50/50）: ゴロ→走者2塁へ / フライ→70% CS
- **投球方針セレクタ** — `constants.js` `PITCHING_POLICY_OPTS` / `TacticalGame.jsx`
  - 4択: 通常 / 速球主体 / 変化球主体 / コントロール重視
  - `applyPitchingPolicy(probs, policy)` で確率補正（normalizeあり）
  - TacticalGame.jsx の投手情報カードに方針ボタン追加
  - `gs.pitchingPolicy` → situation 経由で simulation に渡す

#### ⑫ コーチングスタッフ シーズン中効果

- **走塁コーチ → 盗塁成功率 UP** — `processAtBat` steal 分岐
  - `runningBonus * 0.025` を successRate に加算（gs.coachBonuses.running）
- **投手コーチ → 疲労耐性 UP** — `applyFatigue(pit, fatigue, pitchingBonus)`
  - 疲労ペナルティ開始閾値: `30 → 30 + pitchingBonus * 3`（grade4=5→閾値45）
- **守備コーチ → 怪我回復速度 UP** — `App.jsx` tickInjuries 直後
  - `applyDefenseCoachRecovery()` で確率的追加回復（defBonus * 10% / 試合）
- **メンタルコーチ → 年度末モラル回復ボーナス** — App.jsx シーズン末モラル処理
  - `mentalBonus = coaches.mental.reduce(bonus/2)` を delta に加算
- 全コーチボーナスは `initGameState` で `myTeam.coaches` から自動計算して `gs.coachBonuses` に格納

#### ⑬ 長期フランチャイズ記録・球団史

- **`seasonHistory.championships`** 配列追加
  - 日本シリーズ勝者確定時（PlayoffScreen onFinish コールバック）に追記
  - 構造: `{ year, championId, championName, opponent, seriesResult }`
  - 自チームが優勝時にメールボックスへ通知
- **RecordsTab — 優勝履歴セクション** (`Tabs.jsx`)
  - 年降順で優勝旗バッジ付きカード表示
- **RecordsTab — 球団殿堂 HOF カード強化** (`Tabs.jsx`)
  - 旧: 名前リスト → 新: グリッドカード（通算HR/勝利/打席付き）
- **殿堂入り通知メール** (`App.jsx`)
  - 新規殿堂入り選手発生時にメールボックスへ自動追加（type: "hof"）
- **`checkHallOfFame` 返り値拡張** (`awards.js`)
  - `{ playerId, playerName, inductYear, careerHR, careerW, careerPA }` に変更

---

### 2026-03-17 — Tier2 ⑥ 選手個人成績グラフ（Tabs.jsx）

**仕様本文への影響あり（§5 / CareerTable）**

- `CareerTable` コンポーネントに年度別キャリア推移グラフを追加
  - Recharts `LineChart` を使用（既存 RadarChart に加えて新規インポート）
  - データソース: `player.careerLog`（シーズン単位）
  - 表示指標（打者）: 本塁打 / 打点 / 打率 / OPS / wOBA / WAR
  - 表示指標（投手）: 防御率 / 勝利 / WHIP / 奪三振 / FIP / WAR
  - 指標セレクター（ピルボタン）でリアルタイム切替可能
  - `saberBatter()` / `saberPitcher()` で sabermetrics 指標を計算（既存関数を再利用）
  - careerLog が1件以下（新人）はグラフ非表示
  - 既存のレギュラー/ポストシーズン切替（`mode` ステート）と連動

---

### 2026-03-17 — Tier2 ⑤ 球種・コース表示（ui.jsx / TacticalGame.jsx）

**仕様本文への影響あり（§4.4）**

- **§4.4 試合シミュレーション — 球種・コース表示（演出レイヤー）**
  - `ui.jsx` に `PitchBadge` コンポーネントを追加
    - 球種（直球/スライダー/カーブ/フォーク/チェンジアップ）を色付きバッジで表示
    - コース（内角/真中/外角/内低/低め/外低）をラベルで表示
  - TacticalGame.jsx のイベントログ各行に `<PitchBadge>` を追加
  - 意図四球（pitchType: null）・盗塁イベントでは非表示（null チェックで制御）
  - 球種カラー: 直球=赤 / スライダー=青 / カーブ=緑 / フォーク=紫 / チェンジアップ=黄

---

### 2026-03-17 — バグ修正（postGame.js / App.jsx）

**仕様本文への影響あり（§4.4）**

- **§4.4 試合シミュレーション — 投手統計**
  - **W（勝利投手）ロジックの修正**
    - 旧: 勝利時は常に先発投手に W を付与
    - 新: 先発が5回以上（outs≥15）投げた場合のみ先発にW。未満の場合は最初の中継ぎ（pitcherOrder[1]）に付与
  - **HLD（ホールド）重複付与バグの修正**
    - 旧: 先発・クローザー以外の中継ぎ全員にHLDを付与（W+HLD二重付与が発生）
    - 新: 勝利投手（winnerId）を除外した中継ぎのみHLDを付与
  - **SV（セーブ）と W の二重付与防止**
    - クローザーが勝利投手になった場合はSVを付与しないよう修正（`p.id !== winnerId` 条件追加）

**仕様本文への影響なし（内部バグ修正）**

- **App.jsx — `pickOpponent()` フォールバック漏れ**
  - 交流戦期間（gameDay 60〜94）などでプールが空になった場合に `undefined` を返しクラッシュする可能性
  - バッチシミュレーション側と同じフォールバック `|| teams.filter(t=>t.id!==myId)[0]` を追加

---

### 2026-03-16 — バグ修正（postGame.js）

**仕様本文への影響あり**

- **§4.4 試合シミュレーション — 投手統計**
  - **L（敗戦）・BS（ブローセーブ）の引き分け除外**
    - 旧: `!won`（L）/ `!won && finalLead <= 0`（BS）で判定し、引き分けも誤ってカウント
    - 新: `!won && finalLead < 0` で判定（引き分け = finalLead === 0 を除外）

---

### 2026-03-18 — バグ修正（contract.js / App.jsx）

**仕様本文への影響なし（実装バグ修正のみ）**

- `processCpuFaBids`: CPU FA獲得時、選手オブジェクトに旧年俸が残っていたバグを修正（`salary: bid.salary` を追加）
- `convertIkusei`: 支配下登録変換時に予算チェックが欠如していたバグを修正
- `evalOffer`: `player.personality` が null の場合のクラッシュを防ぐデフォルト値を追加

---

### 2026-03-18 — NPB最低年俸をNPB協約準拠の金額に変更（constants.js / player.js / App.jsx / contract.js）

**仕様本文への影響あり（§4.5・§7）**

- `MIN_SALARY_SHIHAKA = 4,200,000`（支配下選手最低年俸 420万円）を新設
- `MIN_SALARY_IKUSEI = 2,400,000`（育成選手最低年俸 240万円）を新設
- `player.js` の年俸生成下限を `MIN_SALARY_IKUSEI` に変更
- `convertIkusei`・CPU契約更改・CPU FA獲得の全パスで最低年俸を強制適用

---

### 2026-03-18 — Tier3バグ修正 4件（Tabs.jsx / simulation.js / App.jsx / contract.js）

**仕様本文への影響なし（実装バグ修正のみ）**

- `Tabs.jsx` 二軍テーブル空表示の `colSpan` 7→8 修正（列数不一致）
- `simulation.js` `applyFatigue` の `moraleMod === 0` を `Math.abs(moraleMod) < 0.001` に変更（浮動小数点比較）
- `App.jsx` `retire_phase` のモラル計算から `_retireNow` 選手を除外
- `contract.js` `getFaThreshold` の `entryAge` フォールバックを大卒扱い（7年）に修正

---

### 2026-03-17 — Tier3 実装（⑧⑨⑩）（utils.js / player.js / contract.js / simulation.js / App.jsx / Tabs.jsx / constants.js）

**仕様本文への影響あり（§4.3・§4.4・§4.5・§4.9・§4.13新設・§7）**

- **⑧ スカウティング精度・隠し能力値**（§4.9）
  - `scoutedValue()` を utils.js に追加（ノイズ付き能力値を返す）
  - SCOUT_REGIONS に `regionFactor` を追加（国内 0.8〜0.9、海外 1.1〜1.3）
  - スカウトタブで `?` マーク付き推定値を表示

- **⑨ 選手モラル**（§4.3・§4.4・§4.13）
  - Player に `morale`（0〜100）を追加
  - `applyBatterSituation` / `applyFatigue` で個人モラルを能力に反映
  - シーズン末に出場機会・勝率・年俸・在籍年数でモラル変動
  - `MoralBadge` コンポーネントを Tabs.jsx に追加

- **⑩ NPB固有ルール深化**（§4.3・§4.5）
  - Player に `serviceYears`・`entryAge`・`ikuseiYears` を追加
  - `getFaThreshold()` で高卒/大卒別FA資格年数を計算
  - `cpuRenewContracts` に FA資格チェック・海外FA離脱・育成3年ルールを追加
  - `convertIkusei` ハンドラで育成→支配下登録変換を実装
  - `personality.overseas` 追加（≥70で海外FA優先）

---

### 2026-03-16 — Tier2 実装（⑤⑥）（simulation.js / Tabs.jsx / App.jsx）

**仕様本文への影響あり（§4.4）**

- **⑤ 球種・コース表示**
  - `pickPitchType()` で球種選択、`pickZone()` でコースを決定
  - イベントログに球種バッジ・コースラベルを表示

- **⑥ 選手個人成績グラフ**
  - `CareerTable` コンポーネントを Tabs.jsx に追加
  - キャリア推移 LineChart（Recharts）・指標セレクター付き

---

### 2026-03-16 — Tier1 新機能実装（App.jsx / utils.js / simulation.js / player.js / postGame.js / Tabs.jsx）

**仕様本文への影響あり（§4.1・§4.3・§4.4・§5）**

- **⓪ カレンダーシステム + 在籍年数基盤**（§4.1）
  - `gameDayToDate()` を utils.js に追加（gameDay 1〜143 → 実際の日付へ変換）
  - 開幕日: 3月29日、週6試合（火〜日）、月曜休み、gameDay 72 後にオールスター3日休止
  - ハブ上部に「M月D日 / 第N戦」形式で表示
  - Player に `serviceYears`・`entryAge`・`recentPitchingDays` フィールドを追加

- **① 投手利き腕 × 打者 vsLeft 補正**（§4.4）
  - 打席処理（`processAtBat`）に `pitcherHand` を渡すよう変更
  - 左投手対戦時に `(vsLeft - 50) / 300` を contact・power に加算

- **② 投手統計拡充（SV / HLD / QS / BS）**（§4.4・§5）
  - `emptyStats()` に HLD・QS・BS を追加
  - `applyGameStatsFromLog` で投手順を追跡し各統計を付与
  - Tabs.jsx の投手成績表に「S / H / QS」列を追加

- **③ 中継ぎ連投疲労**（§4.4）
  - `applyPostGameCondition` に `gameDay` パラメータを追加
  - `recentPitchingDays` で直近7試合の登板 gameDay を管理
  - 2試合連続登板: コンディション -5、3試合以上: -15

- **④ 交流戦（gameDay 60〜94）**（§4.1）
  - `pickOpponent()` ヘルパーを追加し、60〜94 試合目は相手リーグから対戦相手を選出
  - ハブ画面に「🔄交流戦」バッジを表示（`handleStartGame` / `runBatchGames` 両対応）

---

### 2026-03-16 — バグ修正（simulation.js / App.jsx / ui.jsx）

**仕様本文への影響あり**

- **§4.4 試合シミュレーション — 打席結果と走者進塁**
  - **BB/HBP（満塁時）**
    - 旧: r3 のみ生還。r2・r1 は進塁せず、打者が r1 の位置を上書きしていた
    - 新: r3 生還・r2→3塁・r1→2塁・打者→1塁 に正しく更新
  - **BB/HBP（一・二塁時）**
    - 旧: r2→3塁は行われていたが、r1 が 2塁に進まず打者に上書きされていた
    - 新: r2→3塁・r1→2塁・打者→1塁 に修正
  - **2塁打（一塁走者が得点しなかった場合）**
    - 旧: 2塁打後の newBases が常に [null, 打者, null] で r1 が消えていた
    - 新: r1 が得点しない場合は 3塁（newBases[2]）に正しく配置

- **§4.10 怪我システム — 戦術モードの怪我処理**
  - 旧: `handleTacticalGameEnd` に `tickInjuries`・`checkForInjuries` が存在せず、戦術モードでは怪我が発生・回復しなかった
  - 新: オートシムと同等の怪我処理（tickInjuries → checkForInjuries → 選手状態更新）を追加

- **§5 データモデル — Player.injury の型**
  - 旧: `CondBadge` が `p.injury.name` を参照（`p.injury` は文字列なので `.name` は undefined）
  - 新: `p.injury` を直接参照（例: `"軽微"`、`"骨折"` などの文字列ラベル）

---

### 2026-03-24 — Tier 7〜12 / 保守性 / UI改善 計画追記

- §1 プロジェクト概要: 長期目標・IndexedDB移行計画・useReducer移行計画・JSDoc/TypeScript計画を追記
- §2 ディレクトリ構成: PlayerModal.jsx（計画中）追加。App.jsx / Tabs.jsx 分割計画をコメントで明示
- §13（新設）計画中システム: Tier 7〜12 全機能の概要を記載
- §14（新設）保守性・技術的負債: IndexedDB移行・Error Boundary・ファイル分割・テスト計画
- §15（新設）UI改善計画: グローバル選手モーダル（最優先）・ダッシュボード・通知バッジ・グレード表示等

---

### 2026-03-16 — 初版作成

- SPEC.md を新規作成
- 全ソースファイルを解析し、以下を網羅:
  プロジェクト概要・ディレクトリ構成・画面フロー・ゲームシステム12節
  （シーズン・試合モード・選手・シミュレーション・契約・トレード・ドラフト・財務・スカウト・怪我・引退・育成）
  データモデル（Player / Team / GameState / News）・セーブロード・定数・計算式・賞記録・球場・チーム一覧

---

## 2026-11-29 PR #567 予算審査レビュー
- CPU補強計画の15%予備費を共通見積の前後差へ限定し、変化しない対象外年度の赤字による見送りを修正。個別/計画の条件生成・正式quote・単年fallbackを共用し、先行補強後も実際に通過した期間を計画へ格納する。read-only/schema1/DB5/公開OFFを維持。
