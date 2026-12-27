# #589後の限定試作 — Worker往復だけの過年度履歴縮小

**判断：製品採用を見送る。** 長寿命ownerへの移行はせず、過年度詳細をWorker往復から外す案を限定試作した。通信量の改善に対して、通常試合の計算開始から正式commit/save/readback/adoptまでを含む時間は安定して短縮しなかった。以下のパッチは検証証跡であり、適用しない。製品のsrc、保存形式、schema1/DB5、CAS、テスト・CI、一般annual公開OFFは維持する。

## 対象と設計

- #589マージ後main `b138c30ff10fc34f00af64cf8b7dc87c6438d90c` を基準に、内部annualの通常試合Workerの送受信境界だけを対象にした。過年度日程・要約・未知フィールドは保持し、既知の詳細（log、inningSummary、oppTeam、myTeamResultsMap）を除外。操作単位の独立copyを使い、返却検査と打球証跡seal後、完全な過年度履歴を戻して従来のvalidator/commitへ渡す。汎用owner、参照保存、UI遅延読込は導入しない。
- 以前のCI847 artifactを回収し、ZIP/fixture SHA256が既存記録と一致した。実入力は1年目142試合後・最終公式戦前。過年度0の実入力と、既存helperで作成した同じ過年度記録を5年度に繰り返した合成負荷で**1試合**を進行。実3年profile（2028年・25試合の計測元）は未回収であり、実5年プレイや25試合の代替ではない。
- 別checkout・独立Node processでbaseline/試作を比較。実Worker handler（structuredCloneによるmessage shim）、正式候補検査、実saveload/commit/CAS、fake-IDB、同期adoption bindings、打球flush呼び出しを使用。開始前のfixture load・保存と終了後のfingerprint・cold load・GC・JSON byte計算は計時外。native Worker転送、React描画/採用待ち、実IDB、iPhone、連続運営の計測ではない。flushの戻り値okを独立assertしていないので、全打球archive flush成功の新たな受入証拠とは扱わない。

## 結果

| 5年度合成・3組、中央値 | baseline | 試作 |
|---|---:|---:|
| START JSON byte | 47,487,804 | 30,422,259 |
| DONE JSON byte | 47,603,223 | 30,537,678 |
| 全時間（秒） | 22.54 | 22.54 |
| 全時間・範囲（秒） | 18.57–25.26 | 21.41–27.59 |

各組の全時間は18.57→22.54、22.54→27.59、25.26→21.41秒。2組で長く、1組で短い。5年度の送信量は35.9%減、返却量は35.8%減。ただし実IPC byteではなくJSON表現量。試作固有のcopy・復元・比較費用と測定環境の揺れも含むため、通信削減をゲーム体感の短縮率とみなさない。commitは従来経路で、少数標本からそれ自体の因果的な回帰も断定しない。

過年度0の対照1組は17.45→20.93秒、送受信量不変。単組であり回帰率を確定しない。全8標本は各年度負荷内で開始worldと終了world fingerprint（577 component）、過年度archive hashが一致。各標本のstrict cold load後のfingerprintも一致した。全標本・各区間時間/最大RSS/保持heap、hash、試作パッチの識別は [worker-only-results.json](./worker-only-results.json)。

## テスト・レビュー

試作の以下6ファイル108テストが通過。既存テストの削除・緩和なし。実Worker handlerの結果一致、改変拒否、seal待ちのnested変更、dirty base flush、保存/cold再開、保存失敗およびack回復を含む。

```sh
npx vitest run src/workers/__tests__/annualWorkerHistory.test.js \
  src/workers/__tests__/seasonBatchWorker.protocol.test.js \
  src/hooks/useSeasonFlow.protocol.test.js \
  src/hooks/useGameState.annualGames.test.js \
  src/engine/__tests__/annualDepartureCalendar.test.js \
  src/engine/__tests__/annualGameProgress.test.js
```

独立レビューでP0/P1は指摘されなかった。P2は試作のregular候補検査が非空baseだけを比較し、空baseへのarchive注入が検出されない点。再採用するなら空・欠落を含めて対称比較し、正常・改変拒否をテストして再計測する。既存commit側のvalidator以降の非同期処理中のraw nested変更に関する残リスクもあり、今回の試作を全競合防止とは扱わない。採用見送りのため試作のP2を製品へ持ち込まず、パッチにも修正を混ぜず計測時の差分を保存する。既存CI/実機/実3年・5年・10年の受入済みとはしない。

## 再現・次工程

[worker-only-experiment.patch](./worker-only-experiment.patch) は計測に使用した正確なsrc差分、[worker-only.mjs](./worker-only.mjs) は診断。最新mainに直接適用しない。CI847 artifactの回収手順は[既存記録](./README.md)と同じ。raw ZIP、final.json、8標本、テストログは作業ディスク `/workspace/scratch/9f373f268a71/evidence590/` に保持（ディスク存続中のみ）。Gitには集計・全標本・hash・再現手順を保持する。

```sh
# 依存導入済みの本repoを現在地とする。試作専用checkoutにだけ適用。
git worktree add --detach ../worker-flat b138c30ff10fc34f00af64cf8b7dc87c6438d90c
git worktree add --detach ../worker-trial b138c30ff10fc34f00af64cf8b7dc87c6438d90c
git -C ../worker-trial apply "$PWD/docs/validation/long-term-data-boundaries/worker-only-experiment.patch"
ln -s "$PWD/node_modules" ../worker-flat/node_modules
ln -s "$PWD/node_modules" ../worker-trial/node_modules
NODE_ENV=production node --expose-gc docs/validation/long-term-data-boundaries/worker-only.mjs \
  ../worker-flat /path/to/final.json flat.json flat 5
NODE_ENV=production node --expose-gc docs/validation/long-term-data-boundaries/worker-only.mjs \
  ../worker-trial /path/to/final.json trial.json worker-only 5
# 5年度は3組、順序を交互に反転。0年度は各1回。
```

**次の優先対象：** 既存実3年の台帳・取引件数や#585/#586の既存最適化を再利用し、無上限で増える確定契約・取引・関連証拠について、まず通常処理で残る実負荷と依存の参照閉包を確認する。既存の全件処理が高コストという新たな根拠がある対象だけを選び、必要な現役/将来債務・未解決留保・ID/receipt検証を残した単一の変更案と撤退条件を定める。単純な終了年度フィルタ、汎用owner、新保存形式、実5/10年再運営には先行着手しない。実測で優先度が低い場合は性能試作を打ち切り、年度進行・長期受入に戻る。
