# Phase 1-C 検証結果

現在の記録は検証継続中。最終HEAD・必須CIはPR本文を正本とし、未実施を成功扱いしない。

- 最新main #574を基準に実装。一般annual公開OFF、schemaVersion 1 / DB5、legacy経路を維持。
- 最終sourceのfocused 4ファイル32件成功（engine/Hook/legacy多年度・再開）。別の関連5ファイル38件も成功。既存テストの削除・緩和・skip追加なし。
- 本番ビルド成功。既存のchunk-size注意は維持し、CIの設定・timeout・retryは変更していない。
- 新しい翌春ブラウザシナリオはChromium/mobile WebKitの両方で成功。360/390/1440px、保存失敗・再試行・cold・新年度開始を確認。全annual-journeyは変更を止めた新サーバーで再検証中。
- 先行全ブラウザ実行中にVite HMRを挟み、unversioned fixtureと`?t=`版の保存moduleが別queueを参照する失敗を記録した。これを成功扱いせず、サーバー/ブラウザを終了して再実行する。
- seed 20261129の一軍858試合・二軍143roundから正式第37ターンへ到達。最終sourceの正式suffix・別プロセスcold照合・容量/性能集計は継続中。
- 独立read-onlyレビューで再現/経路確認した問題を修正。最終sourceの未解消確定P0〜P2なし。[記録](review.md)。

実iPhone Safari、物理端末の強制終了、複数年連続運営、通常annual Worker/翌年度初戦は未検証・今回対象外。自動mobile WebKitを実機Safari検証と扱わない。
