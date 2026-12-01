# CPU契約整理の独立レビュー

## 対象と結論

実装者とは別コンテキストで、未コミット差分・現行コード・再現経路を独立確認した。レビュー開始は2026-11-30 23:13:19 UTC、製品4ファイルの最終確認は同日23:16:31 UTC。branchは`fix/cpu-roster-health`、HEAD/main/baseはいずれも`db8aa72ed0d9da2dff1394acea1fd147efc18041`。AGENTS.md、CONTRIBUTING.md、同日の設計・実装計画、関連仕様を参照した。

更新済みの費用対能力policyに対して、未解決の確定P0〜P2指摘はない。レビュー担当は製品ファイルを編集していない。本記録は未コミット製品差分のレビューであり、後続コミットの製品一致・必須CI確認は実装者が別途行う。

レビュー対象ファイルのSHA256は次のとおり。記録作成時にも同値を確認した。

| 製品ファイル | SHA256 |
| --- | --- |
| `src/engine/annualCpuContracts.js` | `b1029c9e091aaa05f2ade2faf139bd7c0f2394c3acedbb454f07e07febf268c0` |
| `src/engine/annualCpuReinforcement.js` | `3f7462fba96ac57b3c12de524c59087dbab580d7c2ac7b756035e5e667fc9c47` |
| `src/engine/annualCpuRenewalPriority.js` | `bfe9cdcf2e77d46fbb9910bc330a20341bb23b37d806cec1a66a1b4a73013682` |
| `src/engine/annualNextRosters.js` | `6d371e121f3d3636192b1a32209fb8161e9d7685c9629aefef344f577161a68a` |

作業環境内の差分記録は`/tmp/cpu-health-independent-review.diff`（追跡差分と新規JS/MDを含む）、開始時の追跡差分は`/tmp/cpu-health-review-snapshot.diff`。これらの一時ファイルは永続的な配布物ではないため、対象製品の照合には上表を使う。

## 指摘と解消

当初の設計は「各段階で現在能力50以上を優先」だったが、実装の比較順は費用対能力が先で、50未満の価値を0.5倍に割り引く形だった。この不一致を実reducerで確認した。同じ捕手、29歳、現在能力65/年俸2000万円と49/500万円、予算2000万円・必要支配下人数1の条件では、49/500が先に更改され、65/2000は満了となる。純関数でも同じ優先順となる。従来の20/420対65/2000というテストは費用対能力も65側が有利なため、この不一致を検出しなかった。

実装者は、50以上を絶対優先する試行が実名簿で高額契約先行を再発させ、seed20261129のロッテ62→54人、阪神61→59人となったため不採用と説明した。レビューでは、仕様が「50未満を0.5倍に割り引いた費用対能力比較」へ明示的に改訂され、不採用理由が記載されたこと、および49/500対65/2000の境界回帰が追加され成功したことを確認した。50以上絶対優先はユーザー必須要件ではないため、当初の仕様不一致は解消扱いとした。上記実データ比較の全seed再実行はレビューでは重複実施していない。

## 独立検証

次の絞ったテストを実行した。最初の2コマンドで8ファイル60件成功、その後の優先度テスト再実行は7件成功（うち新規境界1件、6件は再実行）。独立に確認した異なるテストは計61件。全suiteや重い5seed監査は重複実行していない。

```sh
npx vitest run src/engine/__tests__/annualCpuRenewalPriority.test.js src/engine/__tests__/annualCpuContracts.rosterHealth.test.js src/engine/__tests__/annualCpuContracts.reviewFix.test.js src/engine/__tests__/annualCpuContracts.performance.test.js
# 4 files / 19 tests passed（当時の優先度テストは6件）

npx vitest run src/engine/__tests__/annualCpuContracts.admissionReview.test.js src/engine/__tests__/annualCpuReinforcement.lifecycle.test.js src/engine/__tests__/annualCpuContracts.test.js src/engine/__tests__/annualCpuReinforcement.test.js
# 4 files / 41 tests passed

npx vitest run src/engine/__tests__/annualCpuRenewalPriority.test.js
# 1 file / 7 tests passed（境界追加後）

git diff --check
# 成功
```

コード経路と上記回帰から確認した点は次のとおり。

- `nextAnnualRosters`は#567の補強評価内`nextRosters`を実質同一で共通抽出している。台帳のfuture雇用・登録種別、確定新人留保、未確定新人/FAとの区別を維持する。
- 更改優先度は確定来季戦力を起点とし、外野を共有層として数える。育成選手を支配下の役割充足へ加算しない。
- 新たな人数加算はaccept子取引が成功した後だけ行い、予算拒否・受諾拒否を架空の戦力として数えない。
- 条件生成の共用は既存の年数・有限交渉・受諾評価を維持する。子取引を通じた全年度予算・登録枠・保証・留保の正式審査を維持する。
- future契約の継続、台帳済み選手を除いた更改判断、旧migration fixture、赤字時の拒否、70枠、人間名簿の非変更、保存・replayが関連回帰で成功した。

### 旧receiptを実生成した保存互換確認

```sh
npx vite-node /tmp/cpu-health-old-receipt-review.mjs
```

実行スクリプトは`/tmp/cpu-health-old-receipt-review.mjs`、baseから抽出したCPU整理本体は`/tmp/cpu-health-old-contracts.mjs`。再現の要点は次のとおり。

1. `git show db8aa72ed0d9da2dff1394acea1fd147efc18041:src/engine/annualCpuContracts.js`を取得し、一時モジュールから同じrepoの依存を参照できるようimportパスだけ書き換える。共通子取引・保存検証コードは変更していない現行依存を使う。
2. 上記65/2000・49/500のfixtureでbaseの`createCpuContractsSteps`を実行する。各子取引は`applyAnnualTransaction`に通す。旧ID順では`ready`が更改、`unready`が満了となり、現policyとは逆のreceiptを得る。
3. `fromAnnualState`でworldへ反映し、JSONシリアライズ往復後に現コードの`validateEconomySave`と`reduceEconomyCommand`を実行する。
4. 実測結果は保存判定`annual`、replayの`ok:true`・`replayed:true`、replay前後のworldがJSON文字列で完全同値。現policyで旧receiptを再計算しないことを確認した。

### 性能の絞った比較

```sh
npx vite-node /tmp/cpu-health-review-performance.mjs
```

実名簿の初期生成元を使った1059選手fixtureで、baseと変更後のCPU整理generatorが最初のyieldへ到達するまでを交互に3回計測した。baseは159.32/149.56/137.96ms、変更後は180.92/158.44/154.31ms。追加は約8〜22msで、この測定から新規P2性能不具合とは判断しない。150ms前後の既存同期区間自体は残り、実端末の応答性や全処理時間を保証する測定ではない。

## 残存事項と検証限界

- 監査入口は`docs/validation/cpu-roster-health/audit.js`。#567相当の部分経路であり、試合Workerを経由する実年度完走ではない。レビューでは保存済み監査出力・ログを参照し、5seed全体を再実行していない。
- seed20261130のソフトバンクはbefore/afterとも来季支配下7人、既存保証により2027年予算残額が-10671万円。今回の順序改善では変わらない。回避可能な先着配分の改善と、極端な人数不足全般の解消は区別する必要がある。
- 市場不足・既存保証過多・要求額に対する正式予算不足は残り得る。人数・役割の保護優先度は、必要人数の契約成立保証ではない。
- 複数年度の実完走、長期バランス校正、実機性能、最新コミットの必須CIは本レビューでは未検証。予算行の将来年度表示を複数年度完走の根拠としない。

提出前の機械的整形でannualNextRosters末尾の空行のみを削除。上表はレビュー時のhashであり、実行コードの変更はない。
