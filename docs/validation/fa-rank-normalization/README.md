# FA補償ランク正常化の検証

起点main `3ee2fdd5c86b23d6b11cd8cfdbdf0badaf178c6d`。#565マージ済み、着手時の未マージPRなし。
[仕様・一次情報・比較案](../../superpowers/specs/2026-11-29-fa-rank-normalization.md) / [実装計画](../../superpowers/plans/2026-11-29-fa-rank-normalization.md)。最終公開HEAD/必須CIの結果は提出PR本文が正本。

## 動作と互換
以前は同額年俸がA/B・B/C境界をまたぐとFA宣言、ひいてはCPU全11球団の契約整理を拒否していた。新宣言は台帳の締め年度11/30の年額を降順、累積登録日数を昇順、生年月日を降順、完全同条件は安定IDで確定する。日数は既存eligibilityの145日相当（旧資料は既存推計）であり、公式実測と偽らない。外国人枠免除の外国人選手も新方式の対象から除外する。

`ruleVersion:2`の任意context内に日数/生年月日を追加するだけで、schemaVersion1/DB5、公開OFFは維持。旧context/宣言/市場/補償債務/receiptは再計算・書換えない。同じ年度に新旧contextを併存できる。未来年も当年の不変宣言/退団証跡で矛盾を拒否する。正式契約台帳の金額・雇用・支出は変更しない。legacyの宣言経路や乱数設定は変更しない。

旧fixture二つは変更前mainの`faWinter`と実reducerで生成した。`legacyFaRankWorld.json`はid2/3の年俸を同額にしてid0/10を旧方式で宣言。`legacyExemptFaRankWorld.json`は球団0をid0一名に縮めforeignQuotaStatus:exemptを付けて旧A宣言。初回の旧証跡・旧A債務を新版で受諾/補償した後も保持する。

## 回帰と独立レビュー
- 変更前実装で新回帰19件のREDを確認（境界・順序・保存・CPU等）。旧境界拒否2件は同じ入力での成功回帰へ更新し、元の拒否/原子性保証は必要情報欠落・後半CPU球団の欠損で維持した。
- 関連14ファイル227件GREEN。FA通常、A/B・B/C、3人以上/同ランク、型混在ID、名簿/台帳/宣言順、複数年/育成/外国人、旧移行、cold検証、正式市場・契約・補償接続、CPU11球団、保存失敗/retry/replay、改ざん/重複ID/金額異常を含む。
- `tests/fa-declaration-commit.test.js`はinline/external rootの同額宣言、保存失敗時の根・world不変、cold reload→retry→二人目宣言→cold replayを検証（既存8件+追加2件）。
- 独立レビュアーが`1675c64a`を別コンテキストで検査し、P1枠免除外国人、P2過年度日数/生年月日の矛盾、P2資料欠落からの既定値生成を再現。作者側でもREDを確認し、正常例との対で修正、上記227件GREEN。レビューは初期差分に対するもので、指摘修正後の検証は作者による回帰実行。既知の対象内重大指摘は未修正で残していない。

## 実12球団と性能
実データ入口はcreateInitialTeams→既存閉幕/予算/open/引退/成長→CPU posting→useGameState/useOffseasonのCPU契約整理→保存/再読込。実データの保存入力1,006人（自球団76人）、CPU930 rows（819更改/34継続/75満了/2国内FA）、自球団・契約/名簿/予算/市場/履歴を照合した。ローカル既存hook7件成功、本体30.118秒（既存60秒以内）。計測用のelapsedは27.815秒（Vitestのassertion/runner全体とは測定範囲が異なる）。これは初回レビュー前の新方式による実行で、最終修正後は同じ実データをreducer性能比較と必須CIの既存hookで再検証する。

再現:
```sh
CPU_VALIDATION_DIR=/tmp/fa-real npx vitest run src/hooks/useOffseason.cpuContracts.test.js
npx vite-node docs/validation/fa-rank-normalization/benchmark.js /tmp/fa-real/source.json
```
同一source.jsonを変更前mainと最終修正後のそれぞれで3回、reducerとJSON復元後のvalidateEconomySaveを計測する。出力SHAが各実装内で一致することも確認する。新snapshotと枠免除分類は意図的に変わるため、変更前後のworld全体SHA一致は要求しない。生データ15MBを保存fixtureへ追加しない。測定結果は同ディレクトリのperformance.jsonへ記録する。時間上限/retry/CI並列数・既存テスト対象の変更なし。

## 限界と次工程
実iPhone Safariは未実施。自動WebKitを実機検証とみなさない。2026年10月の制度改定全体（人的補償撤廃/ドラフト権、新たな年度別条件）やfaProtectionの枠免除外国人適格性は既存の別課題。今回のFA順位修正と混在させず、年度別policyと旧債務/保護名簿の保持を設計する。

次は既存plannerと評価を再利用するCPU補強需要・候補評価。その後に契約提示/競争/成立、既存FA補償への接続、オフ完了、翌春/通常annual Worker、複数年保存/校正/実機検証。CPU市場獲得や年度完走は未完成。本PRは次工程の前提整備であり、マージ/自動マージしない。

逐次・同一入力3回の中央値: reducer 12.110秒→11.911秒（-1.6%）、cold保存検証 0.585秒→0.570秒（-2.5%）。少数回のローカル比較で速度改善の確証とは扱わないが、著しい遅延は観測しなかった。各実装内のworld SHAは3回一致。
