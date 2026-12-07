# PR #575 — 旧年度球歴レビュー修正（2026-12-07）

開始時main `93deac69edc35c553863d3c930f56d56b6ab05dd`、PR HEAD `88f2b5432a885e95e0c56090d38562493f1ad739`。指定ブランチを再利用。AGENTS / CONTRIBUTING / ROADMAP / SPEC、annual-played設計と既存テスト・保存経路を確認した。Phase 1-Cのみ、マージ・自動マージなし。

## 再現と原因

元HEADの別worktreeに同じ追加fixture/テストを渡して実行し、20件中7件の失敗を確認した（エンジン5、Hook2）。正常な他球団移籍・未契約・新人等は同じテスト内で成功。最終候補では未知所属・新外国人加入・archive markerありの正常例も追加した。

1. `declare-fa` / `enter-market` → `offer-fa` / `accept-fa` → 必要時正式補償精算 → `reduceSpringTransitionRequest` で再現。同球団FA再契約、満了自由契約の再契約、残契約ありの戦力外再契約で旧年の公式戦20 PA/5 H、postseason 4 PA/2 Hが球歴へ入らずresetされた。旧名簿から除かれた選手がoldOwnersに存在せず、共通legacy helperは同球団復帰を『名簿で後で保存』としてスキップするため。
2. `join-fa` が `ikuseiYears` を0へ戻した後に年次計算するため、育成2年の満了→再契約が翌春1年へ戻った。旧在籍に基づく3年を期待する回帰で確認。
3. 継続選手に同年度球歴が既に存在しarchive markerがない場合、既存appendがrecent rowを置換してもsummaryは再加算する。保存済み5 Hが10 Hになる回帰を確認。最終テストでは保存済みentryと異なるlive statsも渡し、保存済み行の非上書きも検証。

## 修正と保護

春builderでjoin/未来契約投影前の選手をMapへ保持。旧名簿、当年の正式退団/FA宣言（優先）、人的補償のfromTeamを参照し、既存旧市場のorigin観測も保持する。翌年の雇用先を旧所属に使わない。未知所属は既存どおり未知のまま球歴に残す。未契約年を在籍としない。

旧所属を確定した選手は既存makeCareerEntry / appendCareerEntryToPlayerで保存し、同じキーのrecent/legacy entryまたは既存archive markerがある場合は再加算・patch出力をしない。球歴patchは既存commitEconomyCandidateの同一年度保存へ渡す。IDB全履歴の選手別再読込は追加していない。記録走査は年次1回、compact確認は各選手の保持済み配列だけ。

年数は加入前snapshotの区分・serviceYears / ikuseiYearsを使う。契約・予算・財務正本、CAS/revision/session/barrier、receipt、旧ドラフト/財務/成績/日程proof、schema1/DB5、legacy helperそのもの、一般annual公開OFFは変更しない。CI設定・timeout・retry変更、既存テスト削除/緩和/skip追加なし。

## 回帰・独立レビュー

- `annualSpring.careers.test.js`: 同球団/他球団FA、満了/残契約戦力外の再契約、当年未契約、2回の正式春移行を跨ぐ未契約/後年加入、保存済み球歴/marker、育成年数、未知所属、新人、新外国人供給/加入。2年目の合成カレンダー・承認policyはfixtureで準備し、退団/加入/引渡し/年度更新は正式APIを使用。複数年実プレイの受入検証とは区別する。
- 既存人的補償テストを強化し旧球団の公式戦/postseason・summary・patchが一致することを確認。正式更改の翌年区分変更はAPIが拒否することを確認（推測に基づく追加実装なし）。
- Hook追加2件: FA/満了再契約についてquota失敗で旧root/旧snapshot/成績を維持、再試行、publish後ack中断→recover、IDB/compact/summary、cold再開、replay時root/財務/球歴不変。
- 関連9ファイル284件成功、保存・移行・球歴関連7ファイル123件成功（9件重複）。その後の最終春3ファイル32件成功。全件build/unit/E2Eの最終HEAD結果はPR Checksと本文に記録。
- 別コンテキストread-onlyレビューを実施。最終追加エンジン+Hook 23/23を独立実行、FAの別process再開も独立再実行。具体的な提案（残契約戦力外、既存全IDB entry保全）を追加し、追認で未解消の確定P0〜P2なし。実データ計測とCIの判定は実測結果に基づく。

## 再現コマンド・証跡

```sh
npx vitest run src/engine/__tests__/annualSpring.careers.test.js src/engine/__tests__/annualSpring.test.js src/hooks/useOffseason.annualSpring.test.js --maxWorkers=2 --minWorkers=2
NODE_ENV=production node scripts/validate-phase1c-careers.mjs /tmp/phase1c-review-career-cold
for scenario in fa release release-development dismissal; do
  NODE_ENV=production node scripts/resume-phase1c.mjs /tmp/phase1c-review-career-cold/$scenario
done
node scripts/validate-annual-played.mjs --out /tmp/phase1c-review-real --seed 20261129 --stop-after market-turn-37
NODE_ENV=production node scripts/validate-phase1c.mjs /tmp/phase1c-review-real/20261129.checkpoint.json /tmp/phase1c-review-spring
NODE_ENV=production node scripts/resume-phase1c.mjs /tmp/phase1c-review-spring
node scripts/compare-phase1c.mjs /tmp/phase1c-review-spring
```

合成4ケースは各々正式保存後のexact root+全IDBを別processへ復元し、全world・全球歴一致、選手別compact/通算/所属、replay不変を確認。対象選手はすべて2026年旧所属0で一度だけ保存し、5 H/20 PA、postseason 2 H/4 PAを保持。育成はservice8/ikusei3、その他はservice9/ikusei0。元fixtureの未初期化資格は最初のloadGameで通常移行し、その後の正式春保存を比較する。

大型rawはこのCloudタスクの一時ディスク存続期間のみ保持する。元チェックポイント・旧証跡は削除しない。今回のrawは `/tmp/phase1c-review-real`、`/tmp/phase1c-review-spring`、`/tmp/phase1c-review-career-cold`。取得・再生成は上記CLI。Gitには要約・小型結果だけを保存する。

実iPhone Safari、実端末メモリ/強制終了/物理容量、複数年連続実運営は未検証。自動WebKitで代替したとは扱わない。通常annual単日/Worker・翌年度初戦は1-D/1-Fへ残し、一般公開OFF・開発者本人によるマージ判断を維持する。

同条件の修正前計測は元HEADのworktreeで、修正後と同じready入力を使う（node_modulesは同じlockfile、Node/2CPU/8GBも共通）。入力生成の負荷と計測負荷は重ねない。

```sh
# 元HEADのworktreeで実行
NODE_ENV=production node scripts/validate-phase1c.mjs /tmp/phase1c-review-spring/ready.checkpoint.json /tmp/phase1c-review-baseline-run
# 修正ブランチで実行
NODE_ENV=production node scripts/validate-phase1c.mjs /tmp/phase1c-review-spring/ready.checkpoint.json /tmp/phase1c-review-final
NODE_ENV=production node scripts/resume-phase1c.mjs /tmp/phase1c-review-final
node scripts/compare-phase1c.mjs /tmp/phase1c-review-final
```

paired計測rawは `/tmp/phase1c-review-baseline-run` と `/tmp/phase1c-review-final` に同じ一時ディスク存続期間で保持する。合成ケースの小型結果は [career-cold-results.json](career-cold-results.json)。

## 実データ選手別照合

seed20261129を公式戦858試合・二軍143round・市場37から再生成し、同じCLI限定GM方針でreadyへ進めた。加入は新人100/市場4、894→998人、旧契約1,918件全文不変・100新人契約追加、承認/余力予算、旧cohort、12球団旧収支、日程・二軍archiveも一致。

`compare-phase1c` は旧名簿・市場・加入待ち・人的記録の1,032人を個別照合した。739人について旧年の公式戦・postseason entry、compact、全summary項目、在籍年数が一致。既存3,736件のIDB球歴は全entry全文一致で保全。新人100人は旧年球歴なし。別processでexact root/全IDBを復元し、全world・全球歴と1,141人の所属/compact/summaryが一致、replayは無変更。[比較結果](career-real-comparison.json)。全1,032人の旧成績と保存entryはraw `player-careers.json` に保持する。

市場加入の自然発生は全て他球団への自由契約移籍であり、FA宣言・同球団再契約・人的補償は今回seedでは自然発生していない（正式API合成と区別）。[4選手の照合](career-real-players.json): `areqj25`は旧球団1→翌球団4で22 PA/3 H、`wo0tqk9`は3→4で24 PA/4 H、`d0i3oad`は7→2で246 PA/63 Hを旧所属で各一度保存。`5nvg8w2`は旧球団10→11で、旧一軍名簿（faOriginRoster=active）にいた当年成績0の選手。既存の参加者仕様に従い旧球団の実測0 entryを一度保存し、既存通算43 Hを維持する。

## 性能（同一ready・2組）

Node v24.22.3、2CPU/8GB、production、fake-indexeddb、圧縮省略。同一入力hash `71a22cca5abe40cf3137166e1aae417ae8c67ec27bd1cbebfef3e1ed89e367eb`。旧→新、続いて新→旧の順で計測し、全件テストや入力生成を同時実行していない。[全計測値・source hash](career-performance.json)。

| 計測 | 旧HEAD | 修正後 |
|---|---:|---:|
| 年度移行 total（1組目） | 31.716秒 | 35.453秒 |
| 正式commit（1組目） | 33.082秒 | 36.037秒 |
| 年度移行 total（逆順2組目） | 34.168秒 | 34.262秒 |
| 正式commit（逆順2組目） | 32.792秒 | 35.104秒 |
| 年次更新（1組目 / 2組目） | 126.45 / 158.49ms | 148.00 / 158.51ms |
| 最大RSS（1組目 / 2組目） | 2,083,266,560 / 2,046,713,856 B | 2,040,967,168 / 2,068,844,544 B |
| IDB論理JSON（両組共通） | 92,015,926 B | 92,012,614 B |
| 翌春root本文 | 27,606,611 B | 27,603,575 B |

1組目はtotal約11.8%、commit約8.9%長い。逆順ではtotal約0.3%、commit約7.0%長い。変更していない加入処理・ready-import・commitにも差があり、2組のみで時間差の因果や性能同等を断定しない。旧記録の走査は一回、保持済みcompact/legacy配列の重複確認のみで、選手ごとの全IDB再走査は追加していない。年次部分は最大約159ms、RSS/保存量に大きな増加は観測しなかった。正確性を優先した修正として扱い、commit時間の差はこの測定の限界とともに残す。

過去報告の26.471秒/24.176秒に対し今回の旧HEADも31.716〜34.168秒/32.792〜33.082秒であり、過去値だけを修正の増分としない。初回の実データ全準備runは多数の保存世代を保持するため、pairedのfresh ready importとIDB総量/RSSを単純比較しない。逆順rawは `/tmp/phase1c-review-fixed-repeat` と `/tmp/phase1c-review-baseline-repeat`（同じ一時ディスク保持条件）。同じCLIの出力先を変えて再現できる。

修正後の最終fresh importについても別process再開・全選手比較が成功し、初回実データのcomparison.jsonと全文一致した。追加のデータ保全方針変更や保存schema変更なし。最終HEAD・必須14 CI・マージ推奨の確定結果は、結果の自己参照commitを増やさず[PR #575](https://github.com/shotaro-hue/baseball-manager/pull/575)の本文とChecksに記録する。
