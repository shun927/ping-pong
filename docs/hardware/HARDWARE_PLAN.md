# ハード構成の判断

2026-10-22整理。旧候補を重ねて現行仕様に見せないため、確定事項だけをまとめる。

芝祭はWindows PC＋DualSense＋MiniFuse 2＋1人用有線ヘッドホン、中央XIAO ESP32S3＋左右2芯LEDキューブ。PCなし・無線・電池・スピーカーは別工程。現行基板は104303、KiCad K4、中央筐体v10、無加工アクリルのキューブv9。

- [現行の部品表](../shibasai2026/WIRED_PARTS_LIST.md)と[購入先別リスト](../shibasai2026/PURCHASE_BY_STORE.md)を発注・不足品照合の基準にする。
- [回路・配線](../shibasai2026/BOARD_104303_LAYOUT.md)、[電気解析](../shibasai2026/ELECTRICAL_AUDIT_104303.md)、[現行ハード](../../hardware/shibasai2026/README.md)を製作基準にする。
- LEDの明るさ/PWMは今回変更しない。[増光候補](../shibasai2026/LED_BRIGHTNESS_OPTIONS.md)は現物確認と図面更新が必要な別案。
- USB／Bluetoothの入力遅延、光と音の誤差、電流・温度、8時間運転は実機確認が必要。データシートやビルド成功だけで合格としない。

比較の根拠は[コントローラー選定](CONTROLLER_SELECTION.md)、[マイコン比較](MCU_COMPARISON.md)に残す。Pico・C6・自作コントローラー・旧3台構成などの過去案は[旧試作の要点](../archive/PROTOTYPES_SUMMARY.md)へ集約し、詳細は復元用ZIPへ保存した。以前の機材案をそのまま購入指示にしない。
