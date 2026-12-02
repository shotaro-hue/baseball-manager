# 独立レビュー

別コンテキストの担当者が起点main `562de890`、差分/設計/実データ入口initialWorld→playChunk、CLI/saveGame/loadGame/集計を独立確認した。実装コードの編集は行っていない。

初回確認でP2相当を再現し修正した:

1. 引退適用後の中間checkpointに観測stageがなく、再開でaccept decisionsを[]へ再生成して署名不一致。atomic checkpointへ変更し、不完全な観測で前ファイルを置換しない回帰を追加。
2. clubFinance未記録annualのfallbackが旧財布へ収入加算。正式余力維持のRED→GREEN回帰を追加。
3. 実playoffの優勝履歴が成長要求contextへ届かない。実結果から通常UIと同形式のchampionshipを保存。
4. All-Star trigger未設定。通常新規生成と同じcalcAllStarTriggerDay/年度paramsを使用。
5. careerHashが観測だけで保存前期待値と照合されない。独立career generationを正式career合成+引退entryの保存前期待値と比較。checkpointインポートでもhash検査。
6. root参照108〜110bytesを保存本文容量と混同する余地。rootReferenceBytes/rootPayloadBytes/IDB serialized bytes/checkpoint bytesを区別。

独立実行は8ファイル/52テスト成功（annualBatchSafety、regularGameUpdates.finance、path、checkpoint、playoff、seasonBatchCore、clubFinance.lifecycle、economyCalendar）。代表の実一軍858/二軍858/未実施0と11CPUの編成dry-run成立も照合した。

実装者の関連7ファイル18テスト成功、最終4ファイル11テスト成功（既定timeout、maxWorkers=2/minWorkers=2）。build成功。製品コード2ファイルの変更はannualの財布・legacy取引遮断のみ。通常annual Worker/春/正式市場競争未接続、表彰未生成、レポート出力前までのpeakRSS計測を報告する。

最終追加確認: 対象 `b26140397e9c095417803d9fd801b2c698c184bf` の製品2ファイルは検証済み差分と同一、diff --check成功。別担当が全5seedのraw SHA-256と途中/通し原本のSHAを独立再計算して一致し、球団別財務・名簿・市場/試合数・G/GS未計上の区別を確認。確定P0〜P2の残りなし。19境界signature一致/各境界の球歴cold照合/最終球歴hash一致を分ける文書訂正も反映した。その後のcommitは文書のみで、製品・CLI・集計コードは同じ。最新HEADの必須CIはPR本文で確認し、独立担当のfocusedテストとCI全件を混同しない。
