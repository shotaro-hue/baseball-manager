# #587 継続調査 — 対象データ量・保持期間・保存chunk

2026-12-26。対象HEADは `284b7236a6fc0c5318cf9706a6d591c37ed2214b`。
**追加の製品変更は採用しない。#587の既存改善は維持し、HEADを据え置く。会見5秒・全必須CI成功は未達、Draft・マージ不可。**
本記録は `docs/pr587-structural-findings` に保全し、#587本文から参照する。製品差分のない報告だけで既知失敗の全体CIを起動しないため、性能改善PRのHEADへ文書だけをpushしない。テストやCI定義は変更しない。

## 確認した状態と証跡

- AGENTS、ROADMAP、ARCHITECTUREの保存/履歴/正本、既存検証と不採用理由を確認した。#586の製品差分を取り込まず、3/5/10年連続運営を行わない。
- CI848（[run 51945061817](https://github.com/shotaro-hue/baseball-manager/actions/runs/51945061817)）は **17成功・2失敗・1キャンセル**。build/全単体統合・保存/互換性等のジョブは成功。年度進行E2Eは同じ会見5000msで6失敗/12成功、依存する集約ゲートも失敗。match-historyは`cancelled`で、logは`The operation was canceled`。キャンセル原因は確定しておらず、成功へ読み替えない。再実行していない。
- CI847 artifact ZIP 94,801,280 byte、SHA256 `1eb388bd157eea3c6c81103111b53a560e59db2122cf9ecc526f60f2640817ce` と、最終戦fixture 33,313,071 byte、SHA256 `d6e45bb380a3cdd52c2ccf469ff89a4b239ca647869f5896ec0f3b5adf697df9` を期限前に回収済み。今回読み戻してhashを再確認した。
- 元ZIP/fixture/計測script/ログ/結果は `/workspace/performance-evidence/`、前回の退避一式は `/workspace/long-term-foundation-evidence-284b7236.tar.gz`。今回の結果も追補archiveへ退避する。**Cloudディスク存続中の保持であり恒久外部保管ではない**。元Cloud限定の未push記録・実3年の閉profileは未回収のまま。復元・再生成していない。

## 根本原因と削減を阻む境界

保存後worldで既存 `adoptionContent` と同形の値を生成すると、canonical文字列は **29,345,699文字 / UTF-8 30,016,419 byte**。
既存観測の7回を同じ大きさへ換算すると約2.05億文字分になる。各時点のworldは異なるので、この積は今回実測した全呼出しの文字数合計ではない。

| 保存後worldの部分 | 論理JSON byte |
|---|---:|
| teams | 17,744,004 |
| matchHistory snapshot | 10,471,110 |
| contractEconomy | 687,754 |

生fixtureのteams約21MBより保存後は小さいが、照合時にはchunkから展開した試合結果/box score/履歴を再び含む。履歴が物理的に別chunkでも、公開worldの可変objectとして扱う限り、その変更を検知する全内容CASには再び入力される。
公開中のin-place変更、非同期base読込後の変化、採用直前・直後の変化は別の時点の保証である。単に過年度fieldを照合対象から外したり、manifest/revisionだけを信用したりすれば、この保証を弱める。

chunk側も、再利用元の検査・公開前の検証・公開後fresh readbackに役割が分かれている。career世代の無変更参照再利用や詳細結果の相手名簿縮約は既存実装済み。大きなcanonical入力やchunkを、信頼できる所有元・更新経路を変えずに省略できる根拠は得られなかった。

## 検討1：私有candidateの保持期間短縮 — 不採用

保存APIが所有するprivate structuredCloneは、保存前のclosureとlocked saverの両方から、公開後のfresh readback/採用まで保持されていた。
最後の既存検証後に外側参照を、`saveGameImpl`完了後にhelper側参照を解除する2代入だけの案（+6行、うちコメント4行）を試した。
callbackのAPI、clone、canonical、readback、pin、失敗後の回復証拠を変更しない。[撤回した差分](./lifetime-rejected.diff) を保存する。

同一の回収済みworldを使った独立Node process各3回の保持量診断。候補はrevisionだけを1進め、adoptを待機させてから3回の明示GC後に測った。実ゲーム操作や通常時peakの測定ではない。基準3回と最終簡略版3回は別群であり、安定した時間差の推定には使わない。

| 指標 | 基準 | 候補 |
|---|---|---|
| 待機中retained heap MiB | 442.169 / 442.165 / 442.186 | 401.665 / 401.697 / 401.645 |
| private cloneのWeakRef | 全3回alive | 全3回collected |
| 採用待ち到達までms | 7215 / 7168 / 6785 | 8543 / 7814 / 8434 |
| process maxRSS KiB | 1018840 / 1117400 / 1117140 | 1156968 / 1097448 / 1123284 |

約30,017,146 JSON byte相当の1コピーを不要なphaseで保持しなくなり、強制GC後のcheckpointでは約40.5MiB減った。しかし時間悪化の標本とmaxRSS増加があり、通常の速度/peak改善は示せなかった。GC時機はCIのassertにしていない。
別の代表Chromium会見1組は7435.7→7229.2ms（click開始前からdialog消失）、既存5000ms assertionは両方失敗。安定した速度改善とはしない。非隔離cacheでの最初のafter実行は起動後dialog待ちで停止し、性能測定不成立。原因は確定しておらず比較へ含めない。独立cacheでのafter実行は正常保存まで完了した。

最終案のcommit/回復/保存世代の既存 **3ファイル65件成功**。revision-only診断の結果hashは全回一致、実会見も既存fingerprint **575成分すべて一致**。独立設計・コードレビューでP0〜P2安全性指摘なし。
それでも、照合対象量/検査回数は減らず、通常速度・peakの効果を立証できないため撤回した。checkpointの保持量だけを全体メモリ改善へ読み替えない。

## 検討2：既存codecによる試合履歴chunkの圧縮 — 製品未実装・不採用

製品DB/保存形式を変えず、別の診断用DBで既存 `matchHistoryForSave` とrootのgzip codecを使い、同じ入力のplain/encodedを3組、順序反転で比較した。新しいserializerや圧縮frameworkは作らない。
各読込で既存と同じ外側checksumを確認し、encoded側は既存codecの検査・展開・JSON.parseも測定へ含めた。各mode/pair標本の3回目の復元JSON byte/SHA256が一致。正式なゲーム保存全体の実装/受入ではない。
`matchHistoryForSave`と初期の`JSON.stringify(data)`はstage計測前であり、特にencoded側の初期直列化費用を表に含まない。したがって表の合計差は楽観的な行表現/I/Oの比較で、製品の完全な準備・保存処理の短縮ではない。

| 指標 | plain | encoded |
|---|---:|---:|
| 論理保存JSON byte | 10,471,108 | 1,174,090 |
| 行表現準備+書込中央値ms（初期JSON化は測定外） | 134.4 | 211.2 |
| process内3読込の中央値、その3組の中央値ms | 134.4 | 90.1 |
| 準備+書込+3読込の中央値ms | 563.7 | 496.0 |

論理保存量は88.8%減るが、準備費が増え、初期JSON化を含まない当該一連処理の短縮でも約67.7msにとどまる。全world展開やcanonical入力は変わらず、会見の秒単位の不足を解消する根拠ではない。物理容量/peakの改善は未測定。
さらに**同じ世代6のままcodec objectを置くと、旧readerがobject検査を通して空履歴を作り得る**。独立レビューでも確認したため製品経路へ入れていない。
安全に行うには新しい世代fence、旧5/6 reader、career参照/移行、backup/rotationの互換性と異常系を含む保存形式設計が必要。利益に対して移行/維持リスクが大きく、今回は採用しない。承認を得ずにversion/schema/保存形式を変更しない。

## 必要になる設計判断と撤退線

今回、現在の保存形式・公開可変API・全内容CASを保つ範囲で、照合量/検査回数を減らして5秒へ届く追加案は成立しなかった。一般に不可能と証明したものではない。

次に検討するなら、既存archiveを単なる展開元ではなく、どの範囲で正本として信頼できるかを設計から定義する必要がある。

1. **正本と所有元**：進行中のデータと確定済み履歴の境界、archiveの不変性を保証するproducer、更新/差替えの唯一の入口、読取側の参照を明示する。
2. **旧APIとの互換性**：既存のmutable load/汎用commit/Worker/Hookを維持する経路と、所有元が確実な内部経路を分けられるかを検証する。既存の改変検知テストを消したり、公開worldを一律にfreezeしたりして成立扱いにしない。
3. **CASの意味**：現在はfield全内容を照合する。archive参照の照合へ変えるなら、その内容が変更不能である証明とfresh readback/競合/失効/回復の契約を先に定義する。manifestだけの信頼では足りない。
4. **保存形式を変える場合**：旧readerによる誤読を防ぐ世代fenceと旧保存保全を必須とする。承認前に製品へ実装しない。
5. **受入**：同一実入力で時間・処理量・通常時peakが十分改善し、既存5秒と安全性/全必須CIを通すこと。未検証の見積だけで新たなcache/所有権frameworkを追加しない。

これは新しい正本・所有権境界に関する承認前の論点であり、有効な実装案が確定したという報告ではない。撤回済みのcanonical置換、同期preflight/proof共有、公開worldの一律不変化、公開前worldによるfresh readback代用は再試行していない。
小規模な高速化を続けず、ここで追加方式の実装から撤退する。現PRは未完了・マージ不可。開発者の#587マージ後に初めて#586再統合へ進むという依存関係は維持する。

## 数値・再現・保持

[全標本とhash](./structural-followup.json)、[不採用差分](./lifetime-rejected.diff)。既存のcommit/回復/保存世代テストと `worldComparison.js`、回収済み最終戦fixtureを再利用した。診断scriptは `/workspace/performance-evidence/measure-lifetime.mjs` と `measure-history-codec.mjs`。記録にはsource/patch hashと、[保持量診断script原本](./measure-lifetime.mjs.txt)・[codec診断script原本](./measure-history-codec.mjs.txt) のsnapshotを含む。
runtime source、tests、CI、packageは最終的に対象HEADと完全同一であることを `git diff --exit-code HEAD -- src tests e2e scripts .github package.json package-lock.json` で確認した。結果記録/差分だけを別の文書ブランチへ保全する。
