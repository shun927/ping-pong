# 部品モデル原本

普段開くのは [現行KiCad](../shibasai2026/kicad/README.md)。ここは出典保管用。

- vendor/seeed/：[Seeed公式機構資料](https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/) のSTEP・同梱画像。
- vendor/adafruit/：[Adafruit公式CAD](https://github.com/adafruit/Adafruit_CAD_Parts/tree/main/5648%20MOSFET%20Driver) の5648 STEP。
- vendor/normalized/：原本を拡大縮小せず、原点・向きだけ合わせたコピー。変換行列も保存。
- vendor/model-coordinate-inspection.json：原本の外形・穴中心の読み取り記録。

現行KiCadには必要モデルを同梱し、この場所に表示が依存しないようにした。XIAO14穴・5648 JP3の穴中心を照合済み。出典とハッシュは現行の verification/model-audit.json。

抵抗・コンデンサー・PTCはメーカーCADではなく、指定型番の寸法から再構成したもの。

## 公開リポジトリについて

`vendor/` と、Seeed の XIAO STEP から作る `kicad/models/xiao-official.step`・`kicad/verification/board-for-fusion.step` は再配布条件が明確でないためリポジトリに含めていない。KiCad の 3D 表示に必要な場合は、上記リンクから原本を `vendor/` に置き、`tools/kicad/normalize_vendor_models.py` → `tools/kicad/build_shibasai.py` で再生成する。

Adafruit 5648 の STEP（`kicad/models/5648-official.step`）は [Adafruit_CAD_Parts](https://github.com/adafruit/Adafruit_CAD_Parts)（MIT License, © Adafruit Industries）由来。
