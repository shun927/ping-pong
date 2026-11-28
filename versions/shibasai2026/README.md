# ping-pong — 芝祭2026版

対象：2026年10月31日・11月1日の芝祭。**製作・実機確認中の展示バージョン**。完成版・ソフト凍結済みという意味ではない。

## この版の構成

- Windows PCで音を再生し、DualSenseで操作。
- MiniFuse 2から1人用の有線ヘッドホンへ出力。
- USB接続の中央XIAO ESP32S3から、2芯ケーブルで左右LEDキューブを制御。
- キューブは約10cm角の乳半アクリル、電源はコンセント給電。
- 無線ライト、電池、スピーカー、PCなしの構成はこの版の基本構成に含めない。

## データを開く

| 分類 | 場所 |
|---|---|
| 芝祭の仕様・購入・配線・組立 | [docs/shibasai2026](../../docs/shibasai2026/README.md) |
| 芝祭のKiCad・Fusion・STL | [hardware/shibasai2026](../../hardware/shibasai2026/README.md) |
| 芝祭の印刷用データ | [output/shibasai2026](../../output/shibasai2026/README.md) |
| 制作進捗・残作業 | [制作計画](../../docs/PROJECT_PLAN.md) |

## この版で使用する共通ソフト

| ソフト | 場所 |
|---|---|
| PC画面・音源・コントローラー入力 | [web](../../web/ARCHITECTURE.md) |
| PC起動・復帰 | [standalone/pc_web](../../standalone/pc_web/README.md) |
| 中央S3の有線ライト制御 | [firmware/wired_lights](../../firmware/wired_lights/README.md) |
| DualSenseの操作表 | [操作説明](../../docs/CONTROLLER_OPERATIONS.md) |

実行ファイルを複製して「芝祭専用」と共通版の二重管理にはしない。ソフトは上記を参照するため、現時点で内容を凍結したスナップショットではない。[構成の参照一覧](version.json)のパスはプロジェクト直下基準。

## 管理ルール

芝祭向けの変更は資料・ハード・出力のshibasai2026フォルダーに記録する。共通音源・入力処理の変更と、芝祭の機材/配置/調整を区別する。旧案は各archiveに残し、後続の展示版は別の版名で追加する。
