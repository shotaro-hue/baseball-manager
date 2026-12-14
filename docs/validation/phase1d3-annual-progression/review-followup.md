# PR #580 — B〜D追加検証

> 本文は2026-12-09〜10の記録。2026-12-13にA仕様が承認され、[A/E最終対応](./final-followup.md)に実装・健全な翌年初戦の受入結果を記録した。B〜Dの確認済み判断を変更するものではない。

比較元は `a3b91bf72b437af831996be5b19f18019c1bdde8`。mainは `667290f53a9f8e06a488c66777827eb45aa56783`。2026-12-09にユーザーが課題Aを「仕様は保留し、B〜Dのみ進める」と回答したため、通常公式戦の不成立結果は追加しない。安全停止とDraftを維持する。

## 調査と修正

- **B:** `playoffTeam`の固定情報は球団ID/リーグ/最終勝敗等で、選手名簿は含まれない。実名簿の引退・成長・選手移動・CPU契約整理で1,047→1,032→982人に変化しても、正式保存とcold load後のPS計画・日本一履歴の一致を確認した。この時点で懸念された誤拒否は再現せず、保存構造やPS再構築の製品コードは変更しない。全オフ・翌春までの実行結果はPR本文へ記録する。
- **C:** 両リーグの連続延期、単日/まとめ/cold再開、CS初段→final→日本シリーズの依存、11/30→12/1の拒否を追加検証。既存の暦上限は維持し、拒否理由を「12/1以降のPS開催・延期は未対応、編成確認、進行未確定・正式セーブ保持」と明記する。新たな12月PS・PS不戦勝制度は導入しない。回復しても開催できない場合は停止する。
- 極大delayDaysは従来もyear=10000の年月日審査で有限拒否されるが、約291万回の不要な同期ループを先行した（独立Node測定259ms）。無限停止の再現とは扱わない。同年度11月末までという既存境界を必ず越えるoffset（366日超/合計の安全整数超過）をループ前に拒否し、正常な許容日程を変えない。
- **D:** 手動編成の先発未登録＋無関係な二軍負傷、正常準備後のsimulator内RosterValidationErrorの2例で誤延期をRED再現。実試合と同じ合法修復・prepareを再利用し、判定コピーの負傷回復だけで両球団が成立する時に限り延期する。現在の編成が正常ならsimulator例外を再送出する。人/CPU/双方の恒常的な投手不足は休養可能と判定しない。
- 実画面でWorkerの編成不能理由が共通catchにより失われ「保存失敗」になることもRED再現した。annual試合のcalculate例外だけを既存のreducer不受理へ戻し、書込前の拒否を保存失敗と混同しない。PS画面に理由と既存の「編成を見直す」を残す。書込失敗・publish後の復旧経路は変更しない。
- **Bの追加画面確認:** PS出場105人の元成績を2027年の正式cold loadで照合した。104人は2026年のcareer generation、ポスティング退団の1人は既存の球団historyに同じ成績を保持する。在籍/FAに残る選手をhistoryで代替せず、所属球団・退団年・PS全compact項目を厳密照合した。履歴喪失ではなかったため保存構造は追加しない。一方、OB画面が退団時snapshotを現在年で成績表へ渡す既存P2を再現した。2026年退団・2027年表示ではPS行が2027年へ誤帰属し、2026年球歴が既にある場合は重複行/通算となる。表示だけ退団年を使用し、年が未設定/不正な旧データの従来fallbackは維持する。

判定コピーは採用しない。実データの負傷回復は既存の日付単位の処理だけが行い、選手・能力・契約・金銭を補填しない。schemaVersion 1 / DB5、公開OFF、旧dated/undated PS・legacy、Worker候補計算/CAS/+1revision/保存後採用/ack/recover/履歴chunkを維持する。

12月を要する長期離脱では、利用可能な選手の合法な登録・守備・先発を見直し、それでも開催できなければ停止する。12月PSと12/1固定オフ市場開始の制度調整は未承認であり、日付だけずらして回避しない。

## 再現と責務

```sh
npx vitest run src/engine/__tests__/annualPostseasonProgress.test.js src/engine/__tests__/postseasonCalendar.test.js src/hooks/useGameState.annualPostseason.test.js src/engine/__tests__/annualUnavailableBoundary.test.js --maxWorkers=1 --minWorkers=1
npx vitest run src/components/playoffFlow.test.js src/engine/__tests__/playoff.test.js src/hooks/useSeasonFlow.protocol.test.js --maxWorkers=1 --minWorkers=1
NODE_ENV=production node --max-old-space-size=6144 scripts/validate-phase1d3.mjs /tmp/phase1d3-review-lifecycle --lifecycle
# 長時間検証は第4ターンなどで区切り、正式root/全IDBをlosslessに別processへ復元できる。
PHASE1D3_STOP_AFTER=market-turn-4 NODE_ENV=production node scripts/validate-phase1d3.mjs /tmp/phase1d3-review-lifecycle --lifecycle
PHASE1D3_RESUME_STORAGE=/tmp/phase1d3-review-lifecycle/checkpoint.bin NODE_ENV=production node scripts/validate-phase1d3.mjs /tmp/phase1d3-review-lifecycle --lifecycle
PHASE1D3_FIXTURES=/tmp/phase1d3-fixtures npm run test:e2e -- annual-formal-progression.spec.js --workers=1 --retries=0
```

`--lifecycle`は実名簿の全143round・PS・正式オフ開始に続き、既存reducerで引退/成長/ポスティング/CPU整理/37市場ターン/ドラフト/新人判断/翌春/新年度開始を実行する。各操作を既存CASで正式保存し、cold load後に確定PS計画と日本一履歴を照合して次の正式操作へ進む。raw年間CLIや名簿の直接補正による代替ではない。

翌春で新規加入した新人102人には、既存save writerが未設定の球歴を空配列/空集計へ正規化する。初回CLIの生オブジェクト比較はこの表現差だけで停止した。比較は新規加入IDかつ球歴4項目が全未設定の場合だけこの空正規形を使用し、既存選手・設定済み球歴・他の能力/成績/契約の厳密比較は維持する。FA一覧も比較し、春candidateの全careerEntriesは保存済みcareer generationから独立照合する。製品の保存処理は変更しない。

人間の引退accept・申請reject・未更改契約の満了・自動指名・受入可能な新人だけ予約する方針は検証専用。通常プレイヤーへ強制しない。人間更改を行わない方針の翌年度少人数編成からの開幕受入、複数年度バランス、実iPhoneは対象外。

## 証拠と限界

- DのRED2件→修正後11件成功。C追加を含むPS/暦/Hook保存失敗と復旧/A安全停止37件成功。追加の恒常不足3件と旧PS/画面/Worker境界61件も成功。日本シリーズ第8戦・双方負傷・cold再開の既存回帰を保持する。
- 計算停止理由のHook RED2件を追加し、修正後Hook/暦26件成功。Chromium390pxで休養保存→cold load→次の休養の日付回復1回、編成不能拒否→正本不変→cold loadを確認。検証用負傷/登録不備を実名簿PSセーブに注入する異常系であり、通常名簿の受入と区別する。
- OBの実部品回帰はRED2件/旧fallback成功3件→修正後5件成功。保存済み当年球歴あり/なしを両方確認し、既存CareerTableの投球/打撃両表を使用する。Chromiumの正式2027年セーブから「成績→記録・球団史→OB→吉村→ポスト」で修正前の2027年重複を再現し、360/390/1440pxの前後画像・正本不変・保存/coldを確認する。画像とreportは `/tmp/phase1d3-review-year-ui/`、回帰は `npx vitest run src/components/alumniCareerYear.test.js`。最終結果はPRへ記録する。
- 独立レビューの製品対象 `525fd3de1065e26afb38786da69267d064092de9`：確定P0〜P2指摘なし。診断の非採用・乱数消費なし・旧PS既定動作・既存暦上限を確認。以後の製品変更がある場合は追認する。
- 過年度archiveのPS内容を直接再審査しない既存制約がある。今回の名簿変化による誤拒否とは別で、新たな過年度改変検知を実装済みとは主張しない。年度境界の既存旧plan一致審査は維持する。
- 最終HEAD/必須CI/全工程到達結果/性能比較/ブラウザ結果は[PR #580](https://github.com/shotaro-hue/baseball-manager/pull/580)本文を正本とする。Nodeの計算・保存値とブラウザ・実iPhone値を混同しない。既存116件/新annual18件、ブラウザ、CI上限、assertion、retry条件は変更しない。

raw world/DB/log/traceは `/tmp/phase1d3-review-*` と `test-results/`（Cloud一時ディスク存続期間）。上記コマンドで再生成可能。JSONだけを別DBへ移したarchive欠落状態を復元成功の証拠に数えない。
