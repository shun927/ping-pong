# PC展示用コントローラーの比較・選定

調査・選定日: 2026-10-14
状態: 製品の選定まで完了。購入・このPCでの接続試験・発音遅延測定は未実施。

## 現在の採用結果 — Sony DualSense（ユーザー決定）

2026-10-14、ユーザーが **Sony DualSense（通常版）1台をUSB有線・Bluetooth無線の両方で使う** と決定。以下の旧8BitDo推奨より、この決定を優先する。購入・実機接続・遅延測定は未実施。色は未確定、ミッドナイト ブラックを候補とする。

同日の追加方針: 展示のディスプレイは不要。下記Web接続を基準動作の確認に使い、展示用の専用PCアプリでも同じ操作の意味を維持して実機検証する。音声出力はMiniFuse 1 + ATH-M40x。新しい機材比較と画面なし実行の試作方針は [EXHIBITION_SELECTION.md](../archive/EXHIBITION_SELECTION.md) を参照。

### 用意するもの

- 通常版DualSense 1台。Edgeは不要。
- データ通信対応USBケーブル。PCの端子に応じてUSB-A→CまたはUSB-C→Cを選ぶ。
- PCのBluetooth機能。2026-10-14にユーザーがWindows・USB/Bluetoothありと回答したため、Bluetoothアダプターは追加購入しない。
- ヘッドホンはPCへ有線接続する。コントローラー側の音声端子への切替はしない。

[Sony公式販売一覧](https://pur.store.sony.jp/ps5/lineup/ps5_controller/)では通常版11,480円税込から。現行ミッドナイト ブラックCFI-ZCT2J01や、[USB-C→Cケーブル付きPCパッケージCFIJ-15502](https://joshinweb.jp/peripheral/14611/4948872850704.html)が購入候補。パッケージ名・本体型番・ケーブル・価格・保証を購入時に確認する。これらと公開遅延測定の本体リビジョンの一致は未確認。注文・OS設定・ドライバー導入は自動で行わない。

### 接続手順

1. 最初にUSBデータケーブルでPCへ接続し、Edge/Chromeで作品を開いてINITIALIZEする。
2. コントローラーのボタンを押し、認識表示とGamepad APIの `mapping: standard` を確認する。下表の番号は標準マッピング前提で、実機で検証する。
3. 無線の初回設定はUSBを外し、消灯状態でCreate＋PSをライトバーが点滅するまで押す。WindowsのBluetooth設定からコントローラーをペアリングする。実際の表示名はPCで確認する。
4. 同じ作品でBluetooth入力も確認する。USBを抜くだけで自動的・無停止に無線へ切り替わるとは仮定しない。切替後は表示と停止状態を確認し、明示的に再開する。
5. FWは必要時にSonyのPlayStation Accessoriesで確認し、テスト時の版を記録する。特殊な高速化設定やDS4Windows等は初期構成に追加しない。

[Sonyの接続案内](https://www.playstation.com/ja-jp/support/hardware/pair-dualsense-controller-bluetooth/)、[Windowsブラウザの標準マッピング実装](https://github.com/chromium/chromium/blob/main/device/gamepad/gamepad_standard_mappings_win.cc)を参照。USB/Bluetoothは同じ標準ボタン割当を使う見込みだが、実物のPC・ブラウザで確認する。

| 操作 | DualSense | 標準Gamepad API番号 |
|---|---|---:|
| 左の打音 | L1 | 4 |
| 右の打音 | R1 | 5 |
| METAL / PING-PONG | × | 0 |
| START / STOP | Options | 9 |
| MUTE / UNMUTE | Create | 8 |

既存アダプターの標準割当を継続使用する。押しっぱなしで繰り返さず、押下の立ち上がりで1回発音する。接続時に押されていたボタンは一度離してから操作する。触覚フィードバック、トリガー抵抗、タッチパッド、内蔵スピーカーは今回使わない。音色とWebの外観を変更しない。

### 速度・安定性の扱い

| 公開P82測定例 | ボタン平均 / 最大 / Jitter (ms) | FW・日付 |
|---|---|---|
| DualSense Bluetooth | 5.96 / 17.11 / 2.43 | 0630、2026-06-06 |
| DualSense USB・通常設定 | 8.27 / 10.32 / 1.11 | 0630、2026-02-22 |
| DualSense USB・通常設定の別例 | 11.27 / 17.09 / 3.64 | 0630、2026-06-06 |
| 8BitDo Ultimate 2 Wireless USB・比較用 | 2.81 / 3.54 / 0.35 | 1.03、2025-03-13 |

[DualSense測定](https://gamepadla.com/sony-dualsense.html)、[8BitDo測定](https://gamepadla.com/8bitdo-ultimate-2-wireless-controller.html)。異なる試験環境の参考値で、作品の押下→発音時間ではない。有線が必ず速いとは仮定せず、無線干渉・電池・再接続・操作感も含めて展示時の方式を決める。DualSense USBのOC（高速化）測定は通常設定と混ぜない。

### 次の実機確認

- USBとBluetoothごとに接続ID、標準マッピング、5操作、左右同時入力・交互連打・押しっぱなしを確認する。
- 押下→PCのヘッドホン出力の遅延と揺れを測る。ブラウザの描画周期による入力待ちと音声出力バッファも含まれる。
- USB抜差し、Bluetooth切断、電池切れ、再接続、PCスリープ復帰を確認する。
- 切断時のSTOP/MUTEと再接続時の停止維持は未実装。先に実装し、展示前に両接続で確認する。
- 会場の無線環境と展示予定時間で連続運用を試す。不具合時にUSBへ切り替えて再開できる手順を用意する。

## 旧選定結果 — 8BitDo推奨の比較履歴（採用対象外）

**8BitDo Ultimate 2 Wireless Controller / Black を1台、付属2.4GHz受信機でWindowsへ接続する。** 通常運用は2.4GHz、有線USBを復旧・比較用に残す。

- [メーカー製品ページ](https://www.8bitdo.com/ultimate-2-wireless-controller/)
- [ヨドバシの購入候補](https://www.yodobashi.com/product/100000001009510047/) — 確認時8,970円税込、在庫残少の表示
- [ドスパラの購入候補](https://www.dospara.co.jp/SBR55/IC646450.html) — 掲載8,990円税込
- [アークの国内流通情報](https://www.ark-pc.co.jp/i/50286983/) — JAN 4595430934095、正規販売・代理店版、取り寄せ表示

注文しない。価格・在庫・保証条件は購入時点の販売ページで確認する。色は現在の作品の黒白のデザインに合わせた選定で、白などへ変更しても同じモデルなら選定理由は維持する。

購入時の名前は **Ultimate 2 Wireless**。Ultimate 2 Bluetooth、Ultimate 2C、旧Ultimate 2.4Gは別モデルであり、この比較結果をそのまま適用しない。

## この作品で比較した条件

作品は自分のWindows PC + Web Audio + 1人用有線ヘッドホン + 左右10cmライト。手元は1台で、左右の打音、音色、開始停止、MUTEを操作する。

比較で重視したのは、ボタンの実測遅延と揺れ、Windowsへ通常のゲームパッドとして接続できること、電池・充電・復帰の扱いやすさ、有線への切替、価格と国内購入のしやすさ。現在の左右トリガーはLB/RBの押下なので、スティックのHall/TMRやFPS用設定は主要な決定理由にしない。

自作より常に速いとは断言できない。現在のXIAO試作はBLE HIDのビルドまでで実機速度・稼働時間・接続復帰が未測定。一方、市販品は入力機構・電池・受信機・ファームウェアが一体で提供されるため、展示までに自分で作って検証する範囲を減らせる。今回市販品を選ぶのはその利点と実測情報からの判断。

## 比較表

下表のP82は、Gamepadlaが公開するハードウェア測定。原則として各製品ページのPRIMARY測定を使用する。ボタンの値のみを比較し、スティック遅延・USBポーリング周期・音が耳へ届くまでの時間と混同しない。

| 製品 | 比較した接続 | ボタン平均 / 最大 / Jitter (ms) | FW・測定日 | 今回の評価 |
|---|---|---|---|---|
| **8BitDo Ultimate 2 Wireless** | 付属2.4G受信機、XInput、P82 | **3.95 / 4.64 / 0.35** | 1.03、2025-03-13 | 採用。約9千円、充電ドック、追加ボタン、設定保存を含めた展示運用に合う |
| 8BitDo Ultimate 2C Wireless | 付属2.4G受信機、XInput、P82 | 5.12 / 8.17 / 1.43 | 1.09、2026-03-30 | 予算を抑える次点。国内掲載例4,450〜4,644円だが調査した店舗は完売/注文不可。ドックは付属しない |
| Flydigi Vader 5 Pro | 付属受信機、XInput、P82 | 3.98 / 5.56 / 0.59 | 7.1.4.6、2026-04-12 | 強い候補。スティック調整・追加入力が豊富。今回はその機能が主要用途ではなく、充電ドックは別売なので選ばない |
| GameSir G7 Pro（通常版） | 付属受信機、XInput、P82 | 5.69 / 7.58 / 0.80 | 2.3.9、2026-04-22 | 追加入力・充電機能が魅力。今回のボタン用途では採用品へ置き換える理由が弱い |
| GameSir Cyclone 2 | 付属受信機、XInput、P82 | 7.40 / 10.85 / 1.40 | 3.5.2、2026-04-21 | 有線のボタン平均2.40msは速いが、主用途の無線については採用品を優先 |
| Microsoft Xbox Series Controller | Xbox Wireless Adapter、XInput、P82 | 7.21 / 11.43 / 2.17 | 5.23.6.0、2025-05-19 | Windows標準的な操作の候補。専用受信機を含めて考える。今回の入力速度・揺れでは優先しない |
| Sony DualSense | Bluetooth、Sonyモード、P82 | 9.03 / 27.71 / 6.82 | 0520、2025-03-16 | 既に持っているなら試せる。純正2.4G受信機付きという条件ではなく、この測定では揺れが大きいので新規購入の第一候補にしない |
| GameSir G7 Pro 8K PC系 | 付属受信機、XInput、P82の投稿例 | 3.36 / 4.27 / 0.38 | 1.9.7、2026-03-22 | 高速候補。該当Gamepadlaページは未Verified、国内Aimlabs版掲載例15,990円。8000Hzを現行ブラウザがそのまま活かせるわけではないため今回は保留 |

GameSir Super Novaもメーカー仕様と実測を確認したが、取得したページの代表値はP82ではなくGPDL（電気的測定）で、2.4G平均20.4ms/FW1.0.6。同じランキング表には混ぜない。別FW1.3の投稿値12.08msもあり、この古い測定だけで現行全個体の速度を決めつけない。

P82も試験バージョン・個体・PC・日付・FWが違う。0.1〜1ms単位の差だけで優劣を断定せず、数値は参考例とする。Jitterはサイトの揺れの指標であり、通信切断率や数年間の故障率ではない。本作品の実機測定は購入後に行う。

## 採用理由

1. **ボタンの無線入力と揺れ**: 公開例で平均約4ms、最大約4.6ms、Jitter 0.35ms。2Cより高価だが今回取得した測定では揺れが小さい。
2. **展示時の充電・復帰**: 充電ドック・受信機・USBケーブルが付属。メーカーはドックから持ち上げた際の自動再接続を案内している。会場でも機能するか実機で試す。
3. **現在と将来の操作**: LB/RBに加え、L4/R4、背面2ボタン、トリガーモード切替、ソフトでのマッピング/プロファイル設定がある。追加ボタンがWebへ独立番号として出るとは仮定しない。
4. **導入費用**: 約9千円で本体と受信機、ドックまで揃う。8Kモデルへ支払う追加費用より、実物LED・同期測定へ予算を回す判断。
5. **将来の移行**: メーカーはSteamOS 3.7.13以降への対応も記載。ただし一般Linux/Raspberry Piでの公式保証とは別で、移行先OS・受信機・ボタン番号を再検証する。

安価な次点はUltimate 2C Wireless。ドックや追加設定が不要で、安定した国内購入先が見つかる場合は有効だが、今回の選定品はUltimate 2 Wirelessとする。

## 接続と初期操作

- 付属2.4GHz受信機を使い、PC向けのモードで接続。充電ドック経由でPCへ接続する運用もメーカーが案内している。
- ヘッドホンはPCへ有線接続し、コントローラーとは別の音声経路を使う。
- メーカー指定のソフトでFWと設定を確認。展示ではTurbo/マクロを使わず、普通の押下1回につき発音1回にする。設定を検証後、FW版を記録して固定する。
- 振動とコントローラーのRGB照明は作品への混入を避ける設定を検討し、OFFの設定方法は実機で確認する。
- ブラウザでINITIALIZEした後にコントローラーを使う。標準マッピングか、ボタン番号が現行コードと一致するか確認する。

| 操作 | 初期割当 | 標準Gamepad API番号 |
|---|---|---:|
| 左の打音 | LB | 4 |
| 右の打音 | RB | 5 |
| METAL / PING-PONG | A | 0 |
| START / STOP | Menu / Start | 9 |
| MUTE / UNMUTE | View / Back | 8 |

これは `web/gamepad-adapter.js` の既存割当。実機確認済みという意味ではない。SYNC/SPLIT/CHAOSや連続パラメーターを追加ボタン/スティックへ割り当てる実装は後工程。

## 機材以外に残る遅延

現行 `web/gamepad-adapter.js` は `requestAnimationFrame()` ごとに `getGamepads()` を読む。60Hz画面の前景動作を例にすると間隔は約16.7msで、通常は次の読取りまで0〜約16.7ms待つ可能性がある。負荷・バックグラウンド等ではさらに長くなる。1000Hz入力だから1msごとにWebへ発音命令が届くとは言えない。

さらに `web/index.html` の `triggerSound()` は `audioCtx.currentTime + 0.004` 以降へ音を予約するため、読取り後に少なくとも約4msのスケジュール余裕がある。OS・ブラウザ・音声デバイス・ヘッドホンまでの遅延も加わる。

```text
押下 → コントローラー/受信機 → ブラウザの入力読取り
     → 4ms以上の発音予約 → 音声出力バッファ → ヘッドホン
```

公表3.95msを、そのまま作品の押下→発音時間として示さない。次の実装では入力読取りを描画から分ける案とローカルbridgeを比較し、同じコントローラーで差を測定する。単に1msタイマーへ変えただけで1msの精度が出ると保証しない。

切断時は現行アダプターが状態を検出するが、`index.html` の `onStatus` は表示更新だけで、必ずSTOP/MUTEへ移る処理はまだない。展示前に停止処理と、再接続しただけでは勝手に再開しない挙動を実装・検証する。

## 購入後に行う検証

1. Edge/Chromeで2.4Gと有線の接続ID、`mapping`、ボタン番号を記録。
2. LB/RBの交互入力・同時入力・連打・押しっぱなしで、発音数が押下数と一致するか試す。
3. ボタンの物理押下→ヘッドホン出力と、音→物理LEDを別々に測定。平均、上位遅延、揺れを記録する。
4. USB受信機の抜差し、コントローラーOFF/電池切れ、充電ドックからの復帰、ブラウザ再読込を試す。
5. 展示予定時間の連続動作と、会場の無線環境で受信機の位置を調整。必要ならUSB延長で本体・ハブから離す。

## 比較に使った資料

### メーカー仕様

- [8BitDo Ultimate 2 Wireless](https://www.8bitdo.com/ultimate-2-wireless-controller/)
- [8BitDo Ultimate 2C Wireless](https://www.8bitdo.com/ultimate-2c-wireless-controller/)
- [GameSir Cyclone 2仕様紹介](https://gamesir.com/resources/blog/gamesir-cyclone-2-pro-for-everyone)
- [GameSir Super Novaの公式取扱案内](https://gamesir.com/ja/support/manuals/gamesir-super-nova)
- [GameSir G7 Pro Wireless取扱案内](https://gamesir.com/pages/tutorials-how-to-connect-g7-pro-wireless)
- [GameSir G7 Pro 8K PC取扱案内](https://gamesir.com/support/manuals/gamesir-g7-pro-aimlabs-edition)
- [Flydigi Vader 5 Pro](https://shops.flydigi.com/products/vader5pro)
- [Xbox純正のPC接続案内](https://www.microsoft.com/en-us/windows/learning-center/how-to-connect-xbox-controller-to-pc)
- [PlayStationのPC対応案内](https://www.playstation.com/ja-jp/pc/pc-accessories/)

### ハードウェア測定の公開元

- [Ultimate 2 Wireless](https://gamepadla.com/8bitdo-ultimate-2-wireless-controller.html)
- [Ultimate 2C Wireless](https://gamepadla.com/8bitdo-ultimate-2c-wireless.html)
- [Vader 5 Pro](https://gamepadla.com/flydigi-vader-5-pro.html)
- [G7 Pro通常版](https://gamepadla.com/gamesir-g7-pro.html)
- [Cyclone 2](https://gamepadla.com/gamesir-cyclone-2.html)
- [Xbox Series](https://gamepadla.com/xbox-core-controller.html)
- [DualSense](https://gamepadla.com/sony-dualsense.html)
- [G7 Pro 8Kの投稿ページ](https://gamepadla.com/g7-pro-8k.html)
- [Super Nova（URL名はnova-proだがページの製品名はSuper Nova）](https://gamepadla.com/gamesir-nova-pro.html)

### 国内の価格確認

- [Ultimate 2C・ノジマの掲載価格/完売表示](https://online.nojima.co.jp/commodity/1/4544859035555/)
- [Ultimate 2C・楽天ブックスの掲載例/注文不可表示](https://books.rakuten.co.jp/search?g=006&seller=8BitDo)
- [G7 Pro 8K PC AL・GameSir公式楽天店](https://item.rakuten.co.jp/gamesir-official/c/0000000008/)

安定性の長期故障率は、今回比較した全機種について同条件データを確認できていない。今回の結論は、入力測定の参考例・メーカーの機能・展示運用・購入条件を合わせた選定。
