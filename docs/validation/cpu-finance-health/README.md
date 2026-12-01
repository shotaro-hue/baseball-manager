# CPU財務・編成健全性（2026-12-01）

起点main `004eb5f05b7e818322ba1fae37dea9a1353d42c5`。#568は2026-12-01にmerged、着手時open PRなし。AGENTS/CONTRIBUTING、SPEC財務・更改、A1接続設計、budget forecast、#568監査、給与/ledger/spending/初期化/既存テストを照合。

## 今回の成果と限界

**初年度も運営原資から正式予算を生成できるようにし、検証用50%policyに起因する編成崩壊を切り分けた。通常プレイの財務・編成機能全体の完成ではない。** 新規ゲームの明示producerと増減制限を外す明示設定を追加。既存constructorの明示policy必須を維持し、旧セーブ・旧fixture・通常ゲームへ自動適用しない。annualは公開OFF。

`OPERATING_SURPLUS_BUDGET_SETTINGS`は**校正候補**であり本番公開承認ではない。100%は売上の100%でも、人数に合わせた救済でもなく、既存モデルの非給与運営費控除後原資を支出上限とする設定。supportは各球団明示0。人間/CPU共通。利益留保・税・設備減価・借入・現金残高は未モデル化なので、実在NPBの適正給与比率とは主張しない。正式スタッフ給与・一時費用・各留保はここから既存審査で控除する。

## 生成・正本・更新経路

| 対象 | 生成/計算 | 正本・保存 | 更新と利用 |
|---|---|---|---|
| 動員/チケット | clubFinanceProfilesの公式2025平均動員、収容/人気/勝率/価格/球場補正。動員×価格÷10000万円 | 日々の動員はquoteのみ、累計収入はteam.clubFinance | regularGameUpdates→applyClubGameFinance、両球団1round一度だけ |
| その他売上 | 飲食/物販は動員×yield、広告/放映/会員は年額を143roundへ差分配分 | team.clubFinance.incomeとrevenueThisSeason投影 | 収支表示/翌年度forecast |
| 運営費/収支 | 固定費・興行費・商品原価を控除、operatingSurplus=Σincome−Σcosts | team.clubFinance、通常world/saveGame | 給与前。営業利益/現金残高とは呼ばない |
| 保有資金 | 独立した現金/債務残高勘定は未実装 | team.budgetは現金ではなく編成余力 | legacyは収支加算/翌春配布、annualは正式spendingの表示投影 |
| 年間給与 | 初期年額→seasonContract→contractLedger、2〜11月の月割り | contractEconomy.engine.spending.ledger | quoteAnnualSpendingPlan、所属給与と終了後保証は別区分で一度計上 |
| スタッフ | 年度別staffContracts/coach専用費用 | contractEconomy.staffContracts/oneOffCosts | 年度spendingに投影。旧coach費との重複は拒否 |
| 翌年度承認 | max(0,給与前差額平均)×配分率+明示支援、設定時は増減制限 | budgetPoliciesが根拠、authorizationsが許可 | forecastNextAnnualBudget→openOffseason集約保存。将来8年/長期契約末年まで |
| 初年度承認 | 新forecastInitialAnnualBudget→同じapproval関数 | 同じpolicy/authorizationsへconstructorで導入 | 初年度は当年日程のneutral profile、次年度は当年実績/未完見込、さらに将来は先行年profile |
| 旧年度予算 | TEAM_DEFS基礎＋給与前差額60%−翌年給与、ownerTrust補正/下限 | legacy team.budget | 現行通常プレイのみ。新許可額に改名/流用しない |
| 支援 | supportManYenを各球団/年度の根拠として明示 | budgetPolicies、通常承認に内包 | 新しい現金入金や借入を作らない。候補では0 |
| 保証/更改/新人留保 | 継続給与、終了後保証、renewalPlans、正式offer、rookie予約、65人の最低不足年俸 | ledger/reservations/rosterRequirements等 | 受諾時は留保→給与へ置換。台帳外の二重財布は作らない |
| FA/自由契約 | salaryと現行要求/受諾、必要なら初年FA補償 | 正式offer/accept/補償取引→ledger/oneOffCosts | 拒否/取消で留保解放。CPU評価はread-only、正式競争未接続 |
| トレード | 契約移管、金銭は両球団の一時費用へ逆符号 | ledgerとoneOffCosts/transactions | 条件審査・保証維持。新しい外部資金ではない |
| ポスティング/引退試合 | posting成立incomeReceipt、引退試合明示金額 | incomeReceipts | postingは翌年限定の追加許可、通常承認/前年基準へ混入しない。引退試合は翌年審査入力 |

clubFinanceProfilesの動員以外の金額はゲーム推定。資料は既存[収支設計](../../superpowers/specs/2026-10-18-club-finance-design.md)参照。今回は新たなNPB公開決算を調査したと称さず、外部決算による収益モデル再校正は未実施。

## 原因の分離

1. #568の残存異常は、初年度だけ1000000万円というfixture承認から、翌年に給与前差額50%へ切り替わる条件と、既存高額保証の組合せ。SB継続370000+最低24360が承認383689/369741を超える。審査の拒否自体は正しい。給与/保証/留保の二重計上を根因とする証拠はない。
2. `maxChangePercent:100`は無制限ではなく前年の0〜2倍。承認0からの回復不能は独立したpolicyの問題。新規に明示する`null`だけ増減クランプなしとし、既存数値policyは同じ計算・同じ保存検証を維持。
3. SBの継続7契約はランダム生成ではない。近藤/周東/モイネロ/上沢/山川/徐若熙/オスナで370000万円、期間は報道6/公式1。ただし年額には総額÷年数のゲーム推定（モイネロ/オスナ）や未確認旧値（徐若熙）がある。高額だけを理由に単年化/減額しない。[既存出典区分](../data-player-2026/reviewed-contracts.md)。初期データ/変換/台帳は[resources.json](./resources.json)で追跡。
4. 年俸要求はsalaryDemandの出場量/成績/直近2年/タイトル/前年給与/減額床/人格に基づく。今回の部分fixtureは出場量0なので、下限までの減額を誘発する。実試合下の主力残留/インフレ・デフレをこの結果から結論しない。
5. #568の費用対価値の審査順は維持。人数/役割優先により高額主力・育成が不利になる可能性は別課題。今回、予算条件だけを変えた比較でその影響を測る。

## 採用/不採用

A〜Fの比較は[設計](../../superpowers/specs/2026-12-01-cpu-finance-health-design.md)。F=Bの候補+初年度整合+診断を採用。Aの根拠のない増収、Cの事実なし給与引下げ/保証破棄、Dの同時評価係数変更、Eの根拠なし支援は見送る。既存モデルを使い、低収入球団/保証超過/不足市場への強制契約や拒否迂回をしない。

## 再現

```sh
npx vite-node docs/validation/cpu-finance-health/audit.js docs/validation/cpu-finance-health/before.json.gz 20261129 20261130 20261201 20261202 20261203
OPERATING_BUDGET=1 npx vite-node docs/validation/cpu-finance-health/audit.js docs/validation/cpu-finance-health/after.json.gz 20261129 20261130 20261201 20261202 20261203
npx vite-node docs/validation/cpu-finance-health/abilities.js
python3 docs/validation/cpu-finance-health/compare.py
npx vite-node docs/validation/cpu-finance-health/resources.js
```

実入口はcreateInitialTeams→playerMaster2026、初期契約→正式ledger、収支は143roundの既存producer、閉幕/更改/市場形成は既存annual producer。補強は評価のみ。閉幕〜要求保存までの名簿/能力/収支と共通更改対象の入力を照合。postingは予算審査の内生効果で差が出るため、全上流同一とはせず、postingPolicyEffectとして別記する。比較は**試合Workerを動かさない部分年度末処理**。主力は同一の更改対象支配下選手の能力上位四分位（ownedDraftCurrent）、確定済み継続契約は別途保証欄に含む。人数だけで一二軍の試合運営可とは判定しない。役割人数と現在能力50以上の人数、既存needsを併記する。

## 複数年度と異常系の境界

原本に2027〜2034の正式予算/給与/保証/留保を保存。3年・5年時点を含むが、将来未更改部分の給与0は健全性の証明ではない。[resources.json](./resources.json)は2026〜2035の10日程年×12球団×通常/低需要=240固定条件の**収支producer感度検査**。給与を初期値に固定した比較で、試合・成長・更改・加入・退団・借入返済を実行しない。

**annualの3/5/10年連続運営は未検証・未接続。** legacyの過去10年完走結果を新policyの実績へ転用しない。通常Worker統合後に、実成績/二軍/新人/市場/正式スタッフ・投資費用/保存・春加入を伴う検証が必要。

異常系は新テストで0承認から回復・急増2倍超・収入急減/負差額・SB保証赤字・欠損/重複/不正policyを確認。更改集中/育成多/役割不足/候補不足/拒否/留保/保証超過は既存更改・補強テストを維持。旧receiptの検証・再適用結果は独立レビューへ記載。新policyで既に赤字の球団への追加支出が可能になるとはしない。

## 保存と次工程

schema1/DB5/公開OFF。旧セーブの読込・再保存で給与/保証/履歴/数値policyを置換しない。新null設定は明示呼出しだけの拡張。年度移行の接続自体は今回追加しておらず、旧セーブで新policyへ年度を跨いで移行できるとの保証はしない。

CPU市場競争・正式提示と年度完走への統合は、今回だけでは移行可と判定しない。本番policyの最終校正、初年度SB赤字、実成績での給与/主力・育成/市場需給と長期安定性を次の統合ゲートに残す。マージは開発者本人の判断を待つ。

## 全55CPUの比較結果

#568 after原本に対して新baselineの55/55球団で人数/位置/給与/全年度spending行が完全一致した。

| 指標 | #568検証条件 | 新候補 |
|---|---:|---:|
| 平均支配下 | 58.24 | 62.20 |
| 最少支配下 | 7.00 | 57.00 |
| 40人未満 | 3.00 | 0.00 |
| 捕手2人未満 | 2.00 | 0.00 |
| 次年度正式予算赤字 | 2.00 | 0.00 |
| 最小余力 万円 | -24619.00 | 79718.00 |
| 育成合計 | 849.00 | 1280.00 |
| 能力上位更改対象の残留人数 | 785.00 | 834.00 |
| 球団平均能力の平均 | 59.04 | 58.85 |
| 能力50以上の支配下合計 | 2451.00 | 2606.00 |

平均能力は59.04→58.85と微減する一方、能力50以上の支配下は2451→2606。人数増だけを単純に戦力改善とはしない。育成849→1280、能力上位四分位は785→834人残留。現行の優先度係数を変えずに、予算制約による主力/育成喪失を減らせた。

| 球団（seed20261129） | 支配下 | 育成 | 次年給与 万円 | 次年余力 万円 |
|---|---:|---:|---:|---:|
| 横浜DeNAベイスターズ | 66→66 | 15→15 | 300960→300960 | 113010→526980 |
| 広島東洋カープ | 64→64 | 12→12 | 203360→203360 | 57244→269743 |
| 阪神タイガース | 62→63 | 2→12 | 328820→360060 | 56→289847 |
| 読売ジャイアンツ | 60→60 | 40→40 | 253760→253760 | 117438→513586 |
| 中日ドラゴンズ | 63→63 | 14→14 | 181740→181740 | 21697→245927 |
| 福岡ソフトバンクホークス | 58→62 | 21→54 | 543860→606640 | 222→323583 |
| 東北楽天ゴールデンイーグルス | 65→65 | 11→11 | 206100→206100 | 53388→235926 |
| 埼玉西武ライオンズ | 42→63 | 1→34 | 167620→256280 | 26→79718 |
| 千葉ロッテマリーンズ | 62→63 | 21→21 | 233300→257700 | 5423→220715 |
| 北海道日本ハムファイターズ | 64→64 | 16→16 | 345680→345680 | 95671→433043 |
| オリックス・バファローズ | 63→63 | 27→27 | 252540→252540 | 19419→289331 |

| seed | SB支配下 | 西武支配下 | FA・自由契約市場人数 |
|---|---:|---:|---:|
| 20261129 | 58→62 | 42→63 | 103→0 |
| 20261130 | 7→59 | 47→64 | 158→0 |
| 20261201 | 56→59 | 54→61 | 91→0 |
| 20261202 | 19→62 | 54→61 | 157→0 |
| 20261203 | 7→62 | 59→63 | 141→0 |

**新発見・残存:** 新候補では全5seedで更改対象全員が既存の受諾/予算審査を通り、自由契約供給が0になった。FA資格は初期化済みだが、成績・FA登録日数の期中更新を行わず、初期市場も空の部分fixtureなので、正常な市場競争を証明していない。補強評価plan0は資金不足解消の証明とは別に、市場候補0による。SBは最大62人で65人留保を使い切らず、57人等の球団も残る。次の統合ではFA供給/需要・ドラフト・正式獲得、役割ごとの一二軍運営・試合成立を確認する。

20261201のみ、予算条件の変更によってSB徐若熙がpostingで追加離脱する。共通更改対象の入力は同一で、他4seedの対象集合は完全一致。この内生効果を消して「全選手同一」とはしない。

全球団・年齢/現在戦力・役割不足・年俸・原資・承認・保証・各留保・補強余力・市場評価・posting差は[comparison.json](./comparison.json)。原本before/afterは全段階・各選手の要求/試行/受諾/拒否/契約と2027〜2034行を保持。

補強評価の一軍役割最低先発6に対し、候補後でも20261130中日/20261201楽天は先発5。総人数と資金の改善だけで一二軍運営可能と宣言しない。補強市場候補0なので、この不足は資金追加だけでは解消できない。ドラフト/役割変更/市場供給を含む次工程で解決する。

## 検証と独立レビュー

新規回帰11件を含む関連8ファイル192件成功、build成功（既存chunk警告のみ）。初期producerと明示nullの新回帰は[RED](./red.log)からGREENへ。独立担当は別途84件、旧mainから実生成したreceiptの保存/再読込/replay、候補12球団のsave/load/再保存・forecast不変、乱数消費0と入力非変更を確認。[独立レビュー](./independent-review.md)で確定P0〜P2なし。実機Safari/UI変更は今回対象外、未実施。

GitHub必須CIは提出PR本文の同一最新HEADの結果を正本とする。既存テスト/skip/timeout/retry/CI設定を変更していない。

## 初回CI失敗とfixture是正

HEAD117471feのCI #765では5122成功/1失敗/既存skip2。失敗は既存postingMarketInputs.testの実名球歴assert。ランダム最適化後の一軍先頭支配下を使うfixtureが、球歴未記録の選手も選ぶため、製品が正しくsaved-career=falseを返してもtrue期待で失敗していた。対象製品/fixture/testは着手mainから無変更。seed ['posting-fixture',20] で矢野泰二郎が選ばれ、元assertの同一失敗を固定再現した（REDは -t で該当1件のみ選択した記録であり、skip定義追加ではない）。

fixtureに実在IDの明示選択を追加。一二軍配置の変動に影響されないよう両配列から探し、既存呼出の先頭選択は不変。元テストは中村悠平（過去球歴あり）を指定し、全assertを維持。球歴未記録の矢野の対照も追加し、過去球歴を捏造せず当年行だけであることを検証する。製品ロジック・timeout/retry/CIは変更しない。関連結果は[固定RED](./posting-fixture-red.log)・[fixture利用/市場関連GREEN](./posting-fixture-related.log)。これは失敗原因を修正した新HEADのCI確認であり、理由なし再実行ではない。

## 財務E2Eの操作準備確認

HEAD133f0398のCI #766は単体/統合5124成功・既存skip2、財務E2Eは51/52成功でWebKit1440の価格確定直後hash比較1件が失敗。traceを実取得して、実保存hashはbeforeと同一、画面も自動4100/下書3300で確認パネルが開いたまま（確定callbackの結果なし）と確認した。よって保存済み価格の消失と断定しない。第2回の確認を開いて即座に確定クリックしており、第1回に既存のheading focus完了assertが第2回にはなかった。

新DOMからクリック座標を選ぶ間に確認フォーカス/描画が更新されている。WebKitの操作準備未同期によるクリック不達を疑い、第1回と同じheading.toBeFocused assertionを第2回にも追加した。具体的なroot scroll機序や最終button座標不一致はtraceから立証できず、その断定はしない。[観測とtrace hash](./finance-focus-evidence.json)。保存policy/製品UI/期待hash/再読込/エラーassert/timeout/retry/CI設定は不変。

ローカルはDebian13、Playwright Chromium1194/WebKit2215。WebKit不足依存は署名済みAPTから/tmpに展開し、ユーザー所有のbrowser bundleへ追加。システムは変更せず、同じWebKit pw_run.shを一時configのexecutablePathで指定して実ブラウザを起動した。assertやrunnerの待機時間は緩めていない。修正前1440は1回PASSで、ローカルでの同じ失敗の再現は未達（RED根拠はCI trace）。修正後は360/390/1440×Chromium/WebKitの全6件成功、worker1/retry0、2.0分。[修正前1件](./finance-focus-before.log) / [修正後6件](./finance-focus-green.log)。これは実機Safariの検証ではない。

## 最終報告のFA初期条件訂正

当初の「初期FA日数0」という説明は旧counter/過去資料との混同で誤りだった。現行の正本getFaProgress v2を代表seed20261130で再確認し、CPU981人（支配下・育成込み）の116人は日数0、865人は非ゼロ、getFaProgress上の国内eligible72/海外eligible45を確認した（支配下/育成・満了等を含む実際の宣言可能人数とは異なる）。[確認コード](./fa-opening-check.js) / [入力条件・結果](./fa-opening-check.json)。初期資格を0として市場0を説明しない。現行producerで全更改対象がrenewed/continuingとなり供給がなかったという観測、成績/登録日数を期中更新していないという検証限界を分ける。財務製品コード・before/after原本・比較数値・既存履歴は変更していない。

訂正の対照として、beforeでは国内FA宣言が5seed順で4/2/2/4/4件、実際に発生していた。afterでは全件が更改/継続となり、FA・自由契約市場が0となる。供給0を資格未初期化で説明せず、現行更改・宣言判断と部分検証の入力条件の問題として次工程へ引き継ぐ。
