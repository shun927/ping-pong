# 印刷データ — eSUN PLA-Basic / Ender-3 V3

## 今使うファイル

- **[Ping_Ender3V3_eSUN_PLABasic_READY.3mf](Ping_Ender3V3_eSUN_PLABasic_READY.3mf)**：全5プレートを保存したプロジェクト。
- [esun-ready-gcode/](esun-ready-gcode)：上の設定から生成した5個のG-code。
- [検査記録](esun-ready-gcode/verification.json)。検査合格は実機への適合・印刷成功を保証しない。

対象は **Ender-3 V3（SE/KE/Plusではない）・0.4mmノズル・スムーズPEI・eSUN PLA-Basic**。
保存設定はノズル220℃、ベッド60℃、積層0.2mm、外周4本、25% gyroid、上下5層。
流量比0.98・最大体積流量8mm³/sは開始値で、実機校正は未実施。

## 印刷前

1. 実機・ノズル・材料・プレート種類が上記と同じか確認。
2. コネクター・USB・LED座・基板固定の試験片を先に印刷して確認。
3. 本体を印刷する前に配置とプレビューを確認。高さ超過などの警告が出たら停止して調べる。

5プレート・本体6個＋試験片4個。推定合計20時間42分36秒・403.44g。
実際の造形・嵌合・材料温度の検証済みとは扱わない。印刷開始や送信はこの整理では行っていない。

## 元データと履歴

- [現行STLとFusion](../../../hardware/shibasai2026/enclosure/README.md)：中央v10・キューブ無加工アクリルv9。
- [ender3-v3-pla/](ender3-v3-pla)：個別8種類の未スライス準備データ。READY版ではない。
- [旧Generic PLAの記録（復元用ZIP内）](../../recovery/cleanup-20261022.zip#entry=output%2Fshibasai2026%2Fprint%2Farchive%2Fgeneric-pla%2FPRINT_HISTORY.md)：旧3MF・65℃ベッド設定・旧G-code。今回使うファイルと混ぜない。

2026-10-22にフォルダーだけ整理。現在のeSUN用3MF・G-codeの内容は変更していない。
