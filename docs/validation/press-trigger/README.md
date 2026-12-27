# 年間進行の記者会見 — 表示時の不要な保存を除去

**判断：限定採用。** #589後main `b138c30ff10fc34f00af64cf8b7dc87c6438d90c` から、annualの未回答会見表示だけを正式進行済みのgameDay/lastPressDay/phaseから再現する。従来の発生頻度・質問・選択肢・効果、回答の正式保存・receipt・CAS・readback・adoptionを維持する。旧saveに保存済みの会見があればその内容を優先し、現行の保存field、schema1/DB5、legacy経路、一般annual公開OFFは維持する。未保存の別データがあれば既存のbase flushを実施する。

## Why this approach

質問は既存pickQuestionで決定的に再現でき、annualPressRequest/reduceAnnualPressはすでに未保存の質問をgameDayから再現する経路を持つ。新しい試合候補fieldや保存機構を増やす必要がない。従来は会見表示時のsetPressEventがmatchHistoryをdirtyにし、hubのautosaveや回答時base flushが発生するため、表示専用の値を保存対象から分ける。旧保存済み会見を削除するのではなく、必要な回答では従来と同じ効果・取引記録を原子的に保存する。表示用の質問は独立copyとし、回答時は実commit snapshotの年度・球団・日程・最終会見日・質問/選択肢と照合する。現在の画面の保存中/回復UIは維持し、新たなowner・保存形式・共通commitの軽量化は行わない。

## 実入力による比較

既存CI847の実1年目・142試合消化後fixture（gameDay=143, lastPressDay=0, pressEvent=null）を使用。元ZIP/fixtureは[取得記録](../long-term-data-boundaries/README.md)と同じSHA256。実3年25試合profileの復元や連続運営はしていない。

[probe.mjs](./probe.mjs) は実React Hook、実saveGame/loadGame、hubの実autosave effect、正式回答/commit、fake-IDBと同期テストレンダラーを用いる。最初のfixture保存/読込と事後cold load/照合は計時外。hydrate開始→会見回答可能（既存autosaveとdirty解消待ちを含む）、回答callback→正式完了を別計測し、人間の選択時間と2区間間の強制GCは合計から除く。ブラウザ描画/実IndexedDB/実iPhone/既存5秒E2Eの区間とは異なる。各modeを独立process、2組（組ごと順序反転）で測定。初回baseline診断は回答前writeを1回と仮定したassertが実測2回で停止したため除外した。書込回数を実測するよう診断だけを修正し、本体やテストの条件は変更しない。

| 指標（2組の中央値） | baseline | trial |
|---|---:|---:|
| 回答可能まで | 12.69秒 | 1.02秒 |
| 回答callbackから正式完了 | 12.02秒 | 13.12秒 |
| 合計 | 24.71秒 | 14.14秒 |
| 回答前の主root公開 | 2回 | 0回 |
| 全主root公開 | 3回 | 1回 |

各組合計は22.75→13.42秒、26.67→14.86秒。いずれも回答前のroot公開を除去でき、合計中央値42.8%短縮。baselineの複数autosaveは今回のHook診断の観測で、実ブラウザで常に3回保存される意味ではない。回答前に他の変更が残る場合はbase flushを維持する。**回答自体の正式保存は短縮できず、5秒目標達成・実機での43%短縮とはみなさない。** 旧来の全内容照合・保存確認を維持した限界を明示する。

4標本の入力fingerprintは一致。事後cold loadでは575成分を比較し、574成分一致、差異は不要な表示時dirty更新に由来する `world.saveRevision`（16→15）のみ。economyRevisionは全標本16、会見回答済み状態・人気度・全一軍選手の士気も確認。純粋な回答reducer結果の同一性、旧保存済み質問、dirty base保存、失敗/ack回復をテストする。過年度/ゲーム結果等の差分除外はしていない。[全標本、hash、範囲](./results.json)。

## 回帰テスト・レビュー

改善前の追加回帰で表示時の保存field書換を再現し、修正後に成功した。初回広域テストで追加2例のfixtureが実autosaveと競合したため、dirty base/旧質問の拒否例だけtitle状態で制御し、既存のhubテストや検証条件は変更しない。実cold loadの正常例はhubで実行した。最終sourceで次の6ファイル50件すべて成功。

```sh
npx vitest run src/hooks/useGameState.economyClubCosts.test.js \
  src/hooks/useGameState.interview.test.js src/hooks/useGameState.matchHistory.test.js \
  src/engine/__tests__/annualInterview.test.js src/engine/__tests__/pressConference.test.js \
  src/components/PressConferenceModal.test.js
```

## 再現と残課題

```sh
# mainの別checkoutとPR checkout。既存lockfileで依存導入。
NODE_ENV=development node --expose-gc docs/validation/press-trigger/probe.mjs \
 ../baseline590 /path/to/final.json before.json baseline derived hub
NODE_ENV=development node --expose-gc docs/validation/press-trigger/probe.mjs \
 . /path/to/final.json after.json trial derived hub
# 2組、順序反転。別条件stored/directは診断オプションで今回の測定対象外。
```

元ZIP/fixtureは `/workspace/scratch/9f373f268a71/evidence590/`、全raw・ログは `/workspace/scratch/9f373f268a71/evidence591/`（ディスク存続中のみ）。Gitには全標本の計時・hash・比較結果、診断を保全する。実機・ブラウザ5秒E2E・実5/10年の受入は未実施であり、既存assertion/CI/timeoutを変更しない。独立レビューは新規P0/P1/P2なし。従来同様、回答採用後ack失敗時の画面回復は別途ブラウザで確認する。局所改善後に会見の残る重さを再評価し、無効化するかは開発者判断。汎用保存高速化、大規模リファクタリング、長期実運営再計測への拡大は今回行わない。
