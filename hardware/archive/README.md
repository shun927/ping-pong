# 旧設計の要点・復元

旧KiCad K1〜K3、103232基板、旧中央箱・キューブ・交換パネルのデータは、2026-10-22に[復元用ZIP](../../output/recovery/cleanup-20261022.zip)へまとめ、個別フォルダーを削除した。[旧試作の要点](../../docs/archive/PROTOTYPES_SUMMARY.md)に変更理由を集約している。

現行は[芝祭2026ハード](../shibasai2026/README.md)。現行生成処理で参照するcompact-v8等の元データ・共通ヘルパー、メーカー原本は削除しない。Adafruit 5648のEagle原本は `hardware/library/vendor/adafruit/5648.brd` と `5648.sch` へ移した。

ZIP内の各ファイルはプロジェクト直下からの元の相対パスで保存。[整理記録](../../docs/reviews/cleanup-20261022.json)に各SHA-256とZIPのSHA-256を記録した。復元は別のフォルダーへ展開して必要なものだけ取り出し、現行データを上書きしない。
