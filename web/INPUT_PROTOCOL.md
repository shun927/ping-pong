# Input protocol

PC画面、将来の1台の無線コントローラー、スタンドアロン版が共通して使う論理コマンド。`input-protocol.js` が値を検証・正規化し、ブラウザでは `window.PingApp.handleInput(command)` が入口になる。

## Commands

### Trigger

```json
{ "type": "trigger", "channelId": "left", "strength": 1.0 }
```

- `channelId`: 現在は `left` または `right`
- `strength`: 0.0〜1.0。省略時は1.0、範囲外は丸める
- `source`: 任意の識別名。例: `interface`, `sequence`, `controller`
- `when`: ブラウザ内部専用のAudioContext時刻。無線では送らない

### Transport

```json
{ "type": "start" }
{ "type": "stop" }
{ "type": "mute", "value": true }
```

`stop` は左右の自動シーケンスを止める。`mute` は出力を無音にする。物理コントローラーには、誤操作しにくいMUTE操作を必ず割り当てる。

### Sound mode

```json
{ "type": "mode", "value": "METAL" }
{ "type": "mode", "value": "PINGPONG" }
```

### Output level

```json
{ "type": "level", "target": "master", "value": 65 }
{ "type": "level", "target": "METAL", "value": 100 }
{ "type": "level", "target": "PINGPONG", "value": 100 }
```

値は0〜100。ブラウザ側で聴感に近い二乗カーブへ変換する。

## 演奏操作（2026-10-17追加）

```json
{ "type": "phase", "value": "SPLIT" }
{ "type": "interval", "value": 250 }
{ "type": "offset", "value": -80 }
{ "type": "sync" }
```

`phase`はSYNC/SPLIT/CHAOS、`interval`は100〜1000ms、`offset`は−150〜＋150ms。
時間値は有限のnumberのみ受け付け、範囲内に丸めて整数化する。
offsetの負値は光を先行、正値は光を遅延させる演奏用パラメーター。
装置の同期校正とは分ける。`sync`はphase=SYNC、offset=0へ戻すが、再生状態・MUTE・音色・間隔・音量・機器校正は変えない。
時間差は次の点灯予約から反映する。光の関係切替とsyncでは未来の点灯予約を組み直し、音のシーケンスは継続する。

## Adapter rules（共通）

- 外部入力は音源関数を直接呼ばず、必ず `handleInput()` へ変換する。
- 未知のコマンド、未知のチャンネル、未知の音色は無視する。
- 無線パケットへブラウザ固有の時刻を入れない。必要なら受信時にスケジュールする。
- 通信断を検出したら `mute: true` または安全な停止へ落とす。
- 将来4ch化するときはコマンド形を変えず、`channelId` の候補を増やす。

## Planned controller message

マイコン側の最小メッセージも同じJSONを候補とする。ただし、遅延や帯域の実測後に短いバイナリ形式へ変えてもよい。意味と値域はこの文書に合わせる。
