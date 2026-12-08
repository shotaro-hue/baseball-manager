# 独立レビュー

別コンテキストのread-onlyレビュアーへ、mainとの差分、Phase1-D-2要件、実名簿入口initialWorld、正式producer/日次resolver/Hook保存・採用を渡した。実装者の自己確認と区別する。

| 指摘 | 再現/実行経路 | 対応 |
| --- | --- | --- |
| P1 特別日程hint消失 | hydrateのdomain snapshotにallStarTriggerDayなし、UI既定72との不一致 | 正式producer/UI許可判断とも日程から境界を再導出。hint削除回帰 |
| P1 候補審査不足 | scoreを999へ変更/receipt削除しても採用検査成功 | 両球団スコア/勝敗/rf/ra/自球団/旧履歴/日付receipt/収支再計算を審査。各改変拒否回帰 |
| P2 resource解放漏れ | calculate→外側fenceまでにunmount、context未登録 | reduced取得直後にresource登録。seal後unmountでdiscard確認 |
| P2 ニュース満杯で欠落 | 新旧配列長差が0 | ID集合差分へ変更。50件fixtureでも新試合ニュース保持 |
| P2 CPU表示履歴欠落 | native tradeには人取引の球団/移籍履歴なし | recordAnnualTradeを人/CPUで共有。成立receiptと履歴を照合 |
| P1 保存chunkのscope不足 | 保存ok/day2なのにHook getGameResultsMap1なし。実装者/独立側で同じ失敗を確認 | reduced.dirtyScopesと既存scopeを合成し4変更scopeを明示。正式load/hydrate/次試合を回帰 |

追認では上記修正経路と拒否テストを確認。追加の個人成績改変通過にもchecksumを進行receiptへ結び、HR+20の改変拒否を追認。永続proofのID順序はlocaleに依存しない比較へ変更した。最終差分の総括はPR本文で確定する。

独立側Node/Vite SSRの参考1sample（保存/転送なし）: 単日producer701.6ms、追加照合50.5ms、5試合1730.5ms、追加照合54.2ms。計測中の開発差分を含み、正式性能表とは別。全clone1回＋各日のraw core clone/正式投影・検査がある。初年度5試合で重大障害は再現せず、長期履歴/実iPhoneの保証ではない。

## 最終追認

個人成績HR+20はproofとの不一致で拒否。正式保存→load/hydrate→次試合、dirtyScopes修正後の履歴、seal後のresource解放、publish後recoverを独立実行で追認した。さらに採用失敗時にmode_selectへ残り復旧説明が見えないP1を指摘し、ModeSelectの明示recover UIと既存barrier維持、実画面のfault→復旧→書込1回/day2/reloadテストを追認した。

指摘8件の修正を追認。レビュー対象は実装commit `5b262204cee893c88b0eac82984c4f1bffe05507`とその復旧UI追加差分。接続済み範囲に残る確定P0〜P2なし。未接続特殊日程/戦術/不戦/翌年度E/長期・実iPhone・最終HEAD必須CIを完了扱いにしない。

最終自己確認で追加した開始CPU成績/round照合の小差分も、別の独立コンテキストで追認した。既存regularSeasonProgressを共有し、annual入口だけへ適用。正常/既存seasonProgressを含む30/30成功、確定P0〜P2なし。


## 2026-12-08 期間集計・停止通知の独立レビュー

別コンテキストのレビュアーが`24686ad0`上の3実装ファイル差分を独立確認。期間イベントの連結が既存抽出順/上限8件を維持すること、annual要求数の保持後もWorker/保存候補審査で安全上限を検証すること、gameProgressが非永続でCAS/操作barrier/保存後採用/復旧を変えないことを確認。確定した残存P0〜P2/P3なし。新規テスト準備の負荷を確認し、既定期限を変えず段階別に準備した。最終SHA/CI結果の追認はPRの最新報告へ記録する。

## 2026-12-08 CI分割の独立レビュー

`c9150ae0`後のCI分割差分を別レビュアーが確認。単一webServer/root cwd、元のブラウザ・grep/testMatch、期限/実行条件を継承し、独自にCI=1の列挙検査を実行して116＝36＋80・欠落重複0を追認。beforeAll/serialや他test結果への依存の欠落なし。元のbeforeEach/afterEachも両群で適用される。集約ゲートは両matrix群を必須に維持し、テスト/期待値/期限/品質ゲートの緩和なし。残る確定P0〜P2なし。実ブラウザ・最終SHA・全CI結果はPRの最新報告で区別する。

### 公式WebKit修正bundleの独立レビュー

別レビュアーがNetworkProcessクラッシュのtrace、同梱libsoup3.6.5、上流修正と1.64収録根拠を照合。exact1.64.0/Node20対応、依存更新範囲、全6configのscreen互換対応、device差がUA版のみであること、872件の列挙条件一致を追認した。WPE/GTK bundle検査も独自実行して新3.6.6成功と旧3.6.5拒否を確認。DEBUG=pw:browserは診断出力で期限/retryを変えず、全matrix必須の集約も維持。確定P0〜P2なし。旧版も診断5回非再現のため、本件rootcause確定や全必須CI成功とは区別する。最終SHA/CIはPR本文で追認する。
