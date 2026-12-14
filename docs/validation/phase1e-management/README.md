# Phase 1-E 経営・正式財務統合（作業中）

基準: main `bbc40c14a9b23989adb04a2226236d61db7a7fff`、PR #580マージ済み。専用branch `feat/phase1e-management-economy`。一般annual公開OFF・schemaVersion 1 / DB5を維持する。

## 重要な未確定仕様

ユーザーへの確認を送付済み。回答前にコーチの価格・更新ルールを確定しない。

1. [GM-01設計§9.1](../../superpowers/specs/2026-10-26-club-management-gameplay-design.md)の800/1200/1800/3000万円は明示的に「暫定」、旧Task 8もTask 11まで価格policyを候補扱いとしている。現行採用費は36000/84000/180000/360000万円。今回正式採用する年額の判断が必要。
2. 1年度契約の継続を明示更新とするか、自動更新（正式予算審査必須）とするか。原則オフ〜開幕前・公式戦中の変更不可、年度末成長保存前の翌年度変更不可は既存設計を継承する。

このDraftはPhase 1-E全体の完了を主張しない。コーチの採用/解雇/継続/効果とCPU・正式年度境界の受入は回答後に継続する。

## 現行実装との照合

| 責務 | 既存実装 / 今回の判断 |
|---|---|
| 正式支出 | `annualSpending`は選手給与・保証・留保・未更改計画・最低編成費・staffContracts・oneOffCostsを集計済み。新たな財務正本は不要 |
| コーチ | `useGameState.hireCoach/fireCoach`は旧budget直接操作、grade違い同職種を許容。`staffContracts`は正本に存在するが操作未接続。Task 8の課題が残存 |
| コーチ効果 | `annualYearEndGrowth`はopen時の旧年度観測を保持。`regularGameUpdates`の守備回復と`simulation`の戦術はteams.coachesを使用。正式年度selectorへの接続が必要。成長式は変更しない |
| CPUスタッフ | 新規チーム生成のcoachesは空。現行CPUに新規採用戦略は見当たらず、勝手に新戦略を追加しない |
| 球場 | `stadiumUpgradeCosts`が新旧価格を所有、`clubFinance`が動員/価格/飲食/物販効果を所有。価格・収益式を維持 |
| 年度切替 | `annualOpenOffseason`→期末判断→成長→正式オフ/予算→ドラフト→`annualSpring`の順を維持。春は球場を保持・収支レジャーをリセット |
| 保存 | 共通`commitEconomyOperation`→`commitEconomyCandidate`→CAS→保存後採用/復旧を再利用。独自永続財布や独自保存処理を追加しない |
| 旧セーブ | legacyの採用額・coaches・経路は保持。旧重複や未記録給与の補正/削除、移行強制を行わない |

## 今回実装済みの球場経路

既存の「経営→財務→球場投資→確認→確定」から、選手契約等を含む正式見積を審査する。現年度/オフの予算年度へoneOffCostsを1件追加し、同じ候補でLvを1段階上げる。team.budgetは正式残枠の投影であり、現金収支へは加算/控除しない。チケット/動員等は既存のレベル参照をそのまま使用する。

transaction履歴へ操作・費用年度・購入時priceBookを保持し、冷読込で支出/レベルの両方向を照合する。保存失敗時はlive worldを採用せず、再試行可能。再送は同一receiptを返す。新規操作の古いrevision/session、不正レベル、最高レベル、正式予算不足を拒否する。既存の旧annual一時支出へ新proofを遡及強制しない。

財務画面へ正式な年度別支出（承認枠、給与/保証、留保/編成計画、コーチ、投資等、残枠）を表示する。投資の保存中/失敗/状態変更を既存操作付近へ表示する。

## 独立レビュー

別コンテキストで現行差分・実データ入口・正式保存経路を照合。以下の2件を再現し修正後に独立確認した。

- P1: 保存rootキャッシュは世代形式でteamsを省略する。完全worldを前提にした新比較は2回目の保存を失敗させた。独立した`economySaveMetadata.stadiumLevels`を利用する形へ修正。実データmyId=1の保存→再保存→正式CAS→冷読込→再保存を独立実行。
- P2: 過去の投資額を現在のclubFinance有無で解釈すると旧annualの翌春移行で価格が変わり拒否する。receiptに購入時priceBookを保持し、不変価格定義で検査。旧モデル投資→新財務初期化で修正前拒否/修正後成功を確認。

現段階の球場差分に追加の確定P0〜P2はなし。最終HEAD・コーチ・正式実データ年度通過・全CIの独立レビューとは区別する。

## 検証（途中結果）

- `npm run build`: 成功（既存chunk警告あり）。後続の最終CIがHEAD正本。
- `annualSpending.test.js`55件、`contractEconomy.test.js`79件、`FinanceActions.test.js`11件と球場7件: 計152件成功。
- 球場8件、FinanceActions11件、実データHook/CAS4件: 計23件成功。Hookは実名簿seed20261129・myId=1、保存/二重操作/残枠/冷読込/再保存/書込失敗/再試行/ack復旧/旧callbackを確認。Node/react-test-renderer/fake-indexeddbでありブラウザ操作と区別。
- 球場9件、既存spring9件、clubFinance36件、通常試合財務11件: 計65件成功。springは既存境界fixtureによる正式reducer・再試行であり、実データ年度完走の代替ではない。
- 新規実データE2Eは3幅の既存画面操作・確認取消・書込失敗・元状態保持・再試行・Enter確定・保存/再開・横溢れ・pageerrorを対象。初回は360成功、390/1440は5秒の新規assert待ち中にCAS処理中で失敗。新規ケースに既存annual同様の30秒の保存完了待ちを設定して再検証し、Chromiumの3幅すべて成功（約1分42秒）。既存テスト/CI上限/リトライは変更しない。
- 実iPhone未検証。WebKitはCIへ登録し、実機と区別する。

## 残工程と次工程

Phase 1-E: コーチ年額/更新方式の決定、正式hire/fire/renew、当年確定債務と非更新年0、正式年度効果、CPU/旧移行、実データ年度境界、最終独立レビュー/必須CIが残る。

Phase 1-D: 戦術/全委任の全面接続、人向けCPU新規提案は本件対象外。PS延期上限時の新決着規則も追加しない。#580の全年度・特殊日程受入は無根拠に全面再実行しない。

Phase 1-F: 1-E完了後、正式annualの年間通し・保存復元・性能/実機を既存ROADMAPの受入条件で確認する。一般公開は別途開発者承認までOFFを維持する。

変更前mainと同じseed20261129/myId=1の財務画面を3幅で撮影。`screenshots/main-finance-*.png`と`finance-before-*.png`が同一データでのUI変更前後、`finance-after-*.png`が投資保存後。正式表はDataTableFrame内で局所スクロールし、ページ横溢れはなし。実iPhoneや全キーボード巡回を実施扱いにしない。

## 追加UI・性能観測

- 3幅の最終球場E2Eは3件成功（約1分30秒）。新年度表の金額折返しを画像で確認したため、既存DataTableFrameの局所スクロールへ修正。360/390はフォーカス・右移動・残枠列までの横スクロールを追加確認し、本文横溢れなし。最終画像を差し替えた。
- `node scripts/benchmark-phase1e.mjs /tmp/baseball-manager-before /tmp/phase1e-2307.json`。baselineはmain bbc40c14の独立checkout、入力は`node scripts/phase1e-fixtures.mjs /tmp/phase1e-2307.json`で生成可能。seed20261129/myId=1、同じ投資後world、各1warmup+3sample・交互順。
- Nodeの保存用world検証時間はmain 86.52 / 106.25 / 79.22ms（中央値86.52）、変更後74.92 / 206.84 / 62.33ms（中央値74.92）。投資候補の準備266.38 / 242.99 / 268.04ms（中央値266.38）。両SSR contextを含むmaxRSS 459712KiB。少数sampleで揺らぎがあるため性能改善とは判定しない。CAS/IndexedDB書込・ブラウザ応答・実iPhoneの測定ではない。通常試合に新しいシミュレーション計算やCASを追加していない。
