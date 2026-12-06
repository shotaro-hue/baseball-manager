# PR #573 追加レビュー修正・最終検証

開始時のmainは`975ef8e2`、対象PR HEADは`473d87c2`、全14チェック成功・作業ツリー無変更を確認した。同じ`feat/phase1a-fa-compensation`へ追加コミットする。最終HEAD/CIは結果追記だけでsourceを更新しないようPR本文に記録する。Phase 1-B/1-Cは未着手、schema1/DB5/annual公開OFF/legacyを維持。

## 調査結果と原因

| 指摘 | 成立可否・修正前 | 修正後 |
|---|---|---|
| P1 CPU裁定不能から復帰しない | 成立。各呼出しで同じ最高評価選手を指名し、同率/順位欠落で正式裁定拒否。有限に停止しても、cold再開を含む再実行は同じpendingへ戻る | 正式優先順位は維持し、CPUの未確定指名案を有限回で見直して精算へ進む |
| P2 人間の複数指名の事前審査不足 | 成立。69人＋2指名、翌年度以降の予算超過を個別見積では検知しない。UIで同じ選手を複数案件に選べる | 選択済み集合を共有previewで合算審査し、理由を表示して不適格な確認を抑止。重複選択を抑止し、正式境界でも拒否 |
| P2 表示・履歴の混在 | 成立。過年度・自由契約なども全受諾履歴から表示し続ける | 現契約開始年度のFAが主表示、過年度精算済みFAは既存画面の履歴開閉へ、非FAは除外。全未精算の進行判定は独立 |
| 独立レビュー追加P2：単独NG・合算OKを選べない | 再現。余力100、人的金銭500×2、給与420＋650では650単独NG、合算純負担70でOK。個別NGでボタンを隠すと正常案を作れない | 資格候補は下書きに選択でき、合算審査で確定を制御。CPUも先行指名・金銭収入後のcontextual quoteで再審査 |
| 独立レビュー追加P2：CPU no-opで人間の下書き消去 | 再現。成功応答だけで全選択をclearし、選択数が1→0 | 明示的に確定した人のcash対象/人的提出対象だけclear。他案はCPU/protection/recoveryで保持、saveId/epoch変更時はreset。再現1→1 |
| 独立レビュー追加P2：人の不適格な実勝者をCPUが救済 | 再現。正常順位でCPUは安い選手、人は高い選手に勝つが、人の実勝者だけでは予算不足。CPUの適格な指名まで変更すると人に安い選手を譲る形になる | 正常裁定後の人の実勝者集合も共通previewで審査。不適格ならworld不変で人へ指名変更/明示cashを要求し、CPUの正常な優先指名を維持 |

追加で、正常順位の競合でも「安い選手の人的金銭収入を見込んだ先行見積→その案件が競合敗北→高い第2指名だけでは資金不足→正式一括拒否」という経路を再現した。個別見積と正式一括の差を単に保留で終わらせず、同じ回復手順へ接続した。

## 採用方針・制度との整合

| 候補 | 判断 |
|---|---|
| 全組み合わせを探索・最適割当 | 候補数の累乗となり、同価値の割当に任意の勝者選定も必要。今回には過大 |
| 最初のCPUだけ変更し、残りを勝者とする | 処理順/球団IDによる優先に見えるため不採用 |
| 拒否候補から全CPU当事者が対称撤退し、既存評価・共通審査で再選定 | 採用。順位資料の補完、勝者捏造、乱数再抽選、別ルールの導入が不要 |

正常な競合は既存の同リーグ優先・低勝率優先で確定し、敗者は既存pendingから再指名する。同率/順位欠落は正式境界で引き続き拒否し、人の指名を変更しない。成立しない競合選手についてCPU当事者全員が未確定案から撤退し、残候補を同じ需要/現在能力/将来性/契約負担/金銭差の評価で選び直す。これは制度の優先順位変更ではなくCPUの方針。

正常な裁定後、人の実勝者集合だけでは予算等を満たさない場合は、人の下書き全体が適格でも元worldへ差し戻す。相手CPUの適格な優先指名を変更して人を救済しない。人自身が不適格案件の金銭補償を明示選択した後、通常のCPU優先が維持されることも回帰で確認した。同率の回復やCPU自身の一括予算拒否からの回復とは区別する。

各試行の除外集合は増えるだけで、上限は候補ID和集合+1回。成功裁定ごとに最低1案件が精算される外側ループも当初pending件数以下。候補の経済評価は同じsourceで再利用し、先行指名・privateな正式cash収入後の予算審査だけを必要時に更新する。順位の早期拒否には正式裁定と同じ関数を使い、成功採用は必ず完全な共通取引審査を通す。

非競合で適格かつ金銭差を上回る補強候補が残らないCPUは金銭収入を確定する。全候補で全CPUの評価順位が一致する合成例では、候補を順に対称撤退して全員金銭になる。これは進行を確実にする保守的な意思決定であり、選手配分の最適化ではない。代替候補に需要差がある例では別選手の人的獲得を確認した。合理性の高度校正はPhase 2の範囲。

現実に安全な取引を作れない破損契約等は、元world不変で明示的に拒否する。試行のcash/personnelは一つの非公開candidateに組み、失敗した試行を破棄する。保存された正本は従来の正式補償/保護/取引/移管receiptのみ。再評価の説明は非永続の応答情報であり、UI台帳は追加しない。cold再開では精算結果を再抽選しない。

## 人間の事前審査・表示

`createFaPersonnelPreview.quoteSelections`で、現在選択済みの部分集合を同じ移管・枠・最低維持費・全年度予算ルールで検査する。選択の追加/変更/解除時に対象グループだけ再審査し、全候補の評価を反復しない。previewの保持は64件上限、返すrowsは独立コピー。未確定入力は永続化せず、正式確定では全未処理案件の共通審査を継続する。事前審査は他球団との競合勝利を保証しない。人対CPUの正常な競合は禁止しない。

`faCompensationDisplay`は契約開始年度を冬はseason+1、春はseasonとして主表示を選ぶ。過年度未精算は主表示から除外しない。旧精算済みFAは同じ画面の履歴開閉へ分け、自由契約等の非FA受諾は表示しない。契約・取引データは一切削除しない。

`faCompensationProgress`のpendingは表示結果ではなく全正式債務から取得する。過年度/対応する受諾不明の債務でも完了扱いにしない。正本の検証に失敗した画面は操作停止し、未精算件数・IDを明示する。旧合法セーブの受諾/契約/精算/順位/取引をcold読込・再保存で維持した。跨年fixtureは既存joinを用いた明示的な照会用入力で、年度builderの実装・年間完走の証拠ではない。

## 回帰・受入

```sh
npx vitest run src/engine/__tests__/annualFaCompensationReview.test.js src/components/AnnualFaCompensationPanel.test.js src/hooks/useOffseason.compensation.test.js
npx vitest run src/engine/__tests__/annualFaCompensationIntegration.test.js src/engine/__tests__/annualFaCompensation.test.js src/engine/__tests__/annualFaPersonnel.test.js src/engine/__tests__/annualFaProtection.test.js src/engine/__tests__/annualSpending.test.js src/engine/__tests__/contractEconomy.test.js
npm run test:e2e -- annual-journey.spec.js --grep 'annual journey FA compensation' --workers=1 --retries=0
npm run build
git diff --check
```

- 最初の追加再現5件を旧コードでRED確認。関連9ファイル356件成功、その後追加の下書き保持を含むUI5件も成功。
- CPU：正常順位、同率/欠落からの復帰、需要の異なる代替候補、代替なし、複数球団/案件、競合敗者の再指名、一括予算拒否後の再評価、有限上限、cold後の重複なしを確認。
- 人：69人境界、既にFA加入待ち1人、将来年度の合算超過、重複、変更/解除、正常2件確定、単独NG/合算OK、正当な競合、人の案の維持、実勝者だけの予算不足時の差し戻しと明示cash後の再操作、保存失敗/明示再試行を確認。
- 表示：現年度CランクFA・過年度金銭精算・無関係な自由契約の合法混在、空補償、過年度異常pendingの全体ゲート、旧証跡不変を確認。
- 元の保留テスト2件とHook1件は削除せず、正式境界の同じ競合拒否/元state不変を明示したうえで、年度wrapperは再評価→精算・cold no-opを検証する期待へ変更。基盤の同率/欠落拒否テストは維持。テスト緩和・skip追加なし。
- Chromium/mobile WebKitの6シナリオ。360/390/1440pxで合算拒否・明示cash・下書き維持、360/390pxで過年度履歴の横溢れなしを確認。初回の2失敗は開発中のHMRによるfixture画面離脱/動的import失敗。編集停止後に対象両ブラウザ4件が成功、さらに下書き保持を強化した両ブラウザ4件も成功。最終HEADの全CIを最終受入とする。
- ローカルWebKitは初回記録と同じuser-local共有ライブラリ配置・host事前検査回避を使用。テスト本体は省略せず実行。CI設定には持ち込まない。

## 同条件性能比較

[比較JSON](review-performance.json)。同Cloud・Node v24.22.3、別Nodeプロセスを旧/新交互に逐次3標本。12球団×65人=780人、入力JSONのSHA-256が全6実行で一致。fake-IDB、圧縮なし。3標本なので統計的な改善率は主張しない。

| 処理 | 旧中央値ms | 新中央値ms |
|---|---:|---:|
| 保護案生成 | 41.5 | 39.1 |
| 候補37人評価 | 1,148.2 | 1,066.5 |
| 人的正式精算 | 426.4 | 422.5 |
| 複数CPU処理 | 1,401.5 | 1,423.5 |
| world検証 | 35.8 | 33.1 |
| fake-IDB保存 | 277.4 | 337.3 |
| load＋検証 | 142.8 | 132.2 |

保存中央値は+60msだが、旧235〜372ms/新223〜443msと標本幅が重なり、保存経路・payload量・論理IDB量は同じ。保存を変更する別最適化は行わない。候補評価や正式審査に著しい悪化は認めない。root 855,236B、増加7,883B、論理IDB 1,771,880Bは旧新各3標本で不変。最大RSS範囲は旧742〜781MB/新768〜790MB（Node/Viteプロセス全体）。

別の同一JSONで、12球団・現所属716人、獲得球団65人/非保護37人・FA待ち2人の完全同率を測定。旧3,156msはpending2/保留1の停止、新3,289msは37回の候補撤退後にpending0/保留0。cold再実行はいずれも新規取引なしだが、旧は未完、新は精算済み。停止と完了の時間を同じ成功性能とは扱わない。追加保存量も旧5,021B→新6,528B（正式cash receipt2件分を含む）。iPhone実機の速度・容量・メモリとは異なる。

人の実勝者を差し戻す最終guard追加後も、独立テスト終了後に同入力の旧→新を1組ずつ逐次再確認した（JSONの`finalSourceConfirmation`、最終source hash `249c14a1…`）。候補1,126→1,089ms、保護38.1→38.4ms、複数CPU1,410→1,515ms、検証44.8→41.5ms、保存248→327ms。root/増分/論理IDB量は不変、RSS767.2→767.4MB。完全同率は旧2,752ms/pending2→新3,242ms/pending0、37回撤退・cold新規取引0。上の3標本中央値とは混ぜない。最初の補助実行は独立テストと重なったため比較に不採用とし、一時rawだけ残した。最終追加処理は人間の正式失敗時だけで、通常候補評価やCPU-onlyの処理回数を増やさない。

再現：

```sh
git worktree add --detach /tmp/baseball-573-review-baseline 473d87c2753aafffde18769947d69ebc640f4a81
ln -s "$PWD/node_modules" /tmp/baseball-573-review-baseline/node_modules
FA_COMPENSATION_BENCH_ROOT=/tmp/baseball-573-review-baseline node scripts/benchmark-fa-compensation.mjs /tmp/before.json
node scripts/benchmark-fa-compensation.mjs /tmp/after.json
node scripts/benchmark-fa-compensation-recovery.mjs "$PWD" /tmp/recovery-generated.json
node scripts/benchmark-fa-compensation-recovery.mjs /tmp/baseball-573-review-baseline /tmp/recovery-before.json /tmp/recovery-generated.json.fixture.json
node scripts/benchmark-fa-compensation-recovery.mjs "$PWD" /tmp/recovery-after.json /tmp/recovery-generated.json.fixture.json
```

当タスクrawは`/tmp/phase1a-review-perf`（一時ディスク存続期間のみ保持）、要約・全測定値・入力/ソースhashをJSONへ収録。上記を3回交互に実行して再現可能。巨大rawのGit追加・旧証跡削除なし。E2E画像は既存CI artifact（14日）から取得できる。

## 独立レビュー・制約・マージ判断

別コンテキストでCPU/人間/保存/履歴/性能の新規問題も確認。単独NG/合算OK、CPU no-op入力消去、人の不適格な実勝者をCPUが救済する3件を独立再現後修正。既存人的/保護126件の独立実行が成功。追加回帰を含む最終SHAの独立レビュー結果と必須CIはPRへ記録する。

実iPhone Safari、実データの非空FA補償、長期連続運営は未検証。今回の復帰・合算・履歴経路は明示した合成データであり、実データFAを強制生成していない。旧実seedの27人/提示0/成立0という結果は変更しない。全必須CI成功と最終独立レビュー確認後にマージ推奨とし、実際のマージ判断は開発者本人へ委ねる。新規PR・main push・merge/auto-mergeは行わない。
