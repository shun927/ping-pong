# 制作資料の入口

作品全体の[制作計画](PROJECT_PLAN.md)、共通の研究・比較資料と、展示バージョン固有の資料を分ける。日付付きの検査・比較は実機合格や購入完了を意味しない。

## 芝祭2026版の資料

**[バージョン全体の入口](../versions/shibasai2026/README.md)** ／ [芝祭資料一覧](shibasai2026/README.md)

| 内容 | 資料 |
|---|---|
| 現状・残作業 | [制作計画](PROJECT_PLAN.md) |
| 展示条件・チェックリスト | [芝祭フェーズ](shibasai2026/SHIBASAI_PHASE.md) |
| 発注・不足品の確認 | [購入先別リスト](shibasai2026/PURCHASE_BY_STORE.md) ／ [部品の詳細](shibasai2026/WIRED_PARTS_LIST.md) |
| 基板の穴番号・配線 | [104303配置](shibasai2026/BOARD_104303_LAYOUT.md) |
| 回路の確認 | [電気解析](shibasai2026/ELECTRICAL_AUDIT_104303.md) ／ [KiCad](../hardware/shibasai2026/kicad/README.md) |
| 芝祭の箱・キューブ | [筐体STL一覧](../hardware/shibasai2026/enclosure/README.md) |
| 印刷データ | [eSUN PLA-Basic版](../output/shibasai2026/print/PRINT_READY.md) |
| アクリルの組立 | [無加工100角カバー](shibasai2026/ACRYLIC_COVER_ASSEMBLY.md) |
| PCの起動・調整 | [展示アプリ](shibasai2026/PC_APP.md) ／ [ランチャー](../standalone/pc_web/README.md) |
| DualSenseの操作 | [操作表](CONTROLLER_OPERATIONS.md) |
| S3書込み・点灯試験 | [有線ファーム](../firmware/wired_lights/README.md) |

## 検討資料・履歴

- [LED明るさ対策](shibasai2026/LED_BRIGHTNESS_OPTIONS.md)：変更案。現行220Ωの回路・CADとは区別する。
- [ハード計画](hardware/HARDWARE_PLAN.md)、[コントローラー比較](hardware/CONTROLLER_SELECTION.md)、[マイコン比較](hardware/MCU_COMPARISON.md)：採用前の案も含む。
- [無線版](shibasai2026/WIRELESS_VERSION.md)、[無線試験手順](../tools/wireless_probe/README.md)、[10/15測定](shibasai2026/WIRELESS_TEST_20261015.md)：今回の中央有線版とは別。
- [研究資料](research/EXHIBITION_RESEARCH.md)、[UIレビュー](reviews/design-qa.md)、[初期音素材レビュー](../audit/REVIEW.md)。
- [旧試作の要点](archive/PROTOTYPES_SUMMARY.md)、[旧設計の復元案内](../hardware/archive/README.md)。旧構成の部品・GPIO・穴番号を現行へ流用しない。
- Webの[内部設計](../web/ARCHITECTURE.md)と[入力仕様](../web/INPUT_PROTOCOL.md)は実装の近くで管理する。

## 保存ルール

- 現行の仕様・進捗は制作計画へ。変更履歴を並べた旧索引を現行仕様の入口にしない。
- 芝祭の購入・配線・展示説明はshibasai2026、共通の比較はhardware、研究はresearch、検査記録はreviewsへ。
- 展示バージョンの入口はversions、芝祭ハードはhardware/shibasai2026、メーカー原本はhardware/libraryへ。
- 成果物はoutput、画面の確認写真はaudit/screenshotsへ。実行用の音素材はweb内から動かさない。
- 実行コマンドは、指定がなければプロジェクト直下から実行する。

旧資料の必要事項は現行計画と旧試作の要点へ統合し、元データは復元用ZIPへ集約した。以前の移動記録は履歴として残すが、現在ファイルがない場合は[整理記録](reviews/cleanup-20261022.json)のZIP内パスとハッシュで照合する。
