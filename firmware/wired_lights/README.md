# 中央S3・左右有線ライト

芝祭の中央XIAO ESP32S3専用。現在のKiCad K4に合わせ、左D1/GPIO2、右D3/GPIO4を制御する。旧3台構成・Wi-Fi試験とは別プロジェクト。PC側の操作は [PC_APP.md](../../docs/shibasai2026/PC_APP.md)、当日の手順は [RECOVERY.md](../../standalone/pc_web/RECOVERY.md) を優先する。

## 現状（2026-10-28）：書込み済みの版とソースが一致していない

| | 内容 |
|---|---|
| 現在のソース（10/28ビルド、SHA256 `21787cc260521ed624975a01998674dd4f9a464eef2a4c87356f4707333cfc56`） | 10/23のタイマー版に、8bit調光（`LEVEL`）と、対応を知らせる `CAPS PWM8` を追加。duty 255は常時点灯（256）として出力する |
| COM4の個体（10/27書込み） | **10/23のタイマー版**（SHA256 `346CBC27…`、[記録](../../docs/reviews/s3-com4-20261027.md)）。`LEVEL` に未対応 |
| COM5の個体（10/23書込み） | 10/23のタイマー版（履歴。[記録](../../docs/reviews/s3-timer-20261023.md)） |

古い版のままでも、光量100％・明るさが変化しないタイムラインなら点灯できる。光量を100％以外にする、または明るさの曲線を使う場合、PC側は実機への出力を止めて状態バーに理由を出す。**展示前に、使う個体へ現在のソースを書き込み、書込み後のSHA256をこの表と書換え記録に残す。** 予備の個体にも同じ版を書いておく。書込み・実点灯・8時間運転は、この更新時点では未実施。

Arduino-ESP32 3.3.8とUSBプロトコルv1を維持し、GPTimer割り込みが100µs周期で予約・消灯期限・heartbeat期限を確認する。100µsは設定周期であり、実機の誤差保証ではない。USB解析と出力の共有状態はロックし、割り込み内ではUSB送信しない。STOP・異常時はその場で消灯し、タイマー初期化失敗時はARMを拒否する。最後のheartbeatから750msで、`loop()` が止まっていても割り込みが消灯する。割り込み自体が止まった場合の監視（ウォッチドッグ）は未実装。

## 組立後に試す順序

1. [現行ハード資料](../../hardware/shibasai2026/README.md)で組立・配線を確認する。
2. 対象のS3とUSBポートを確認し、このファームウェアを書き込む（`build.ps1` でビルド）。既存の無線試験ファームウェアとは別物。
3. `standalone/pc_web/start-exhibition.cmd` で起動する。
4. システム画面の「接続・テスト」→「照明を接続」で対象S3のポートを選ぶ。一度許可したポートは次回から自動で接続する。接続操作では停止・消音する。
5. 「テスト開始」で左右の「光だけ」「音と光」を確認する。最初に出力先と音量の確認が出る。光の同期補正（−20〜100ms、正で光を遅らせる）もここで合わせ、「保存」で残す。演奏用の時間差（−150〜＋150ms）とは別。
6. 上のバーで出力先を「実機」にして「再生」。同期は音と同じ側、左右反転は逆側、ランダムは左右独立に点灯する。画面の表示は目安で、同期の測定には使わない。
7. 停止・消音、USBの抜き差し、ブラウザー終了、DualSense切断を試す。USB通信断ではS3が最後のheartbeatから750msで消灯・予約破棄・解除する。PCは停止・消音し、3秒ごとに自動で再接続する。再開は「再生」を押す。

STOPは新しい発音と照明予約を止める。発音済み・先読み済みの短い音の余韻まで即座に切る操作はMUTE。ライト単独点灯の保持上限は2秒、通信が生きていても自動消灯する。SYNC／SPLITでは次の左右切替予約で更新する。

## ビルド・模擬試験

プロジェクトルートで実行する。PlatformIO環境は既存の3.3.8を使用し、自動依存更新を抑制する。

```powershell
powershell -ExecutionPolicy Bypass -File .\firmware\wired_lights\build.ps1
node --test web/input-protocol.test.cjs web/gamepad-adapter.test.cjs web/offline-assets.test.cjs web/serial-lights.test.cjs web/lighting-integration.test.cjs
g++ -std=c++11 -Wall -Wextra -Werror firmware/wired_lights/test/queue_test.cpp -o tmp/wired-light-queue-test.exe
.\tmp\wired-light-queue-test.exe
```

予約処理と実際のファームウェア入出力ループの模擬試験をまとめて行う場合は `./firmware/wired_lights/test.ps1`。USB実機へは接続しない。

## 10月22日のタイミング改善

同じ出力状態のGPIO書込みを繰り返さず、受信は1回16バイトまでとし、コマンド処理後と受信処理の終わりにも点灯期限を確認する。PC側はUSB送信開始直前から時計照会を測り、定期補正で3回中の最小往復時間を選ぶ。送信待ちで期限切れになった点灯予約は送らず停止し、STOP後は未送信の古い予約を破棄する。実測精度の保証値は追加していない。

10月23日追記：改善版を中央S3（COM5）へ書込み済み。起動時のGPIO初期化順を修正し、USB予約100件・STOP・通信タイムアウト後の解除と再ARMを確認。LED・GPIO電圧・実音同期は未確認。[単体実機試験記録](../../docs/reviews/s3-usb-20261023.md)。USBプロトコルv1、端子、明るさ、12/35msの手動予約余裕は変更しない。[検証範囲](../../docs/shibasai2026/TIMING_VERIFICATION.md)。

2026-10-17検証: JavaScript 24件成功、C++予約処理の時刻・重複・範囲・満杯・STOP・遅刻破棄・通信断・再開条件の確認成功、XIAO S3バイナリー生成成功。USB実機との往復・実際のブラウザー権限選択は未検証。

## USBプロトコル v1

115200設定、ASCII改行区切り。S3の時刻は起動後の64bitマイクロ秒。USBは同一PCの直列ストリームを前提とする。

| PC → S3 | 応答・動作 |
|---|---|
| `HELLO` | 消灯・解除し `PING-LIGHTS 1`。調光対応版は続けて `CAPS PWM8` |
| `SYNC id` | `TIME id device_us`。解除中でも照会可能 |
| `ARM` | 消灯・予約破棄・ID初期化し `ARMED` |
| `PING id` | 有効セッションのみ `PONG id`。heartbeatを更新 |
| `AT id device_us mask hold_ms` | `QUEUED id`。mask=0消灯/1左/2右/3両方、保持1〜2000ms |
| `STOP` | 即時消灯・予約破棄し `STOPPED`。セッションは維持 |
| `LEVEL id device_us left right hold_ms` | 調光対応版のみ。`QUEUED id`。left/rightは0〜255（255は常時点灯）、保持1〜2000ms |

予約は最大32件、未来500msまで、IDは増加必須。過去の予約・不正入力・キュー満杯は解除する。実行が5ms超遅れた場合も破棄・解除する。heartbeatは200ms周期、ブラウザーは応答なし600ms超で停止・MUTE。PCの描画・タイマーが止まっても、S3単独の監視で消灯する。USB返答の送信待ちは0msとし、PCが読まなくても消灯処理を妨げない。

PCは接続時5回の時計照会から最小往復時間を選び、その後2秒ごとに補正する。往復20msを超える時計サンプルは採用しない。音声出力時刻は`getOutputTimestamp()`を優先し、まだ有効でなければAudioContextの遅延推定を使う。連続再生は音声時計の200ms先から開始する。手動トリガーはライト接続時に基準35ms先、音だけなら12ms先へ予約し、光を早める設定・負の校正値では必要な余裕を追加する。ライトの遠い予約はPCで保持し、実行予定まで200ms以内でS3へ転送する。予約の余裕と入力から実出力までの実測遅延は異なる。実装根拠: [Chrome Web Serial](https://developer.chrome.com/docs/capabilities/serial)、[Espressif USB CDC](https://docs.espressif.com/projects/arduino-esp32/en/latest/tutorials/cdc_dfu_flash.html)。

時計照会の片道非対称・出力ドライバー・LED回路の応答は実測校正が必要。負荷時の精度、会場の長時間安定性、ブラウザーが背景化したときの停止を組立後に確認する。

時計サンプルを10秒以上更新できない場合もPC側で停止・MUTEに移行する。C++模擬試験では9時間相当の64bit時刻を使用して折返しがないことも確認したが、実時間の連続運転試験とは別である。
