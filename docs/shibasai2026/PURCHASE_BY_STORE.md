# 芝祭2026・購入先別リスト

2026-10-16。購入済み・手持ち分は重複購入しない。**今回のLED増光候補を含む注文用リスト**。KiCad/Fusionは増光対応前なので、この表だけで増光回路を組まない。[増光の選定と必要な設計変更](LED_BRIGHTNESS_OPTIONS.md)、[基準構成](WIRED_PARTS_LIST.md)。

## 秋月で買うもの

| 品名・リンク | 買う数 | 用途 |
|---|---:|---|
| [114742・白色スター基板LED](https://akizukidenshi.com/catalog/g/g114742/) | 3個 | 左右＋予備1 |
| **[108816・100Ω 1W MFU100F100RB](https://akizukidenshi.com/catalog/g/g108816/)** | **100本袋×1** | 増光用。2本並列/灯、左右で4本使用。1本ずつでの比較も可能 |
| **[105054・20PB020-01025ヒートシンク](https://akizukidenshi.com/catalog/g/g105054/)** | **2個** | LED裏面の放熱。上板の取付構造は要変更 |
| **[106910・HY-910放熱用接着剤10g](https://akizukidenshi.com/catalog/g/g106910/)** | **1個** | LEDアルミ基板裏面→ヒートシンク。アクリルには使わない |
| [118205・5V2A DCケーブル付き電源](https://akizukidenshi.com/catalog/g/g118205/) | 1個 | センタープラス5.5/2.1mm |
| [117108・22234パネルDCジャック](https://akizukidenshi.com/catalog/g/g117108/) | 1個 | 中央箱の外部5V入力 |
| [104303・AZ0526ユニバーサル基板](https://akizukidenshi.com/catalog/g/g104303/) | 1枚 | 予備1枚は任意 |
| [110270・47µF16V](https://akizukidenshi.com/catalog/g/g110270/) | 1個 | LED電源の補助コンデンサー |
| [112628・MF-R050](https://akizukidenshi.com/catalog/g/g112628/) | 1個 | 入力保護 |
| [113012・丸形2芯シールド線3m](https://akizukidenshi.com/catalog/g/g113012/) | 3本 | 左右各1本＋予備／箱内の引込用 |
| [104285・FH-1x7SG/RHメスソケット](https://akizukidenshi.com/catalog/g/g104285/) | **2個** | ユーザー承認。XIAO用。高さ8.5mm対応、実物挿入性は確認 |
| [110099・FH-1x4SG/RHメスソケット](https://akizukidenshi.com/catalog/g/g110099/) | **2個** | ユーザー承認。5648 JP3用 |
| [100167・PH-1x40SGオスヘッダー](https://akizukidenshi.com/catalog/g/g100167/) | **1本** | ユーザー承認。7P×2＋4P×2＝22極分を分割。既に付属品があれば不要分を省く |
| [111640・AWG28内部線1m×10色](https://akizukidenshi.com/catalog/g/g111640/) | **1セット** | ユーザー承認。ユニバーサル基板の被覆ジャンパー用。外部3mケーブルとは別。PTC前の入力等には113012の余り芯を使う方針 |
| [106789・熱収縮3mm](https://akizukidenshi.com/catalog/g/g106789/) | 1本 | はんだ部の絶縁 |
| [106790・熱収縮6mm](https://akizukidenshi.com/catalog/g/g106790/) | 1本 | 端末絶縁・保持補助。ケーブル抜け止めの代わりにはしない |

増光対策の太字3品（抵抗・放熱器・放熱接着剤）は合計掲載760円＋送料。その他の価格・納期も注文画面で確認する。手持ち220Ωは最初の比較試験に残し、追加購入は不要。

## マルツで買うもの

| 品名・リンク | 買う数 | 用途 |
|---|---:|---|
| [Adafruit5648](https://www.marutsu.co.jp/pc/i/43224657/) | 2枚 | 中央の左右MOSFET。増光案でも維持 |
| [GB-MIC2PRSET・2極コネクターセット](https://www.marutsu.co.jp/pc/i/837981/) | 4セット | 箱側4口＋ケーブル両端4個。予備1セットは任意 |
| [S404-0310・樹脂用Pタイプ3×10](https://www.marutsu.co.jp/GoodsDetail.jsp?salesGoodsCode=3716988) | 50本袋×1 | 中央ふた＋左右上板、計12本 |
| [S404-0308・樹脂用Pタイプ3×8](https://www.marutsu.co.jp/GoodsDetail.jsp?salesGoodsCode=3716987) | 50本袋×1 | 基板取付2本 |
| [WN-4・ナイロン絶縁ワッシャー](https://www.marutsu.co.jp/pc/i/109919/) | 100枚袋×1 | 基板ねじ頭下、計2枚 |

5648・ねじの取寄せと在庫品の同梱待ちに注意。納期を最終確定したとは扱わない。

## Yahoo!ショッピングで買うもの

- [NSDpaint・乳半アクリル2mm厚100mm角](https://store.shopping.yahoo.co.jp/k-nsdpaint/k-board-acr2t-100.html)：必要10枚。練習・破損予備込みなら12枚。**すべて100mm角のまま使う。**
- [アクリサンデー接着剤30mL注入器付・ブリコ](https://store.shopping.yahoo.co.jp/hcbrico/01145618-131001.html)：1本。納期は注文画面を確認。

## 手持ち／未確定

PC、XIAO ESP32S3、MiniFuse2、220Ω抵抗、はんだごて、テスターは手持ち。DualSenseとヘッドホンの購入状況は未確認。USBデータケーブルも手持ちを確認。

結束バンド・滑り止め・L/Rと極性ラベル・作業用保護具は不足分だけ用意。新しい熱対策用の支持構造が確定するまで、放熱器用の追加ねじは指定しない。
