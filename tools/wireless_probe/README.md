# 無線ライトの試験手順

## 今の状態（2026-10-15）

ルーターなしでESP32-S3を親機にした実機1台試験を実施。[結果はこちら](../../docs/shibasai2026/WIRELESS_TEST_20261015.md)。USB給電、命令はWi-Fi経由。即時40/40、20・50ms予約は各36/40、100ms予約は40/40。まだ本番合格ではない。

基板は親機試験プログラムの状態。PCは元のWi-Fiへ復帰済み。1台試験なら `probe.py --left 192.168.4.1` とし、`--right` を省略できる。左右差は測れない。

親機用は `xiao_s3_ap_probe`、通常のルーターにつなぐ受信機用は `xiao_s3_probe`。モードを混用しない。PC側の一時切替・復帰は `router-free-test.py --allow-network-switch --output 新しい保存先` で行う。実行前に接続変更を許可し、元のWi-Fiへ復帰できる環境で使う。

## 専用ルーターで2台を測る次工程

1. BUFFALO WXR-2533DHPで作品専用の2.4GHz Wi-Fiを用意。WANは未接続、PCはLAN端子へ。持込み利用規則を確認する。
2. **XIAO ESP32S3を2台、付属アンテナ付きで使用**。下のWi-Fi設定・ビルドを行い、実機のポート確認後に1台ずつ書込む。
3. 左右のIPを指定して `run-test.ps1` を実行。LEDなしで通信を測る。

既定のビルドは **S3用** に変更済み。C6用も別環境で保存。ルーター設定・実機書込みは自動で行わない。

確認済み: S3・C6・S3親機の完全ビルド成功、PC測定ツールの自動テスト15件成功。通常受信機用のWi-Fi設定は未入力。親機用の設定は生成し、1台への書込み・実通信を実施した。

これは通信・点灯予約の独立した実験ツール。本番Webに接続せず、音源は変更しない。構成・比較・判定基準は [無線版の計画](../../docs/shibasai2026/WIRELESS_VERSION.md)。**まだ実機確認済みではない。**

## マイコンだけで始める今回の試験

今回用意できる基板はXIAO ESP32S3が2台以上、アンテナあり。まず左右の受信機に2台使う。LED・抵抗・MOSFET・外装はまだ不要。S3のD1（GPIO2）へ何もつながなくても、通信・時計合わせ・GPIO更新のソフト処理時刻を測定できる。実発光の試験ではない。以前のC6 ×3台という想定とは区別する。

最初は2台ともPCのUSBにつないで給電し、USB経由ではなくWi-Fi経由で通信する。その後、既製USB電源に移して実距離を試す。基板だけを不安定な金属面に置かず、導電部のない台へ置く。

2026-10-14: 完全ビルドとバイナリー生成に成功。既存のローカル依存を利用し、自動更新を止める [build.ps1](build.ps1) を追加した。現時点のビルドはSSID未設定なので、Wi-Fi通信は無効。実機書込みは未実施。

## 用意するもの

- Windows PC、Python 3.10以上（標準ライブラリーだけを使用）。
- XIAO ESP32S3 2台、付属アンテナ、USB給電。左右とも同じS3用ファームウェアを使用。C6を使う場合は環境名を明示して別ビルドする。
- PCと2台がつながる2.4GHz AP。既存ルーターを優先。Windowsホットスポットは利用可能か確認してから自分で設定する。インターネット接続は不要。
- 後の点灯試験で追加: 各箱のLED・電流制限抵抗・MOSFET・LED用5V電源。通信だけの試験には不要。詳細は無線版の計画の安全事項を読む。
- 後の光学確認用のスマホ。周囲に人がいる場合は点滅を試験することを知らせる。小音量・低輝度から開始し、不快感があれば停止する。

## 1. 受信機の準備

プロジェクト直下から次を実行し、PC上でSSIDとパスワードを入力する。パスワード入力は非表示。このチャットに送らない。既存の設定ファイルは上書きしない。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/wireless_probe/configure-wifi.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File tools/wireless_probe/build.ps1
```

通常のWPAパスフレーズ（8〜63 UTF-8バイト）を想定し、学校のEnterprise認証やログイン画面が必要なWi-Fiはこの試験設定では使えない。2.4GHzの私用ルーター等を使う。SSID設定はローカルの `firmware/wireless_probe/include/wifi_credentials.h` に保存される（平文相当の設定であり暗号化保管ではない）。実値は共有・コミットしない。生成バイナリーにも認証情報が含まれるので配布しない。

手作業で設定する場合は `wifi_credentials.example.h` を同じ場所の `wifi_credentials.h` としてコピーして編集できる。通常のPlatformIO環境が正常なら次でもビルド可能だが、このPCでは自動更新を避ける上記スクリプトを優先する。

```powershell
pio run --project-dir firmware/wireless_probe --environment xiao_s3_probe
```

正常にビルドできてから、**手元の実機とポートを確認して**1台ずつ書込む。ツールは自動では書込まない。

```powershell
# COM番号は例。実際の番号に置き換える。
pio run --project-dir firmware/wireless_probe --environment xiao_s3_probe --target upload --upload-port COM5
pio device monitor --port COM5 --baud 115200
```

表示される `Probe IP:` を左右それぞれ記録し、PCも同じルーターにつなぐ。S3の出力は **D1（GPIO2）**、C6はD2（GPIO2）。内蔵LEDは試験出力に使わない。S3は付属アンテナを取り付け、C6固有のアンテナ切替ピン処理は行わない。省電力はオフ。

C6用をビルドする場合のみ `build.ps1 -Board xiao_c6_probe` を指定する。C6用バイナリーをS3へ書き込まない。

## 2. PCから測る

まずは次のスクリプトを実行し、左右のIPを入力する。Python実行ファイルを選び、結果の保存先も自動で新しく作る。通常は音を出さない。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File tools/wireless_probe/run-test.ps1
```

即時点灯と比較する場合は `-Mode immediate`、予約20msなら `-LeadMs 20`、録画確認音を使うときだけ `-AudioReference` を付ける。

`python` が使えない場合は、インストール済みPython実行ファイルの絶対パスで起動する。IPは例なので置き換える。左右には異なるIPを指定する。保存先は毎回**新しいフォルダー**にする。既存結果には上書きしない。

```powershell
python tools/wireless_probe/probe.py --left 192.168.1.101 --right 192.168.1.102 --mode immediate --count 240 --label "1m-usb-controller" --output output/wireless/immediate-01
python tools/wireless_probe/probe.py --left 192.168.1.101 --right 192.168.1.102 --mode scheduled --lead-ms 50 --count 240 --label "1m-usb-controller" --output output/wireless/scheduled-50-01
```

240回を250ms間隔で送るため約1分＋時計合わせ時間。20回ごとに時計を再推定するため、校正中は点滅が休む。これは卓球ラリーの演奏ではなく試験シーケンス。即時試験の左右パケットもPCから順に送るため、その送信差も結果に含まれる。

`--lead-ms 20`／`100`も比較する。1m→3m→5m、DualSense USB→Bluetooth、PC負荷の有無を `--label` に記録する。Windowsファイアウォールは無効にしない。通信できなければ接続AP、クライアント間通信の禁止設定、UDP8889への適切なプライベートネットワーク許可を確認する。

録画で音と光を比べる場合のみ、Windowsの任意オプションを使う。**音量を下げ、有線ヘッドホンが既定の音声出力になっていることを確認してから**実行する。

```powershell
python tools/wireless_probe/probe.py --left 192.168.1.101 --right 192.168.1.102 --count 240 --lead-ms 50 --audio-reference --label "camera-check" --output output/wireless/camera-01
```

10msの静かな確認音を左右点灯と同じPC予定時刻で再生要求する。Windows再生API・音声機器の遅れは含まれるが、ツールから正確な物理音声開始時刻は測れない。スマホの録画と合わせて使う。作品のMETAL／PING-PONGは鳴らさない。

## 3. 結果の見方

保存される `events.csv` は各イベントの左右別記録。`report.json` は集計・時計合わせ・終了時受信機カウンター・条件・経過時間。`--audio-reference` 時は確認用WAVも保存する。

| 項目 | 意味 |
|---|---|
| `ack_rtt_ms` | PCの送信→受付／拒否応答の往復。片道の光の遅れではない |
| `device_lateness_ms` | 受信機の予定時刻→GPIO更新直後のソフト時刻。光学測定ではない |
| `estimated_abs_target_error_ms` | 推定時計差でPCへ換算した目標との差の絶対値 |
| `estimated_lr_skew_ms` | 上記の時計推定を用いた左右差。真の左右差と断定しない |
| `lr_skew_with_clock_path_uncertainty_ms` | 左右差に各時計試料の往復経路の不確かさを加えた保守的な参考値。時計のドリフト／光学遅延は含まれない |
| `FIRED` | 受信機がGPIOをHIGHにしたと報告。LEDの実発光の証拠ではない |
| `TIMEOUT` | 応答なし。命令欠落か応答欠落かはこれだけで分からない |
| `LATE`／`REJECT`／`FULL`／`DISARMED` | 遅刻破棄、範囲外、予約満杯、通信断後の停止。成功に数えない |
| `device_counters` | 受信機の受付・実行・遅刻・重複・通信断回数。ACK損失との切り分けに使う。取得失敗なら未判定 |

エラーなく終了しても無線採用合格ではない。全体計画の仮目標、カウンター、動画、実際の操作感を併せて判断する。時計推定では経路の対称性を仮定し、最小往復試料を使用する。経路非対称性や校正間の時計ドリフトをなくす機能ではない。

## 4. 停止・障害・長時間

通常終了やCtrl+CではSTOPを試みる。プロセス強制終了でSTOPが届かなくても、受信機は有効通信が1秒途切れれば予約取消・消灯する。Wi-Fi切断検出時も消灯。先読み上限200msなので、切断直後に予約済み点灯が残る可能性がある。復帰後は新しい試験のARMまで停止を維持する。

AP停止・片側電源断・再投入も試し、消灯と復帰状態を動画で確認する。PC側も本番統合時には片側異常を検知して音を止める必要がある。このツールの音は予約済みの短い確認音のみで、本番の入力切断対策の代替ではない。

短時間試験に通ったら `--count 115200 --interval-ms 250` を新しい保存先で実施する。時計校正・タイムアウト分を含むため8時間より長くなる。記録の `duration_s` も確認する。これは規則点灯の負荷試験であり、本番の音響・手動操作・最終輝度での熱試験・翌日再起動は別途必要。

## 自動テスト

```powershell
python -m unittest discover -s tools/wireless_probe -v
```

時計計算、非対称経路の扱い、異常・重複・順序逆転・タイムアウト、CSV／JSON保存、STOP送信をメモリー上の応答で確認する。無線機器や音声の実性能を測るテストではない。認証情報・AP設定・既存Webを変更しない。
