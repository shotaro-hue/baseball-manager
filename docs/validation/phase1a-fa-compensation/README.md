# Phase 1-A — FA補償の年度統合

> 以下は初回HEAD `473d87c2`までの記録。PR #573追加レビュー後の復帰・人間合算審査・履歴表示、同条件の修正前後計測、最終受入は[追加検証](review-fixes.md)を参照。初回の「有限保留」だけでは年度進行の復帰要件を満たさないため、正式拒否の安全性と工程の回復を分けて検証し直した。旧記録・証跡は保全する。

基準main `975ef8e2d49a7e9c9c960ebd61a610de7de190f5`（#571/#572マージ済み）、開始時open PR 0。専用ブランチから提出。最新HEAD/CIはPR本文に記録し、結果追記だけでsourceを更新しない。一般annual公開OFF / schemaVersion 1 / DB5 / legacyを維持する。Phase 1全体・V1.0の完成ではない。

## 選定・接続範囲

新人除外は既存draftContextと受諾済みrookie履歴、来季契約は台帳、加入待ちは既存acquisitions/faPersonnelMovesから照合できるため、1-Bを先行せず1-Aを選定した。依存関係と詳細仕様は[既存計画への追記](../../superpowers/plans/2026-10-30-gm01-a1-integration.md#2026-12-05-phase-1-a--補償の年度統合)。

プレイヤーは正式FA回答完了・第37ターン後、契約/FA市場の「FA補償」から自球団の立場・案件状態を確認し、案件別保護名簿を確認提出、金銭のみを選択、または非保護選手の能力・年齢・契約/保証・年度別余力を比較して人的指名を確定できる。CPUは「補償工程を進める」で保護・方法選択・精算する。人間の保護案は明示提出前に確定しない。補償対象なしでは操作不要。

共通取引 `submit-fa-protection / settle-fa-compensation / settle-fa-personnel` と既存給与/移管/予算/枠/競合/receiptを再利用した。`join-fa / join-fa-personnel`は春側へ残し、今回の操作では名簿へ先行加入しない。未精算・未加入の年度/シーズン移動拒否を維持し、`faCompensationProgress`で後続から完了・未処理照会ができる。

新モジュールは照会/CPU/操作の編成、共通取引は正式審査、Hookはrequestと保存成功後の採用、UIは下書き/確認の責務を持つ。UI用永続台帳・二重の金額根拠は追加していない。保護は案件別で0〜28人・提出後変更不可。同じ獲得球団への人的請求は既存の全未処理案件一括裁定を維持し、人の複数案件は金銭分を先に精算後、残りの人的案をまとめて確定する。指名案は確定前は未保存と表示する。

競合順位は新しい正式閉幕境界で公式成績から保存し、opening receiptに結合する。既存合法snapshotの行順を変更しない。旧セーブの欠損/同率は推定しない。同一リーグ優先・低勝率優先・敗者pending/再指名を維持し、裁定不能は理由付き保留で終了する。無断の金銭切替や球団IDによる裁定はしない。これは既存制度の変更ではない。

## 検証

新統合15件＋Hook3件、独立レビューでも18/18成功。

```sh
npx vitest run src/engine/__tests__/annualFaCompensationIntegration.test.js src/hooks/useOffseason.compensation.test.js
npx vitest run src/engine/__tests__/annualFaCompensation.test.js src/engine/__tests__/annualFaProtection.test.js src/engine/__tests__/annualFaPersonnel.test.js src/engine/__tests__/annualOpenOffseason.test.js
npm run build
npm run test:e2e -- annual-journey.spec.js --grep 'annual journey FA compensation' --workers=1 --retries=0
node scripts/benchmark-fa-compensation.mjs /tmp/phase1a-benchmark.json
node scripts/validate-annual-played.mjs --out /tmp/phase1a-real --seed 20261129
node scripts/inspect-fa-compensation-checkpoint.mjs /tmp/phase1a-real/20261129.checkpoint.json /tmp/phase1a-real-compensation.json
```

| シナリオ | 根拠 |
|---|---|
| 正式提示→競争/回答→受諾・補償債務→保護→方法→精算→加入待ち | 新integrationとannual-journeyの合成非空経路。正式acquisition reducer、ターン、共通取引、実Hook/save/loadを使用 |
| 人獲得/CPU旧、CPU獲得/人旧、CPU同士、合理的金銭と若手人的 | 新integration、両UI E2E。人の名簿をCPUは提出しない |
| 複数FA・69/70人・給与/期間合算 | 同じ受取球団の先行指名を共有見積へ含める。69人の2件は人的1＋金銭1で完了 |
| 同一選手競合・敗者再指名・同率/順位欠落 | 新integrationでhuman敗者→JSON cold→別選手再指名、CPUの理由付き有限保留。Hookで通常保存/replayed両方の理由表示を検証 |
| A/B金銭・人的、初回/反復、残留、C/自由契約/免除 | 基盤annualFaCompensation/annualFaPersonnel回帰、新A/B/C統合。不要な補償を生成しない |
| 育成/新人/未確定契約/加入待ち、将来更改移管 | 基盤annualFaProtection/annualFaPersonnel回帰。資格と効力日の移管可能性を区別。給与・契約・過去履歴を不変で照合 |
| 契約/所属/予算不整合、不正保護/補償根拠欠損、正常と不適格の混在 | 既存正式quote/applyと基盤拒否回帰、新stale/不正保護/早期join拒否。審査を緩和しない |
| 保存失敗/明示再試行/cold、古いrevision/saveId/epoch/session、二重処理 | 新Hook3件で旧world/root維持、再試行一回だけ、cold後stale拒否。基盤receipt再適用回帰も維持 |
| 人的指名前・保護前後・競合敗北後・精算後/春待ち | 新統合/Hook/UIのcold読込＋既存FA基盤JSON/保存回帰。未精算は年度進行拒否 |
| 順位の正式生成・保存・改変拒否、旧順序互換 | annualOpenOffseasonと新integration。旧情報を推測生成しない |

Chromium 2件・自動mobile-WebKit 2件成功。各テストで360/390/1440pxのページ横溢れなし、保護確認/人的比較・契約条件・確定保存・加入待ちを確認。追加テストは既存annual-journey内なので既存CIの両ブラウザ対象に含まれる。既存テスト/CIのtimeout・retry・並列数・skipは変更していない。

ローカルDebian 13ではブラウザ本体を`/tmp/baseball-browsers`へ取得し、欠けた共有ライブラリはDebian trixie公式debを`/tmp/baseball-webkit-libs`へ展開、WebKitのsys/libへ配置した。wrapperがLD_LIBRARY_PATHを置換するためこの配置が必要だった。ldconfigだけを見るhost事前検査はuser-local GLESを認識しないため、実ライブラリ確認後のローカル実行に限り`PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1`を指定した。テスト本体は全て実行し、CI環境やテスト設定にはこの回避を追加していない。初回のhost起動失敗はアプリの成功証拠に数えない。

## 性能

[再現結果](performance.json)。Node v24.22.3/Linux、fake-indexeddb、圧縮なし。主fixtureは12球団×65人=780人・同じ明示policy・正式FA1件。複数精算fixtureは同じ12球団/明示policyで現所属682人・加入待ちFA2人、複数旧球団の請求を正式一括裁定する。1標本の観測で、性能閾値や#571との改善率を主張しない。

| 処理 | ms |
|---|---:|
| 保護案生成 | 45.9 |
| 人的候補37人の評価 | 1,220.9 |
| 人的公式精算 | 415.4 |
| 複数CPU球団の保護/精算 | 1,354.3 |
| 正式world検証 | 32.2 |
| fake-IDB保存 | 336.6 |
| load＋検証 | 213.5 |

root JSONは847,353→855,236 B（+7,883 B）。IDB論理JSON 1,771,880 B、localStorage 533 B、process最大RSS 803,225,600 B（Vite等も含む）。全体を複製/検証するsourceを候補毎に作り直さず、read-only preview内でimmutable sourceを共有する。異なるafter候補は同じ正式移管・枠・全年度予算審査で確認する。旧球団ごとの先行指名も含め、見積通過/正式拒否の反復停止を防ぐ。これらはiPhoneの実速度・物理容量・メモリではない。実セーブの大きさ/履歴量も合成fixtureとは異なる。

## 実データと合成データ

[実seed要約](real-seed.json)：20261129の実試合→正式閉幕→予算/引退/成長/CPU市場→第37ターン。市場27人・正式CPU提示0・成立0・補償0。補償工程はworld不変のno-opで完了、不要な人間操作を要求しない。12球団分の正式順位根拠とopening receipt結合を確認。供給やFAを強制せず、非空取引の実績は合成テストだけと明示する。連続年度切替は0回。

raw checkpoint/reportは`/tmp/phase1a-real/`（約118/210MiB）、保持は当Cloudタスクの一時ディスク存続期間のみ。永続配布の保証はしない。必要なら上記CLIで再生成でき、今回checkpointのSHA-256はreal-seed.jsonへ保存した。巨大rawはGitに入れず、既存証跡も削除していない。スクリーンショットはPlaywright report/CI artifactから取得可能（既存CI保持14日）。少数の代表画像のみ本ディレクトリへ保存する。

## 独立レビュー・限界・次工程

別コンテキストのread-onlyレビューで6件（P1 2/P2 4）を具体的再現/実行経路で確認後修正。正本参照、複数人的の合算、比較2人上限、旧順位行順互換、Hookの保留理由伝達、欠測能力表示を回帰へ追加し、再レビューで未解消の確定P0〜P2なし。詳細は[レビュー記録](review.md)。最新HEADの必須CIはPRに記録する。

未検証/対象外：実iPhone Safari、複数年連続運営、実データの非空補償（今回自然発生0）、通常annual Worker、正式ドラフト年度統合、春builder/実年度切替。公開OFFを維持する。次は1-Bの正式ドラフト→新人/育成契約・受諾/辞退・加入待ちの年度統合を推奨し、その後1-Cで既存joinを一回だけ呼ぶ。PR提出後は開発者のマージ判断を待つ。
