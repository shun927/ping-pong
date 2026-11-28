# 展示PCの起動

今回の芝祭ではPCを使用する。[pc_web/README.md](pc_web/README.md)からEdge／Chrome専用ウィンドウで起動する。音源・入力・自動演奏は共通Webを使用し、別のネイティブアプリは作らない。

中央S3は[有線ライト用ファームウェア](../firmware/wired_lights/README.md)、現在の構成は[芝祭2026版](../versions/shibasai2026/README.md)を参照。

旧esp_controller／esp_led_left／esp_led_right／pc_soundは今回使わないため、必要な考え方を[旧試作の要点](../docs/archive/PROTOTYPES_SUMMARY.md)へ集約し、元ソース・設定を[復元用ZIP](../output/recovery/cleanup-20261022.zip)へ保存して削除した。古いビルド出力と仮想環境は再生成物として削除している。旧GPIO・電源配線を現行S3へ適用しない。

