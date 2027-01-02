# PR593 E: native timing diagnostic

製品ファイル・正式profileは未変更。native-timing.mjsは既存#592 probeの関数/実訪問countsをVite overlayへ移し、5174の診断応答を元の5173 originへproxyして、閉profileの別copyだけを開く。完全な元ファイルmanifestの前後一致、primary、DB5全5store、打球receiptと全球歴を確認した。既存legacy_unverifiedは完全検証済みに読み替えない。

実行は直列。2027/day2をread、2028/day2を通常UI game1件、2028/offseason r566を通常UI offer1件に限定した。最後に全browser終了後、固定reportのcompact JSON整形/別ファイル書込を各1回測った。各結果・source/script hashはsummary.jsonを参照。元report・STOP・resource logのhashは既存preservation-complete記録とも一致する。

```sh
node native-timing.mjs REPO CLOSED_SOURCE OUT read
node native-timing.mjs REPO CLOSED_SOURCE OUT game
node native-timing.mjs REPO R566_SOURCE OUT offer
node report-tool.mjs FIXED_REPORT OUT PROFILE_BYTES
```

ゲームは派生copyで414/day2→415/day3、原本や正式566の進行に算入しない。renewalは正式readerで未提示・来季雇用なしのティマ240万円/1年を選び、確定clickが元の30秒で失敗。再試行せず、cold primary566・holds57・全world SHA不変、他11球団hash不変を確認した。567/追加pendingの成功はない。

ゲームの計装単発はUI80.53秒、Worker producer29.62秒、CAS/readback/adoption commit40.88秒（内saveGameImpl19.07秒）。dev logのindexedDbMs1.52秒は準備/検証/codecを含み、純粋なI/O時間ではない。main root write0.3ms、metadata16.2ms、rotation0.2ms。保存全体をディスクwriteと同一視しない。

r566の契約タブ14.85秒のうちhistory inspect11.26秒、確定click30秒の区間はinspect20.91秒。入力fill29ms/select34ms/preview89ms。fresh copyの条件は長時間warm profileと異なり、過去のinput timeoutを否定しない。大きなreport書込を同時実行しなくても確定click停止は再現した。計装自身のoverheadは未定量で、純React描画・純試合物理・未完了async保存は未測定としてnullにする。関数時間はinclusiveで親子を合算しない。

toolの現行compact111,296,597B入力は整形3.16秒/別write1.12秒の単発。parse3.12秒は診断setupであり、各snapshotでの処理に加算しない。最初に誤って旧pretty=2を計測した標本は除外・保持した。満杯30件perfリングの初期slice抽出ミスも原結果を保持し、old/new exact差分で派生集計を補修した。

改善候補は契約画面・提示境界での既存履歴審査の反復を減らせるかの確認であり、検証/CAS/審査を削る案ではない。安全な共有設計・削減率は未評価、製品修正・追加性能工程は開始していない。raw profile/reportはGit外・Cloudディスク存続中のみ保持。
