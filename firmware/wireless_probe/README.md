# XIAO ESP32S3 / ESP32C6 無線照明プローブ

同じファームウェアを左右2台へ書き込み、PCツールがIPで左右を区別する。独立した試験用コードで、本番照明・旧BLEコントローラーの代替ではない。

- [準備・測定手順](../../tools/wireless_probe/README.md)
- [構成比較・判定基準・電源の注意](../../docs/shibasai2026/WIRELESS_VERSION.md)

既定は `xiao_s3_probe`（XIAO ESP32S3）。`xiao_c6_probe` はC6用として残す。基板の種類と環境名を合わせ、バイナリーを混用しない。

UDP8889、ローカルの信頼できるネットワーク専用。認証・暗号化された制御プロトコルではない。GPIO出力は **S3: D1（GPIO2）／C6: D2（GPIO2）**、MOSFET入力用。PWM調光は未実装。S3ではGPIO3のストラップ用途を避け、C6のアンテナ切替処理も実行しない。S3は付属アンテナを取り付ける。

## 試験プロトコル

ASCII、1パケット1命令。`session` はPCが試験ごとに生成する非ゼロ32bit整数、`seq` はPCで増加する番号。時刻は受信機の起動後マイクロ秒で、ブラウザのAudioContext時刻ではない。

| 命令 | 応答・動作 |
|---|---|
| `ARM session seq` | 消灯・予約取消・カウンターリセット後 `ARMED session seq`。新しい試験を明示開始 |
| `PING session seq` | `PONG session seq receive_us send_us`。時計合わせと通信維持 |
| `FIRE session seq target_us width_us` | 受付時 `QUEUED session seq receive_us target_us`、GPIO更新後 `FIRED session seq target_us actual_us` |
| `STOP session seq` | 即消灯・予約取消後 `STOPPED session seq accepted fired late duplicates watchdogs` |

ARM後は同じ送信IP・ポート・sessionの命令だけを処理する。FIREは連番の重複・逆順を捨て、遅刻5ms超・先読み200ms超・幅1〜100ms以外を拒否する。`target_us=0` は即時点灯モード。予約枠は8、連打・重なりを伴う本番演奏用キューではない。PC試験ではイベント間隔100〜500ms、`lead+pulse < interval` に制限する。

有効通信が1秒途切れるかWi-Fiが切断すると予約を取消し、消灯・DISARM状態へ移る。再接続しただけでは点灯しない。監視は同じ処理ループで行うため、CPU／処理全体が固まった場合に保証する独立したハード安全回路ではない。

`FIRED` の時刻はGPIO操作直後に取得したソフト時刻で、電気波形や光センサーの測定ではない。現在は1ms待ちを含むループで点灯予約を確認し、その遅れ自体をログへ出す。C6のハードウェアタイマーによる最終精度を証明するものではない。

## 確認状態（2026-10-14）

2026-10-15: S3対応を追加し、S3・C6両環境の完全ビルド成功。S3はRAM 46,440バイト、アプリFlash 902,618バイト。PC測定ツールの自動テスト14件も成功。以下のC6の数値・確認経緯は履歴として保持する。

S3用SDKに空／欠落ファイルがあったため、同じArduino 3.3.8の公式配布物からビルド定義と132ファイルを復旧した。空ファイルは `.empty-before-ping-s3-repair` としてバックアップし、非空ファイルは変更していない。ツールチェーンも元データへの参照に統一した。Windowsのレジストリ・ルーター・マイコンの設定は変更していない。

ESP32-C6のSDK適合に加え、PlatformIOの完全なリンク・バイナリー生成に成功。RAM 42,796バイト、アプリFlash 959,016バイト。既存依存を利用し自動更新を避ける `tools/wireless_probe/build.ps1` でも再確認した。

現在生成したバイナリーはSSID未設定のためWi-Fi通信が無効。ローカル設定を入力して再ビルドしてから使用する。XIAOは手持ち3台、まず受信2台＋予備1台。現在USB接続できないため、実機書込み・通信・点灯は未実施。ビルド成功と実際の音光同期は別々に確認する。
