# Phase 1-F — 年間プレイ統合・安定化（ブラウザ受入成立）

基準main `4e08d9688ccf262e010f792dafac3ac9d8a73632`（PR #581マージ）。ブランチ `feat/phase1f-annual-stability`。AGENTS/ROADMAP/ARCHITECTURE/SPEC/CHANGELOG、TEST_STRATEGY冒頭、1-E/1-D-3と追加受入、旧GM-01 A1 Task 8/10/11/12を照合。旧Node143日程/PS/136CASの証拠は1-E記録を参照し、今回のブラウザ完走と数えない。schemaVersion1/DB5、legacy、公開OFF、全必須CIを維持。正本・主要境界の変更はなくARCHITECTUREは変更しない。

## 保存互換と修正

mainのinspectAnnualStaffは現行coachTerms/pnameを使って過去契約を再生成し、球場inspectorも現在価格を参照していた。現在の定義をmock変更する固定#581保存の回帰が修正前に失敗。コーチpolicy v1へ給与・職種metadata・grade能力・名前語彙/順序/抽選を固定し、球場のclub/legacy価格bookもv1へ固定した。新規証跡にpolicyVersion=1を記録し、旧未記録版は書換えずv1と解釈、null/未知版は拒否する。将来は旧版を編集せず新版を発行する。

固定 `src/engine/__tests__/fixtures/phase1eManagement.json.gz` は基準mainで生成した合成2球団の合法保存（全4grade＋legacy-price球場購入）。SHA256 `63a5341a2f38fdaa83f1b9534e8238885f974e95889fbbfac3e3cec0eb2e040a`。名簿/期首承認は試験用で、実ゲーム年度受入とは区別する。現在職種/能力定義、一般名前生成、球場価格のmock変更後もvalidate→saveGame→loadGame→正式解任→再保存/冷読込で旧条件を保持。給与/能力の両側改変、証跡/支出の同時改変、未知版を拒否。pre-#581未確認スタッフ保全/変更保留は既存回帰で維持。未記録契約や給与を補わない。

統合レビューで、球場の未記録versionが発行最新版を既定値に使う漏れも再現した。Viteのin-memory変換で発行v2/新価格を追加すると、#581の未記録版だけが拒否された。inspectorのundefinedだけを固定1へ解決し、null/未知版の拒否と新規購入の現行発行版選択を維持する。旧版未記録/明示v1のvalidate→保存/coldと、新規v2購入→再保存/cold、確定費用/支出の同時改変拒否を追加回帰で確認した。

## 初年度開幕の接続漏れ

正式constructorはpreseason/new-season/空lifecycle/plan=nullを生成するが、開始reducerとcold inspectorは翌春receiptを必須にしており、初年度を開始できなかった。従来Node検証initialWorldは初期時計をseasonへ置いていた。

nativeのepoch/migrationId/fromSaveId/observedSeason/earliestOffseason/faExerciseBirth年度が一致し、初期day1・未消化・結果/PSなし・空lifecycle・plan=nullのときだけ既存開始receipt/CASを利用する。採用後のrevision増加を許し、後年・別migration・結果あり等は拒否。cold履歴は出生年度と最初のreceiptで判定し、翌春の条件を緩めない。新規fixture画面の球団選択→既存factory/明示forecast/正式constructor/初期career保存→Hook hydrationを用い、Hubから既存開幕確認画面へ進める。公開Appには接続しない。

RED→GREENの新規回帰と実名簿HookのCAS失敗→元root/世界保持→再試行→cold→古い要求replayを確認。既存の翌春開始回帰も維持。

## インタビュー・月次会見の接続漏れ

実ブラウザの初戦後、未回答インタビューが次のまとめ進行を止めた。回答UIはlegacy同期更新を呼び、annualの旧更新guardが拒否していた。提示された選択肢の照合と既存効果を共通engineへ寄せ、annualは保存/epoch/revision/質問に束縛したreceiptを既存共通CASで確定する。NewsTabは保存成功を待ち、失敗時に同じ回答を再試行する。legacyの計算・更新経路は維持する。

月次会見も旧更新による回答/最終会見日の消去が拒否され、CAS採用中の表示effectは保存完了後に再評価されなかった。既存質問/効果を使うannual reducerで回答効果・会見消去・最終日・receiptを同じ候補へ置き、保存成功後に採用する。採用確認失敗時はモーダル内から既存復旧へ進める。さらに、回答前の900ms待機中にautosaveが始まる競合をHookで再現したため、annualだけクリック時に共通commitを開始し、他の保存中は回答を待つ。legacyの900msは維持し、共通保存guardは緩和しない。

Chromiumの実セーブ2026年94日目/revision22でprimary書込だけをQuotaExceededErrorにし、失敗表示・再試行可能・元rootと13状態hash不変を確認。通常書込へ戻した再試行後は119日目・143試合終了まで継続できた。360/390/1440pxの異常画面を目視確認し、横溢れなし。Hook/engine/UIの保存失敗、採用確認失敗からの復旧、cold読込、同じreceipt再適用、旧session、重複クリックは関連回帰で確認する。

## 人の契約満了の接続漏れ

通常annual契約画面は更改提示/取消のみで、非更改・最終辞退後の所属を外す操作がなかった。CPU整理は自球団を除外し、春は来季未契約の現所属を拒否するため進行停止する。旧Node通年runnerは既存enter-market/expiryを直接発行しており、画面接続の証拠にはならなかった。

既存renewal request・セッション付きHook・共通CASに明示expireを接続し、既存enter-market/expiryへ委譲する。新規はオフ/成長済/自球団実所有/元契約ID/当年満了/翌春雇用なし/該当回答待ちなしを再審査し、既存receiptは共通署名照合でreplayする。decisionsへ新状態を足さず、所属/市場/履歴/費用は既存処理を正本とする。未保存の既読更新も保持できるよう、新操作だけ既存base flushを利用する。

実ブラウザで未提示の二軍外野手・知念大成を明示非更改とし、通常確認欄から満了。primary書込のquota失敗では主/予備2世代と13状態hashを保持。再試行時の採用前readback失敗を注入し、確認欄の既存復旧から主root再書換えなしでrevision92→93を一度だけ採用。完全process再起動後も市場1名/現所属0名を保持した。これは検証GM一任の範囲で選んだ実取引で、人数・資金・能力の補填や工程の省略ではない。確認欄はinline regionであり、モーダルではない。

新操作の拒否/署名replay/第37ターン辞退後の満了、既読後のbase保存失敗→再試行/cold/古いcallback・session拒否、採用確認失敗→復旧を回帰化。policy3・更改engine31・実Hook14・契約UI18の計66件が成功。360×800/390×844/1440×900の同じセーブ/選手で変更前後と失敗状態を保存した。

## 性能

既存resolveRenewalReplies→applyAnnualTransaction、台帳rowsFor/viewsFor、annualSpendingの正本/immutable snapshotとeconomyPersistence/saveloadの検証を追跡。最初は1-EのCPU profileで観測された日付再計算を対象とした。後半は実ブラウザで確認した同じ台帳投影の反復に絞って改善した。revisionだけのcacheは追加しない。cache対象は有効なGregorian日付文字列から導出する純粋値のみ、最大512件、返却値は独立copy。不正日付は都度拒否し、呼出側変異・evictionを回帰化。world/revision/再開/Workerの状態に依存しないため輸送後も同じ値となる。

`NODE_ENV=production node scripts/benchmark-phase1f.mjs /workspace/baseball-main /workspace/phase1f/comparison-counts.json --counts`。Node v24.22.3/Vite SSR、同一実名簿seed20261129、交互順、1warmup＋5sample、両版の全返却値一致。期首1059契約とその条件を7年離して複製した2118契約（合成14年相当、14年実プレイではない）を利用。保存検証は同一10,745,823byte worldのclone＋validateで、実IDB書込とは別。

- 非計装は上記commandの`--counts`を省略して再現する。[performance.json](./performance.json): 台帳中央値16.04→13.69ms、保存候補195.72→191.15ms。両SSR context累積maxRSS727660KiB、最終heap400433768byte。
- 呼出計装 [performance-counts.json](./performance-counts.json): 台帳37.49→13.01ms、保存225.85→211.15ms。6実行の台帳viewsFor6/rowsFor12708/parse52368回は両版一致。warm状態の日付再計算52368→0回。保存候補viewsFor48/rowsFor12708/parse109632回は一致、日付再計算109632→5853回。両context累積maxRSS915036KiB、heap639055872byte。
- 計装有無・GC・少数sampleの揺らぎを分離し、大幅な保存/更改/年間速度改善とは断定しない。台帳構築・支出審査・structuredClone/CAS/readbackの反復は残る。Nodeの値をブラウザ/実iPhone/純粋IDB値としない。保存形式/容量の削減は行っていない。

実ブラウザで95件の人の更改提示を正式保存したrevision142から、CPU整理1回だけを抽出してprofileした。20.5秒の標本15055sample中、`viewsFor`のselfは4222sample（28%）、`applyAnnualTransactionAsync`配下は12823sample。純粋日付cache後も、留保確定時に同じ旧台帳のID/雇用区間を繰り返し検査していた。

既存の非公開immutable snapshotに対するsign追加だけ、検証済み旧viewを再利用する。新recordの型・ID重複/型衝突・雇用区間重複を従来の優先順で検査し、clone/freezeして追加する。新しいworld cache/indexや保存正本は作らない。変更/終了/移管、raw入力、cold読込とWorker cloneは従来の完全検査を通る。旧snapshot不変、半開区間/保証、閉年度replay、branch、旧signedSeason未記録の維持、改変clone拒否を回帰化した（台帳既存38＋追加5、支出関連66件成功）。

[performance-real-cpu.json](./performance-real-cpu.json)は同一の獲得済み実セーブを用いるNode/ViteのCPU整理1回ずつの比較で、年度再実行・保存発行ではない。92a6feff→78f6438eで247630→134725ms（この標本で45.6%減）、928行を含む出力44,818,627byteのSHA256は両方 `7f33cca1a34fc5b8c0ddaefeb1ae736729f7f5f6b8ca8b99b5e881c98691e1ca`。maxRSSは822224→944420KiBと増加し、メモリ改善は示せない。GC/JIT差を分離した多標本測定や実iPhone値ではなく、速度目標も設定しない。実ブラウザでのCPU整理は144328msで正式保存済み。旧observerの120秒終了時は処理中であり、アプリの保存失敗とは判定しない。

再現は `node scripts/benchmark-phase1f.mjs CHECKOUT OUT.json --cpu-world /workspace/phase1f/real-cpu-source-world.json`。同一入力を保持し、baselineは92a6feff、比較は78f6438eを使う。新しい手動observerのみ測定に合わせCPU整理を最大600秒観測し、明示失敗なら即終了する。既存CI/testの期限・retry・assertは変更しない。

多数回答では、実ブラウザの第3ターン85件が新しい手動observerのclick600秒を超え、cold読込後も主世代revision145/第2ターン・直前13hashを保持した。ここで既存`validateEconomySave`と同じ、単一操作内の隔離台帳snapshotを`advanceOffseasonTurn`へ適用した。全市場/更改/取得/暦のvalidatorは残し、失敗時は隔離前のoriginal worldを返す。raw入力、同じrevisionの別入力、structuredClone後の改変、隔離後の最終ターン拒否を追加し、関連5file49件（実12球団Hook/CAS含む）が成功した。

[performance-real-turn.json](./performance-real-turn.json)は同一revision145の実セーブからのNode単一ターン比較。変更前は単独23分9秒時点で未完了のためSIGSTOPで状態を保持し、変更後を単独計測した。変更後は453299ms、85受諾・追加85取引/85契約、結果45,002,261byteをvalidateできた。変更前を最後まで再開し、変更後と全worldの45,002,261byte/SHA256 `b8744a967ec0300d9b736d737b894b43a9ddad88c9cd472eabbf2a102f986aa9`が完全一致した。変更前の単独未完了prefixとの保守的比較でも67.4%以上短縮した。正式UIも445394msでrevision146へ保存し、Node候補と13状態hashが一致した。変更前の停止/以後の並行区間を含むwallを速度比較のpoint estimateに使わない。停止baselineの常駐メモリはafter測定中も残る単一ペアであり、after maxRSS1652688KiBからメモリ改善は主張しない。制御/計算rawは`/workspace/phase1f/turn-comparison-control.json`と`real-turn-{before,after}.*`。再現は既存benchmarkの`--offseason-turn-world /workspace/phase1f/turn3-source-world.json`（基準78f6438eと3a5a6aca）。ゲーム保存は発行しない。

CPU rawは `/workspace/phase1f/*.cpuprofile`、全ログ・ブラウザprofile/checkpointは同ディレクトリ配下（当Cloudタスクのディスク存続期間のみ）。大容量rawはGitへ含めない。再生成は上記scriptを使用する。

## ブラウザ年間受入・復元

[年間証拠・source/生記録hash](./browser-annual.json)、[全世代監査](./checkpoint-audit.json)。実名簿seed20261129の新規ゲームから、一般annual公開OFFの内部入口 `/baseball-manager/e2e/fixtures/phase1d/index.html?new` を使用した。新規の球団選択/正式constructor/初期career保存以降は既存画面・Hook・Worker・正式取引・CASを通す。資金/能力/人数の補填、進行位置の直接変更、Node年度実行による代替はしていない。同じセーブを修正と冷起動を挟んで継続し、失敗した試行もrawに保持した。

PR #583後続指示で検証用GM方針・個別判断の一任を承認済み。CLI flag自体は承認の代替ではない。一度のFULL編成プランと現編成まとめ、打撃Lv1/球場Lv1、引退受入、要求額100%単年更改（未提示の二軍1名は明示非更改）、任意FA/海外移籍なし、金銭補償方針、残指名の委任、正式新人条件、翌年の打撃コーチ更新を選んだ。

- 新規選球団→コーチ800万円/球場100000万円→正式開幕→単日/まとめ→AS→全12球団143試合（noContests全0）→PS途中保存/完全終了/再開→日本シリーズ完了。
- 正式オフ→引退/成長/希望確認/人の申請4件拒否→明示満了→人の更改95件全受諾→CPU928行の整理（更改841/継続34/自由契約51/満了1/国内FA宣言1）→第37ターン。CPU市場は6提示/4成立/2敗北、4人は2027-02-01に加入した。成立は全件自由契約選手で、A/B補償案件は発生しなかった。空の補償段階を正式に確認し、非空補償のブラウザ実証とはしない（非空は既存回帰CI）。
- 正式ドラフト開始/残指名委任→自球団新人7人の契約留保/CPU新人処理→春への引渡し→2027年春→打撃Lv1を800万円で明示更新→正式開幕→初戦保存→全ブラウザprocess終了/別profile復元→次試合。最終は2027年3日目/revision196。全12球団の2試合が実試合結果として保存され、未処理pageerrorは0。

`npm run dev -- --host 0.0.0.0 --port 5173`、`node scripts/validate-phase1f-browser.mjs OUT`、承認後の継続は同じOUTに`--resume --gm-policy-approved`。完了は2027年3日目/完了stage/必要な3境界が揃わなければ拒否する。`--inspect-only`はGM操作を行わない分岐である。正式保存前の操作・計算中のobserver終了を完走に数えない。

### 年度境界と全DB/世代

process終了後の全profile checkpointを別ディレクトリへコピーし、hydration前にDB5の全5store（career_logs/save_chunks/batted_ball_batches/batted_ball_aggregates/batted_ball_meta）とlocalStorage全体の件数/hashを比較、正式loader後も13状態hashを照合した。実在DB一覧はbaseball_manager_storageのみ。初年度の空archive復元と、非空の年度末/翌春/翌年度初戦後を区別する。検証用profile輸送であり、ユーザー向けportable完全バックアップではない。

ブラウザが閉じた後に `node scripts/verify-phase1f-checkpoints.mjs OUT`。年度末・春・翌年初戦後・次戦後の4コピーで、主/予備2世代をそれぞれ正式loaderへ渡した。backup試験は同realm内のfresh loaderに対する欠落root注入で、各backupを別ブラウザprocessでcold起動した試験ではない。必要な全DB領域と保存世代を含めて復元し、全12読込が成功した。backupは直近2操作とは限らず、前年度の合法状態も含む。

過去球歴3725件を全件不変で保持し、2026年の693人は年度球歴、退団18人は同年の退団履歴の成績と一致。全世代の球歴key重複を拒否する。PS/日本一/順位、二軍の全teams/players/順位archive、旧日程・試合log・自球団box scoreを照合した。春以降は全1078人の所属/給与が正式台帳と一致。旧打球coverageのlegacy_unverifiedは維持し、未記録の過去を完全扱いにしない。

| 境界 | 年 / gameDay | 主/予備1/予備2 revision | DB論理JSON byte | DB/LS関連file byte |
|---|---|---|---:|---:|
| year-end | 2026 / 144 | 38/37/22 | 66,147,817 | 29,692,981 |
| spring | 2027 / 1 | 192/190/185 | 58,788,390 | 30,637,967 |
| next-year-first-game | 2027 / 2 | 195/194/190 | 61,788,456 | 29,996,043 |
| continued | 2027 / 3 | 196/194/190 | 62,115,481 | 31,200,424 |

全store詳細は監査JSON、file内訳は[storage-files.json](./storage-files.json)。file値は閉じたChromiumのIndexedDB/Local Storage/WebStorageの実ファイルで、journal/未参照領域/LevelDB overheadを含み、HTTP/code cacheを除く。portable出力サイズや実iPhone容量ではない。コピー先のStorage APIは非空DBにもusage=0を返したため実容量値には使わない。career_logsは空だが、通算正本は世代内careerLogs chunkで読み込めている。

春切替のprimary setItemにQuotaExceededErrorを注入し、実発火1回・主/予備2世代/13状態hash/旧年度の保持→同じ確認からの再試行→2027年保存/復元を確認した。採用readback失敗からの既存復旧は明示満了で確認済み。重複・古いsession/Worker・確定済みreceipt再適用・バックアップ/失敗は関連Hook/engineと必須CIを維持し、今回の実ブラウザで未注入の異常系を手動検証済みとしない。

### 判定と残る範囲

Phase 1-FのOFF経路の年間完走・翌年試合・復元受入は成立した。保存互換/既存未接続の補修と単一操作内の性能改善を行い、正本/主要境界/schemaは増やしていない。最終HEADの必須CI全20件・独立レビュー・マージ可否は[PR #583](https://github.com/shotaro-hue/baseball-manager/pull/583)のValidationを正本とする。

Phase 2の段階的な長期検証へ進める根拠は揃ったが、今回は未着手。多数回答が単独Node約453秒、renderer RSSが約2.3GiBに達した観測など、重複審査/clone/保存/read modelの資源リスクは残る。次工程は1→3年に広げる前に時間・メモリ・容量を評価し、10年成功とはみなさない。根拠のない性能目標は置かない。

戦術/継続フル自動編成の明示停止、人向けCPU新規提案、PS12/1上限以降の未決着規則は維持する。今回の1年は通常オート・明示FULLプラン・現編成まとめで完走し、これらは阻害にならなかった。重要な新仕様の無断追加はしない。

通年の実ブラウザ受入はChromium。必須CIの自動WebKitと実iPhone Safariを同一視しない。実iPhone接続端末がなく、実機・全キーボード経路・非空A/B補償のブラウザ実証は未達。実機確認ではOFF検証ビルドをHTTPSで開き、同seedの新規ゲーム→経営→143試合/AS/PS→オフ/新人→春/更新→翌年初戦を通す。保存完了後にSafariを完全終了して再開/次試合、再読込/端末再起動、契約/予算/所属/成績/履歴と容量を確認する。rootだけの退避を完全復元としない。実機・ユーザー向けportable完全バックアップ・一般有効化はPhase 3に残す。

## 検証・レビュー

- policy回帰2件は修正前RED→修正後GREEN。annualStaff/annualClubCostsと計25件成功。
- 初年度開幕のRED（既存9成功＋新1失敗）→GREEN。関連41件成功（実名簿Hook7、春10、staff14、stadium9、calendar1）。policy2は別実行済み。
- 既存Chromium390pxのコーチ採用→冷再開→解任/確定費保持は1件成功（40.5秒）。旧テストのassert/期限/retryは変更していない。
- calendar/ledger/spending/renewal追加回帰181件成功（11ファイル）。6674b7daの出生gate修正を再レビューし、春10件も別コンテキストで成功。後続の会見CAS/満了CAS/台帳追加は各設計・実装の独立レビューを実施し、78f6438eまでの確定P0〜P2残件なし。3a5a6acaの単一turn隔離とdc1c5047の注記も独立レビューし、関連5file49件が成功。最終HEADのレビュー/必須CIはPR #583で確認する。未実施を成功としない。
- 独立設計レビューは可変定義依存と不変v1 policyを確認。初年度接続はcold inspectorも含む出生年度/最初のreceiptの限定を助言し反映した。最終コードレビューとは別。

独立コードレビュー（69deed54）は初年度gateがAS済みと欠損winsを受入れるP2を再現。AS完了/結果・boxscoreを拒否し、全球団の未消化判定に既存regularSeasonProgressのvalid/playedGamesを再利用した。新拒否回帰はRED→GREEN（春10件）。計装OFFの再現flagも追加し、過去raw数値は変更していない。

環境終了後の再開では、2026年オフrevision92/提示46件を主世代からcold読込し、直前の確定記録と13hashが一致した（新環境で通常Vite/Chromeを再起動）。未確定候補を確定扱いにせず、同じworldから続行している。

再開観測の注意: revision143のcold読込中を新しい手動runnerの既定5秒が、同期市場計算中を既定click30秒が打ち切った記録がある。前者は読込完了/明示エラーを、後者は正式ターン結果/明示エラーを観測するよう同runnerだけを調整した。既存test/CIの期限・retry・assertは不変。read-only inspect分岐前に会見/メールを処理しないことと、新audit開始時からcomplete:falseを記録することも独立レビューで補修した。

## UI証拠

[画像一覧・寸法・SHA256](./ui/evidence.json)。契約満了は同じ2026年セーブ/選手の変更前・変更後・失敗を360/390/1440pxで確認。注記はrevision145の同じprofileコピーで3幅の前後を目視し、主/予備2世代の不変も検証した。会見は失敗画面3幅を確認したが、変更前の同状態PNGは未取得。全画面のキーボード操作・実iPhoneは未検証であり、合格として数えない。

| 対象 | 360px | 390px | PC |
|---|---|---|---|
| 満了・前 | [PNG](./ui/expiry-before-360.png) | [PNG](./ui/expiry-before-390.png) | [PNG](./ui/expiry-before-1440.png) |
| 満了・後 | [PNG](./ui/expiry-after-360.png) | [PNG](./ui/expiry-after-390.png) | [PNG](./ui/expiry-after-1440.png) |
| 満了・失敗 | [PNG](./ui/expiry-failed-360.png) | [PNG](./ui/expiry-failed-390.png) | [PNG](./ui/expiry-failed-1440.png) |
| 会見・失敗 | [PNG](./ui/press-failed-360.png) | [PNG](./ui/press-failed-390.png) | [PNG](./ui/press-failed-1440.png) |
| 注記・前 | [PNG](./ui/contract-caption-before-360.png) | [PNG](./ui/contract-caption-before-390.png) | [PNG](./ui/contract-caption-before-1440.png) |
| 注記・後 | [PNG](./ui/contract-caption-after-360.png) | [PNG](./ui/contract-caption-after-390.png) | [PNG](./ui/contract-caption-after-1440.png) |

会見/満了の初期quota実行では例外の発火回数を未計測。元root/状態の保持と再試行・満了時の採用readback例外発火/復旧を観測した。後続の春境界はprimary setItemのthrow回数も必須assertし、書込前の拒否を保存失敗の成功証跡にしない。

環境再起動時の新人境界では、最後の観測logはrevision184だったが、正式cold loaderはprimary revision185（3人目の留保公開済み）を検証した。未留保の4人目からUIで再開し、公開済み条件を再適用していない。ドラフト後の結果画面への直通と新人panelの描画完了もobserverで明示確認する。

年間終端のPC画像: [春の書込失敗](./ui/spring-write-failed.png)、[翌年度初戦の試合結果](./ui/next-year-first-game.png)、[次戦後のホーム](./ui/completed.png)。
