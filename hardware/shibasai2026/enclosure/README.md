# 現行筐体：中央コネクター対応v10＋無加工アクリル・キューブv9

Fusion保存先：**ping-pong/芝祭2026**

[現行データ・コネクター試験片](connector-v10/README.md) ／ [中央Fusion](connector-v10/Control_connectors_v10.f3d) ／ [中央背面](connector-v10/control-rear.png)

[キューブ現行データ](acrylic-v9/README.md) ／ [キューブFusion](acrylic-v9/Cube_uncut100_v9.f3d) ／ [段差付き上板](acrylic-v9/stepped-deck.png) ／ [LED受け座（形状共通）](led-seat.png)

- 中央S3_104303_コネクター適合_v10
- キューブ土台_無加工アクリル100角_v9（底箱はコネクター適合v8と共通）

KiCadはK4。XIAOはUSB直挿し、W8は左支柱回避。基板ねじ固定v9の構造を維持し、現行v10でコネクター穴を改善。旧中央v8/v9とキューブv7の本体は印刷しない。

## 印刷するもの

| STL | 数 |
|---|---:|
| connector-v10/01_Control_body_USB_DIRECT_TRIAL.stl | 1（基板穴・コネクターの確認後） |
| mount-v9/02_Control_lid.stl | 1 |
| connector-v10/01_Cube_base_DIRECT_TRIAL_PRINT_TWO.stl | 2 |
| acrylic-v9/02_LED_deck_UNCUT100_STEPPED_PRINT_TWO.stl | 2 |
| connector-v10/08_Connector_cutout_fit_TRIAL.stl | MIC・回り止め付きDC用。先に1 |
| compact-v8/05_USB_fit_coupon_TRIAL.stl | USB16×12mm用。先に1 |
| 06_OS2020_fit_coupon_TRIAL.stl | LEDの座20.6/21.0/21.2mm用。先に1 |
| mount-v9/07_PCB_mount_fit_coupon_TRIAL.stl | 基板取付2穴・ねじ用。先に1 |

8種類。試験片を除く本体は計6個。旧03_PCB_horizontal_retainerは印刷しない。PCB・電子部品・参考配線・アクリルは印刷しない。
STLは部品単体座標、単位mm。Fusion画面では組立位置に表示。

## 変更点と未確認

- キューブのLED座は星形OS2020用、φ21.2×深さ0.6mmへ変更。両側にφ3mm配線穴と極性マーク。旧四角い座の上板は使わない。
- [LED台座の詳細・放熱上の注意](../../../docs/shibasai2026/CUBE_OS2020.md)。星形モデルは寸法再現で、実物嵌合・最終固定・温度は未確認。

- 中央は110×100×37mm＋ふた3mm。本体はv10、ふたは形状共通のmount-v9版を使用。
- 別体押さえを廃止。基板の既存2穴を使い、箱一体の径6mm・高さ8mm支柱へねじ止め。穴位置・径は実物未確認なので07試験片で先に照合する。
- USBの口は箱外面から約3.23mm、内面から約0.83mm内側。開口16×12mm、中心Y42.73/Z25.95mm。
- USB開口・周囲壁、MIC/DCの穴をFusionで検査。12×7mmの仮プラグの接近空間と箱に交差なし。
- **USBプラグの実物外形は未確認。試験片で確認してから本体を最終印刷。**
- MICは図面のM16×1を基にφ16.4mmへ変更。DCはφ8.4／二面幅7.2mmの回り止め付きへ変更。壁厚2.4mm。いずれも印刷余裕込みの試作値、08試験片で現物確認。旧04の丸いDC穴は使わない。
- 基板下面から床まで名目8mm。外周ガイドは残すが、ねじ締結部に上下保持の隙間は設けない。
- 基板固定は3×8mm×2本（S404-0308）＋ナイロンワッシャーWN-4×2枚。中央ふた＋左右上板は3×10mm×12本（S404-0310）。[購入指定](../../../docs/shibasai2026/WIRED_PARTS_LIST.md#ねじの購入指定2026-10-15)。基板固定後にソケットへモジュールを挿す。

LED用MICコネクターは背面壁に固定し、基板から**箱内の線**でつなぐ。DCジャックも同様。
配線の3D表示は取り回しの参考で、実際の線長・曲げ・接点位置までの保証ではない。
LED＋は220Ω経由、LED−戻りは5648のOut。−戻りを常時GNDへつながない。

[詳しい筐体仕様](../../../docs/shibasai2026/ENCLOSURE_104303_DIRECT.md) ／ [穴番号・組立](../../../docs/shibasai2026/BOARD_104303_LAYOUT.md)。
