# 芝祭の照明制御マイコン比較

調査日: 2026-10-14。メーカー資料と国内販売ページを比較。購入・書込み・USB通信・点灯遅延・8時間安定性は未検証。現在のシステム図のPico Hは旧候補として残し、この比較だけで基板変更や購入は行わない。

## 条件

音はWindows PCからヘッドホンへ出す。マイコンはPCの命令をUSBで受信し、左右MOSFETの制御信号・PWM・予定時刻の点灯を担当する。手元入力はDualSenseであり、照明マイコンに直接ペアリングさせる要件はない。中央の制御箱1個から左右へ有線。将来のライト無線化は実測後に判断する。

## 国内候補の比較

価格は秋月の調査時税込掲載価格、送料別。購入時に在庫・価格・出荷日を再確認する。性能不足による不採用ではなく、今回の機能・組立・将来性を比較する。

| 候補 | 価格 | 利点 | 今回の扱い |
|---|---:|---|---|
| [XIAO RP2040 / 117044](https://akizukidenshi.com/catalog/g/g117044/) | 980円 | 小型、USB-C、11本のPWM対応GPIO。USB受信と左右制御に十分 | 芝祭の有線専用として有力。無線は搭載しない |
| [Pico H / 118085](https://akizukidenshi.com/catalog/g/g118085/) | 920円 | ヘッダー実装済み、GPIOに余裕。資料が揃う | 組立優先なら有力。XIAOより長い基板、Micro-B |
| [XIAO RP2350 / 129619](https://akizukidenshi.com/catalog/g/g129619/) | 1,100円 | 小型、RP2040より演算/メモリの余裕がある | 今回は追加性能を必要とせず、無線も搭載しない。強い変更理由なし |
| [Pico 2 / 129604](https://akizukidenshi.com/catalog/g/g129604/) | 990円 | RP2350、GPIOに余裕 | 手持ちなら使える。通常版はヘッダー実装作業。LED2灯のために上位性能は不要 |
| [XIAO ESP32C6 / 129481](https://akizukidenshi.com/catalog/g/g129481/) | 1,100円 | 小型、USB-C、USBシリアル、PWM、Wi-Fi/BLE。将来の無線試験にも使える | 将来性を含めた新規購入の第一推奨。芝祭は無線を使わず有線で検証する |
| [XIAO ESP32C3 / 117454](https://akizukidenshi.com/catalog/g/g117454/) | 1,080円 | 小型、USBシリアル、Wi-Fi/BLE、PWM | 十分使えるがC6との価格差20円。C6を優先。Bluetooth Classic対応とは扱わない |
| [XIAO ESP32S3 Sense / 118079](https://akizukidenshi.com/catalog/g/g118079/) | 2,660円 | USB、無線、豊富なメモリ。カメラ/マイク等の拡張 | 今回それらの追加機能は不要。販売ページは10月中旬入荷予定。通常のS3非Sense版の価格と混同しない |
| [Arduino Nano R4 ヘッダー付 / 131211](https://akizukidenshi.com/catalog/g/g131211/) | 2,860円 | USB-C、ヘッダー実装済み、5Vロジック、Arduino公式資料 | 今回は価格増に見合う必須機能がない。5V出力でもLEDをGPIOへ直接接続しない |

加えて [STM32 NUCLEO-L432KC](https://www.st.com/resource/en/data_brief/nucleo-l432kc.pdf) も確認。ST-LINK付きでデバッグに向くが、今回の2灯制御に必須ではなく、既存XIAO/ESP32系環境を置き換える利点が小さいため最終候補から外す。Arduino Nano Everyも確認し、Nano R4をArduino系の代表候補とした。

## メーカー資料

- [XIAO RP2040](https://wiki.seeedstudio.com/XIAO-RP2040/): USB、PWM、小型基板、3.3V GPIO。
- [Raspberry Pi Picoシリーズ](https://www.raspberrypi.com/products/raspberry-pi-pico/): Hのヘッダー、GPIO、PWM、無線の有無。非Wモデルに無線はない。
- [XIAO RP2350](https://wiki.seeedstudio.com/getting-started-xiao-rp2350/): 対応環境と書込み。RP2040用のバイナリを無条件に流用しない。
- [XIAO ESP32C6](https://wiki.seeedstudio.com/xiao_esp32c6_getting_started/): GPIO/PWM、USB、アンテナ、無線機能。
- [ESP32-C6 USB Serial/JTAG](https://docs.espressif.com/projects/esp-idf/en/stable/esp32c6/api-guides/usb-serial-jtag-console.html): USBシリアル通信。RP2040の汎用USB機能と同じではないが、今回のUSB受信には候補になる。接続中のスリープやリセット復帰は検証する。
- [XIAO ESP32C3](https://wiki.seeedstudio.com/XIAO_ESP32C3_Getting_Started/)、[XIAO ESP32S3](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/)、[Nano R4](https://docs.arduino.cc/hardware/nano-r4/)。

## 推奨

将来の無線ライトも見据えて新しく1台買うなら、**XIAO ESP32C6** を第一推奨とする。RP2040との差は掲載価格で120円。芝祭ではUSB通信と有線LEDだけを使い、無線を搭載していることと、展示で無線採用することを分ける。手持ちのRP2040/Pico等があれば、それを流用して先に有線を完成させる。買い替えを必須にしない。

この判断は価格と将来の用途を重視した推奨で、C6の点灯精度がRP2040より高いと実測した結論ではない。芝祭だけに絞って小型・無線なしで作るならXIAO RP2040も同等に妥当。

既存のplatformio.iniにはseeed_xiao_esp32c6環境がある。ただし自作BLE HIDコントローラー用の旧試作であり、PC→照明受信ファームウェアの実装済み証拠ではない。ピン番号・起動時消灯・USB再接続・予定イベント取消・ウォッチドッグを照明用として設計し直す。

## 精度・電源の共通注意

CPUのMHzやタイマーの公称分解能だけで押下→発音→点灯の実際のずれは決まらない。Windows、USBの受信、音声出力の遅延、マイコンとの時計合わせがある。PCは予定時刻を送信し、マイコン側で発光を予約する方式を検証する。受信して即点灯するだけの方式と比較し、数値は実機測定まで未確定。

Pico/XIAO等のマイコン用5V端子に外部LED電源を無条件につながない。芝祭の初期構成はUSB給電のマイコン＋外部5VのLED、共通GNDを維持する。MOSFETと直列抵抗はどの候補でも必要。無線化の際は電池・アンテナ配置・遅延・通信途絶・時計同期を別に検証する。
