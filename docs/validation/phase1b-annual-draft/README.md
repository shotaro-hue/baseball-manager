# Phase 1-B 正式ドラフト・新人契約の年度統合

基点: 作業開始時の最新main `42e27c4e8b16e255515f760f50b9151b419f4a33`（#573）。専用ブランチ `feat/phase1b-annual-draft`。schemaVersion 1 / DB5 / annual一般公開OFF / legacy維持。Phase 1-Cの年度切替・実加入は実装しない。

## 実装前の接続と依存

| 工程 | 正本・生成/更新経路 | 保存先・次の利用先 |
|---|---|---|
| 閉幕・順位 | annualOpenOffseason。正式試合/PO/順位証跡 | cycle receipt / compensationStandings → 補償裁定・翌年度予算 |
| 引退・成長 | 既存retirement / yearEndGrowthの正式取引 | 現名簿・台帳・成長/要求年俸receipt → 更改・海外挑戦 |
| 新人供給・観測 | 旧legacyは更改前にinitDraftPool/ensureDraftEvaluation。native CPU整理には候補未接続 | 既存offseasonPlan.draftPool/draftEvaluation → 同年度CPU放出計画・FA補強・正式指名 |
| CPU更改・FA | #571までのprepare-cpu-contractsと37ターン市場 | 正式ledger / spending / acquisitions。未回答は金額留保、受諾済FAは加入待ち |
| FA補償 | #573の人/CPU判断・保護・金銭/人的精算 | 正式補償record / faPersonnelMoves。新人除外は既存の当該cohort判定を維持 |
| 会議 | 既存Draft UIのlocal state / draftViews、候補比較・評価・順位・継続・抽選機能 | 年度の正式barrierとの接続が不足。旧会議は保存済みCPU案・当選・観測を保持 |
| 新人契約 | #532の人間reserve/decline + AnnualRookieContracts | 冬のreservation。翌2/1、単年保証、支配下420/育成240以上。受諾/加入は春join-rookie |

ロードマップの1-A→1-Bをゲーム内の日付順へ読み替えない。候補は更改・市場の判断前に用意し、正式会議は既存の市場終了後へ接続。FA/人的加入待ちは指名の枠/予算に算入し、全補償未精算は春引き渡しを止める。

## 採用した実装

- native CPU整理は、同一candidate内で既存候補生成・観測を準備してから既存放出/更改計画へ渡す。人は契約画面から候補を先に確認できる。同年度の保存済み候補は再生成しない。
- 汎用annual投影が歴史的に作る未観測の `draftPool: []` は未準備と区別する。観測/ルール/会議を持つ空classは保持し、会議証跡があるのにpool自体が欠落した保存は再生成せず拒否する。
- 生成・名前・ID・抽選・拒否判定へ既存の乱数コンテキストを任意で渡せるようにし、annualのsaveId/epoch/year/操作scopeから再現する。legacyの乱数消費・生成分布は維持。
- annualDraftは操作の検証と会議の年度接続を担当。既存candidate比較/展望/結果/契約UI、draftReports、draftRulesの順位/CPU選択、draftContinuation、67目安/条件付き68〜70の編成評価を再利用する。通常のDraft UI・legacy即加入は変更しない。annualは先行加入しない。
- 正本は既存draftPool / draftEvaluation / draftViews.lottery / draftViews.draft / draftResult。取引receiptへ小さな論理checksumを付け、候補・観測・ルール・指名・抽選・完了の照合に使う。候補/予算/結果の第二台帳は作らない。checksumは認証機構ではなく、既存receipt履歴の保存拡張審査と併用する。
- 旧会議は明示再開操作をbarrierへ通す。announceの保存済みCPU案、pendingConflicts、resolvedPicks、表示済みlotteryResult、敗者、旧6巡、view内の観測/ポイントを引き継ぐ。保存済み当選を再抽選しない。
- 人間の指名・終了・委任・新人留保/辞退は明示操作のみ。抽選敗退は指名数を消費せず、指名時snapshotは落選しても保持。新会議は0〜10人。既存育成候補は区分を保持し、新育成ドラフト制度は追加しない。
- 指名の合算見積りは既存新人reservation・年度別floor・支出審査を共有。登録枠は正式inspectから切り出した同じ加入待ち込み判定を使う。CPUの旧wallet計算で既に留保済みのfloor/新人年俸を二重控除せず、実年俸の適格性は正式quoteへ委ねる。
- CPU新人は人間と共通の給与証跡確認・最低額補正を使用し、native reserve-rookieへ接続。不適格な給与・予算等は元の証跡を保持してdecline-rookieへ回し、主要理由をparent receiptへ保存する。子取引を単一公開revision/保存へ束ね、人間判断を代行しない。
- 全操作は既存commitEconomyOperationのsession/CAS/barrierへ通す。保存・React採用成功後に確定表示。失敗時の旧world/root保持、明示再試行、公開後の復旧、stale拒否を再利用する。
- 実データで全留保を毎回仮契約へ展開する性能問題を確認したため、正規化した不変proposalと不変ledgerの同一identityだけに有効な費用証明を操作内で共有する。変更ledger・可変入力・cold読込は再検証する。readonly指名quoteは正式審査と同じ関数を使い、最大64件の一時投影を共有する。所有者/区分変更、削除、重複ID、未保持の途中contextは全体審査へ戻す。永続台帳・独自予算計算・審査条件は追加しない。

## 再発防止・独立レビュー

別コンテキストのread-onlyレビューと、実装者の実データ検証で以下を再現・修正した。

| 問題 | 修正・回帰 |
|---|---|
| 旧announce/lotteryの形式差による再開停止・当選再抽選 | 明示resume adapter、既知当選とCPU案の引継ぎ |
| 支配下満員で育成候補も拒否 | annual限定で既存育成区分を通し、正式枠判定を維持 |
| CPU子処理がN+1 revisionで保存不能 | native child取引を単一revisionに束ねる実hook検証 |
| 給与矛盾コピーの上書き・無効給与によるCPU停止 | 人/CPU共通証跡checkと理由付き辞退、元給与保持 |
| floor420確保済み/remaining0でも420新人をCPUが見送る | heuristicの二重控除を避け、正式floor置換quoteへ接続 |
| 性能previewの更新contextに70人審査が欠落 | 本体と同じcapacity helper。更新contextを直接回帰 |
| raw FA加入待ちにはproposalがなく全指名が見送り | 検証済みinspectAnnualAcquisitions/inspectFaPersonnelMovesのsnapshotを共有。非空待ちの直接回帰 |
| 人の競合落選snapshot、旧viewの観測消失 | 指名時snapshotを先に保存、旧観測/ポイントを優先復元 |
| CPU操作で人の未確定契約確認を消去 | 確定した人間操作だけ確認入力をclear |
| 全world検証/全候補評価の無制限な繰返し | 操作内だけの検証/投影共有と有限の同一順位列。保存/確定の全検証は省略しない |
| 増分quoteの新規context・所有者/区分変更・重複ID | 共通subject検証と全体審査へのfallback、独立full oracle比較 |
| 旧後半戦saveのlottery欠落と保存投影の差 | confirmedPicksの欠落を既存投影と同じ空mapへ正規化 |
| 人間の留保後余力に正式スタッフ費が未反映 | UIもtoAnnualStateの正式spendingからquote、費用あり回帰 |

#573の教訓である合算審査、人間入力保持、失敗candidateの不採用、有限CPU回復を適用した。

## Phase 1-Cへの引き継ぎ

`annualRookieProgress(world)` は会議完了、人/CPU未判断、留保/受諾/辞退、区分、年俸/期間/効力日、加入待ちを照会する。予算影響は既存spending quote、枠は共通capacityで照会する。未判断があれば引き渡し操作は拒否し、操作理由を表示する。完了操作は `ready-for-spring` を保存するだけで、年度/年齢/成績/名簿を進めない。

春builderは旧cohortとholdのsignedSeasonを保全して既存 `join-rookie` へ渡すこと。world.yearだけ進めると `draftCapacityContext(plan, year)` は旧planを投影しなくなるため、単純な年数加算では加入できない。raw春stateのjoin規則は既存120件の回帰で維持した。新たな受諾時期や春ledger処理を導入せず、前年度に加入済みのpoolを再加入させないこと。春builderの実装は1-Cで行う。

## 検証と計測

最終件数・実データ結果・計測値・CIは [results.md](results.md) へ記録する。実機iPhone Safari、物理媒体の強制終了、長期運営、春builderは今回未検証/対象外。Node/fake-IDBの量・RSSを実iPhoneの物理容量/メモリとして扱わない。

PR #574の追加指摘（resumeの保存済み会議・年度工程、handoff迂回）の再現・共通審査調査・修正・旧保存互換性は [追加検証](resume-review.md) を参照。
