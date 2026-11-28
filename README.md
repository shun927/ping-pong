# ping-pong

**左右の音と光の「ずれ」を演奏する体験型インスタレーション**

ヘッドホンの左右から交互に打球音が聞こえ、机の上の左右のキューブが光る。演奏者がコントローラーで「光の関係」と「時間差」を動かすと、光だけが反対側で光ったり、音より先に／遅れて光ったりする。*何が起きたかは分かるのに、自分の知覚を信用できない* 状態をつくる作品。

展示：芝祭2026（2026/10/31・11/1）

| 操作画面 | ハードウェア |
|---|---|
| ![操作画面](docs/images/app.png) | ![制御箱とキューブ](docs/images/hardware.jpg) |

## システム構成

![システム構成](docs/images/system.png)

- **PC（Web）**：Web Audio で音を鳴らし、Web Serial で中央マイコンへ「点灯の時刻予約」を送る。DualSense は Gamepad API。
- **中央制御箱**：XIAO ESP32S3 が PC と時計を合わせ、予約時刻に左右の LED を点灯。通信が途切れたら消灯。
- **キューブ**：乳半アクリル 100 角＋白色 LED。2 芯ケーブルで制御箱と接続。

| 光の関係 | 光り方 |
|---|---|
| 同期 | 音と同じ側が光る |
| 左右反転 | 音と反対側が光る |
| ランダム | 左右が音と無関係に光る |

操作モードは **作者／体験者／自動** の 3 種類。詳細は [DualSense 操作表](docs/CONTROLLER_OPERATIONS.md)。

## 使用技術

JavaScript（Web Audio / Web Serial / Gamepad API / PWA）・C++（Arduino-ESP32 / PlatformIO）・Python・KiCad・Fusion・3D プリント

## クイックスタート

```powershell
python standalone/pc_web/serve.py 4173 web
```

ブラウザー（Edge / Chrome）で `http://127.0.0.1:4173/` を開く。ハードがなくても「PC試聴」モードで音と画面上の光を確認できる。

テスト：

```powershell
node --test web/*.test.cjs
```

ファームウェアの書き込み・実機調整は [firmware/wired_lights](firmware/wired_lights/README.md)、展示 PC の起動・復帰は [standalone/pc_web](standalone/pc_web/README.md)。

## フォルダー構成

| フォルダー | 内容 |
|---|---|
| [`web/`](web/ARCHITECTURE.md) | PC 画面・音源・入力・照明通信（本体） |
| [`firmware/wired_lights/`](firmware/wired_lights/README.md) | 中央 ESP32S3 の有線 LED 制御 |
| [`firmware/wireless_probe/`](firmware/wireless_probe/README.md) | 無線構成の実験用ファーム |
| [`standalone/pc_web/`](standalone/pc_web/README.md) | 展示 PC の起動・自動起動・復帰スクリプト |
| [`hardware/shibasai2026/`](hardware/shibasai2026/README.md) | KiCad 回路・Fusion 筐体・STL |
| [`docs/`](docs/README.md) | 制作計画・仕様・購入・配線・組立 |
| [`versions/`](versions/README.md) | 展示バージョンごとの入口 |
| `tools/` | CAD・印刷・検査用のスクリプト |
| `audit/` | 音声・UI の検証スクリプト |

芝祭2026版の全体像は **[versions/shibasai2026](versions/shibasai2026/README.md)**、現状と残作業は [制作計画](docs/PROJECT_PLAN.md) から辿れる。

> レビュー記録・スクリーンショット・生成済み音声／G-code・復元用 ZIP・第三者 CAD 原本などはローカルのみで管理しており、リポジトリには含めていない（[.gitignore](.gitignore) 参照）。一部の資料内リンクはそれらを指している。

## 制作

[shun927](https://github.com/shun927) — コンセプト・音・ソフトウェア・回路・筐体設計・組立（実装の多くは AI エージェントと協働）
