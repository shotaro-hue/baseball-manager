# Phase 1-F — 年間プレイ統合・安定化（進行中）

基準main `4e08d9688ccf262e010f792dafac3ac9d8a73632`（PR #581マージ）。ブランチ `feat/phase1f-annual-stability`。AGENTS/ROADMAP/ARCHITECTURE/SPEC/CHANGELOG、TEST_STRATEGY冒頭、1-E/1-D-3と追加受入、旧GM-01 A1 Task 8/10/11/12を照合。旧Node143日程/PS/136CASの証拠は1-E記録を参照し、今回のブラウザ完走と数えない。schemaVersion1/DB5、legacy、公開OFF、全必須CIを維持。正本・主要境界の変更はなくARCHITECTUREは変更しない。

## 保存互換と修正

mainのinspectAnnualStaffは現行coachTerms/pnameを使って過去契約を再生成し、球場inspectorも現在価格を参照していた。現在の定義をmock変更する固定#581保存の回帰が修正前に失敗。コーチpolicy v1へ給与・職種metadata・grade能力・名前語彙/順序/抽選を固定し、球場のclub/legacy価格bookもv1へ固定した。新規証跡にpolicyVersion=1を記録し、旧未記録版は書換えずv1と解釈、null/未知版は拒否する。将来は旧版を編集せず新版を発行する。

固定 `src/engine/__tests__/fixtures/phase1eManagement.json.gz` は基準mainで生成した合成2球団の合法保存（全4grade＋legacy-price球場購入）。SHA256 `63a5341a2f38fdaa83f1b9534e8238885f974e95889fbbfac3e3cec0eb2e040a`。名簿/期首承認は試験用で、実ゲーム年度受入とは区別する。現在職種/能力定義、一般名前生成、球場価格のmock変更後もvalidate→saveGame→loadGame→正式解任→再保存/冷読込で旧条件を保持。給与/能力の両側改変、証跡/支出の同時改変、未知版を拒否。pre-#581未確認スタッフ保全/変更保留は既存回帰で維持。未記録契約や給与を補わない。

## 初年度開幕の接続漏れ

正式constructorはpreseason/new-season/空lifecycle/plan=nullを生成するが、開始reducerとcold inspectorは翌春receiptを必須にしており、初年度を開始できなかった。従来Node検証initialWorldは初期時計をseasonへ置いていた。

nativeのepoch/migrationId/fromSaveId/observedSeason/earliestOffseason/faExerciseBirth年度が一致し、初期day1・未消化・結果/PSなし・空lifecycle・plan=nullのときだけ既存開始receipt/CASを利用する。採用後のrevision増加を許し、後年・別migration・結果あり等は拒否。cold履歴は出生年度と最初のreceiptで判定し、翌春の条件を緩めない。新規fixture画面の球団選択→既存factory/明示forecast/正式constructor/初期career保存→Hook hydrationを用い、Hubから既存開幕確認画面へ進める。公開Appには接続しない。

RED→GREENの新規回帰と実名簿HookのCAS失敗→元root/世界保持→再試行→cold→古い要求replayを確認。既存の翌春開始回帰も維持。

## 性能

既存resolveRenewalReplies→applyAnnualTransaction、台帳rowsFor/viewsFor、annualSpendingの正本/immutable snapshotとeconomyPersistence/saveloadの検証を追跡。1-EのCPU profileで観測された日付再計算に限定した。revisionだけのcacheは追加しない。cache対象は有効なGregorian日付文字列から導出する純粋値のみ、最大512件、返却値は独立copy。不正日付は都度拒否し、呼出側変異・evictionを回帰化。world/revision/再開/Workerの状態に依存しないため輸送後も同じ値となる。

`NODE_ENV=production node scripts/benchmark-phase1f.mjs /workspace/baseball-main /workspace/phase1f/comparison-counts.json --counts`。Node v24.22.3/Vite SSR、同一実名簿seed20261129、交互順、1warmup＋5sample、両版の全返却値一致。期首1059契約とその条件を7年離して複製した2118契約（合成14年相当、14年実プレイではない）を利用。保存検証は同一10,745,823byte worldのclone＋validateで、実IDB書込とは別。

- 非計装は上記commandの`--counts`を省略して再現する。[performance.json](./performance.json): 台帳中央値16.04→13.69ms、保存候補195.72→191.15ms。両SSR context累積maxRSS727660KiB、最終heap400433768byte。
- 呼出計装 [performance-counts.json](./performance-counts.json): 台帳37.49→13.01ms、保存225.85→211.15ms。6実行の台帳viewsFor6/rowsFor12708/parse52368回は両版一致。warm状態の日付再計算52368→0回。保存候補viewsFor48/rowsFor12708/parse109632回は一致、日付再計算109632→5853回。両context累積maxRSS915036KiB、heap639055872byte。
- 計装有無・GC・少数sampleの揺らぎを分離し、大幅な保存/更改/年間速度改善とは断定しない。台帳構築・支出審査・structuredClone/CAS/readbackの反復は残る。Nodeの値をブラウザ/実iPhone/純粋IDB値としない。保存形式/容量の削減は行っていない。

CPU rawは `/workspace/phase1f/*.cpuprofile`、全ログ・ブラウザprofile/checkpointは同ディレクトリ配下（当Cloudタスクのディスク存続期間のみ）。大容量rawはGitへ含めない。再生成は上記scriptを使用する。

## ブラウザ・復元・未達

`npm run dev -- --host 0.0.0.0 --port 5173` と `node scripts/validate-phase1f-browser.mjs /workspace/phase1f/browser`。Chromium156/Playwright1.64、1440px。内部annual検証入口で実名簿の新規球団選択/正式生成/初期career保存を確認。現在world論理7,487,943byte。画像 `/workspace/phase1f/browser/native-new-game.png` を目視確認。初年度の追加開幕入口は検証harnessのみ。

`--resume` でブラウザprocessを閉じた全profileのcheckpointを別ディレクトリへ復元。DB5の全5store（career_logs/save_chunks/batted_ball_batches/batted_ball_aggregates/batted_ball_meta）とlocalStorage全保存世代の件数/hash一致をhydration前に検証し、正式load/hydrate後も契約/予算/所属/履歴/成績等の7hash一致を確認。この初年度checkpointはsave_chunks6件・他4storeは空である。非空career/archiveを持つ年度末/翌春/翌年試合後の復元成功とはしない。ユーザー向けportable完全バックアップの実装でもない。

年間受入用のGM方針をユーザーへ確認中。未回答の判断を代行しないため、ブラウザ年間通しはGM操作前で停止している。承認後の実行は `--resume --gm-policy-approved`。同flagは検証scriptの明示方針指定であり、ユーザー承認の代替ではない。年間進行scriptの後続操作は受入実行に合わせて補う。

- 未達: コーチ/投資から143試合・AS・PS・引退/成長/更改・FA/補償・ドラフト/新人・翌春/明示更新・翌年試合/冷起動/次試合を連続した正式ブラウザ経路で完走。
- 未達: 代表年度境界の全DB復元と長期ブラウザ応答/容量。旧Worker/stale/重複/保存異常は既存回帰を維持し、今回の年間結果で未検証の箇所を合格にしない。
- 戦術/全委任はannualで明示停止のまま。通常オート/明示FULLまとめで年間検証可能であり、今回のpolicy補修に新たな戦術基盤は追加しない。人向けCPU新規提案、PS12/1上限時の新決着規則は未接続/未確定で、重要な仕様確認が必要。後者が実年度の阻害になれば停止して判断する。
- 実iPhone Safari未検証。開発者の検証用端末で同じOFF経路と正式セーブを用意し、コーチ/投資→初年度開幕→単日/まとめ→AS/最終戦/PS→引退/成長/更改/FA補償/新人→翌春更新→翌年1試合→保存→Safari終了→cold再開→次試合を確認する。rootだけの外部移送を完全復元としない。自動WebKitと実機は区別する。

Phase 2の正式な開始判定は保留。ブラウザ年間完走と年度境界復元が具体的な未達であり、旧Node成功や今回の初年度復元で代替しない。

## 検証・レビュー

- policy回帰2件は修正前RED→修正後GREEN。annualStaff/annualClubCostsと計25件成功。
- 初年度開幕のRED（既存9成功＋新1失敗）→GREEN。関連41件成功（実名簿Hook7、春10、staff14、stadium9、calendar1）。policy2は別実行済み。
- 既存Chromium390pxのコーチ採用→冷再開→解任/確定費保持は1件成功（40.5秒）。旧テストのassert/期限/retryは変更していない。
- calendar/ledger/spending/renewal追加回帰181件成功（11ファイル）。必須CIと最終SHA独立レビュー: 6674b7da09b4ce11a25fa1e6b58e95068f031419を再レビューし、確定P0〜P2残件なし。春10件も別コンテキストで成功。必須CIは確認中。未実施を成功としない。
- 独立設計レビューは可変定義依存と不変v1 policyを確認。初年度接続はcold inspectorも含む出生年度/最初のreceiptの限定を助言し反映した。最終コードレビューとは別。

独立コードレビュー（69deed54）は初年度gateがAS済みと欠損winsを受入れるP2を再現。AS完了/結果・boxscoreを拒否し、全球団の未消化判定に既存regularSeasonProgressのvalid/playedGamesを再利用した。新拒否回帰はRED→GREEN（春10件）。計装OFFの再現flagも追加し、過去raw数値は変更していない。
