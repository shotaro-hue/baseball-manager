# GM-01 正式CPU FA市場

起点main 03697252 (#570)、open PRなし。目的はannual内部契約画面の既存ターン操作からCPUが正式市場へ参加し、人間を含め競争・回答・加入待ち・補償債務を一候補で保存できること。公開OFF/schema1/DB5/legacy維持。翌春builder・人的補償CPU判断・年俸/FA意思校正は対象外。

## 正本と経路
実選手はplayerMaster→annual-played/path、正式市場はfaPool/marketEntry、留保/契約/補償はspending、固定評価/回答予定はdecisions、操作履歴はtransactions。既存advanceOffseasonTurn→commitEconomyCandidateの保存barrierへ接続する。実在供給を増やさない。

## 比較と採用判断
新しい選手単位時計は既存の提示/差替/取消の約束を変える。単純な期日順受諾は早い提示を無条件に優遇する。既存期日を保持し、期日の来た提示がある選手について共通市場の全pending受諾可能提示を比較する方式を採用する。最良提示がまだ期日前ならその予定まで待つ（新規提示は30まで、最終34までに到来、37で全回答）。評価は既存evaluateRenewalOfferのscore、同点は市場entry/球団IDをscopeとするeconomyRandomContext。保存済み評価は再抽選しない。最高給与を強制しない。

既存commitContractReservationが競合をlostにし留保を解放するため再実装しない。回答validatorはCPU種別とlostを検査し、lostは勝者accept取引を参照する。CPUメールを作らず、人の競争敗北は既存メール/画面に表示する。

## CPU提示
CPU契約整理済みのannualオフで、ターン進行時の回答前に既存read-only評価のplanを正式offer-faへ提出する。人間IDは対象外。提示は最新revisionで正式審査、成立はaccept-fa。pendingのある球団は新規評価を待つ。既に回答した同じ市場entryへ繰返し提示しない。評価へ対象球団/既交渉選手filterを渡し無駄な全候補反復を減らす。15%予備費/単年fallbackは既存planで維持。各計画提出中の状態変化を正式審査する。

## 検証
既存保存互換/正式予算/全年度/枠/補償回帰を維持し、CPU提示・複数球団・人CPU・順序不変・lost留保解放・期限・保存再開/失敗を追加。annual-playedを37ターンまで延長し5seed実測、途中checkpoint別プロセス再開とversion2 world比較/独立career照合を行う。checkpoint読込時hash照合も追加。実測供給0は正常。独立レビュー/最新HEAD全必須CI後PR、マージしない。

## 実測後の限定改善

市場形成後のcold保存・復元が約47秒だったため、CLIは全37ターンの正式進行/旧要求拒否/continuation hash観測を維持し、市場のcold保存は第1/2/3/4/37ターンに限定する。従来19保存境界とv2比較/独立career照合は保持。明示途中停止も保存する。製品保存方針やCIは変更しない。

供給27・plan0の実測を受け、同じ全CPU見送りの反復だけ内容memoで省く。検証済state全体・myId/decisionsをkeyとしturn/revisionだけ除外、実提示/受諾の正式審査はcacheしない。cold入力やmutable変更で不正な古い判定を使わない回帰と独立レビューを追加。

新規市場提示の順位評価は同勝数に共有順位を与える。既存評価のstable wins sortへ提示球団を先頭に渡し、ID/配列順の利得を除く。更改の既存規則や保存済み評価を変更せず、新しい評価パラメータは追加しない。

## 旧保存と回答保留の追加確認（2026-12-05）

旧A/Bランク市場は補償根拠未記録でも保存互換性を保つが、新規の回答付き提示には元所属球団を含め根拠を必須とする。CPU評価も同じ新規提示checkで見送る。記録可能な回答評価を作れるか、現在の正式名簿を使って純粋に事前確認し、年齢等の欠落を推測しない。正式提出時の最新world審査、保存済みscore/受諾可否/期日は維持する。

より強い提示の保存期日を待つ状態は、回答処理と同じ順位関数から表示時に導出する。市場・契約画面で保留理由と進行案内を示し、確定可能回答がない確認操作を抑止する。追加の永続化項目は持たない。[再現・横断調査・実測への影響](../../validation/cpu-fa-market/review-fixes.md)。
