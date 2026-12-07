# 独立レビュー

2026-12-07、別コンテキストのread-onlyレビュアーがbase `c7bb7da7` → 実装 `e37c717f` → UI/計測修正 `2fc0ba97`を確認。要件、AGENTS、現行接続表、全実装/テスト差分、実データ入口（annual-played.initialWorld、既存実名簿fixture）を渡した。通常annualの未完成はレビュー対象の分割合否と区別した。

| 指摘 | 再現・対応 |
|---|---|
| 追加E2EがApp公開OFFのannualロードで停止し、通常進行の拒否案内へ到達できない | 親の実ブラウザでも3幅すべて失敗を確認。公開ゲートは変更せず、正式save/load/hydrateと実Hook/HubShellを使う専用fixtureへ修正。Chromium3/3成功。レビュアーも修正コード、成功ログ、360px画像を確認 |
| 計測RSSはworker専有と誤読しないこと | Node process全体の累積high-waterと明記。iPhone/ブラウザの値とは区別 |
| READMEの追記待ち文言 | 実測・レビュー結果への参照に更新 |

レビュアーはprotocol全応答照合→chunk受領、最初の終端settle、ロードのtoken/session破棄、annual/未知/不足engineの旧単日前拒否をコード上確認。公開OFF・正式保存validatorの緩和なし。**第1分割に残る確定P0〜P2なし**。独立した全テスト再実行はしていない。親が実行したローカル/CI結果は別に扱う。

Phase 1-D全体（通常annual試合・CPU正式取引・日次時計/due・正式保存・編成不能・翌春実試合受入）は未完成。これは全体のマージ推奨や完了判定ではない。最新HEADの必須CIと最終判断はPR #576本文・Checksに記録し、マージは開発者本人の判断を待つ。
