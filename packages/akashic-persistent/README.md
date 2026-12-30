# @multi-indiegame/akashic-persistent

常時起動型のゲームから、実行基盤へゲームの終了とスナップショット成績を申告するための Akashic Engine 拡張ライブラリ（コンテンツ側）。

常時起動型のゲームは、時間で打ち切られずに動き続けます。止まったときも、実行基盤が保存したスナップショットから続きを動かします。このライブラリを使うと、ゲームは「ここでゲームが終わった」と申告して最初から動かし直してもらったり、「いまのプレイヤーごとの状態」を実行基盤の画面に出したりできます。

## 使い分け

| やりたいこと                                           | 使うもの                                                                                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| ゲームを終え、最初から動かし直してもらう               | このライブラリの `endGame()`                                                                             |
| いまの状態（所持金、レベルなど）を最新の値として見せる | このライブラリの `setSnapshotPlayerRecord()` / `setSnapshotPlayRecord()`                                 |
| ゲームの結果を記録し、統計として残す                   | [@multi-indiegame/akashic-scoreboard](https://www.npmjs.com/package/@multi-indiegame/akashic-scoreboard) |

スナップショット成績は上書きされ、過去の値は残りません。ゲームの結果を残すときは、`endGame()` を呼ぶ前に `@multi-indiegame/akashic-scoreboard` で記録してください。

## インストール

```sh
akashic install @multi-indiegame/akashic-persistent
```

`game.json` に次が入っていれば成功です。

```jsonc
"environment": {
  "external": {
    "persistent": "0"
  }
}
```

## 常時起動型であることを宣言する

`game.json` の `environment.nicolive.supportedModes` に **`"multi_persistent"` だけを書きます。**

```jsonc
"environment": {
  "nicolive": {
    "supportedModes": ["multi_persistent"]
  }
}
```

ほかのモードと並べて書くことはできません。対応していない実行基盤は、このゲームを起動しません。

起動時に `":akashic"` から届く `start` メッセージの `parameters.mode` は `"multi_persistent"` になります。`mode === "multi"` で処理を分けているゲームは、`"multi_persistent"` も同じように扱ってください。

## 使い方

```javascript
const persistent = require("@multi-indiegame/akashic-persistent");

// プレイヤーごとの、いまの状態
persistent.setSnapshotPlayerRecord(playerId, { gold: 1200, level: 5 });

// プレイヤーに紐づかない、プレイ自体の状態
persistent.setSnapshotPlayRecord({ day: 12, weather: "rain" });

// ゲームを終える。実行基盤はこのプレイを終えて、ゲームを最初から動かし直す
persistent.endGame();
```

同じキーを後から書くと上書きされ、`null` を渡すとそのキーを消します。

```javascript
persistent.setSnapshotPlayerRecord(playerId, { gold: 3000 }); // 上書き
persistent.setSnapshotPlayerRecord(playerId, { level: null }); // 削除
```

`playerId` は、そのプレイヤーについてコンテンツが観測している in-game playerId（`ev.player.id` の値）を渡してください。

## ゲームを終える

`endGame()` は、ゲームが正常に終わったことを実行基盤へ申告してから、`g.game.terminateGame()` でゲームを止めます。対応している実行基盤は、このプレイの記録を確定し、ゲームを最初から動かし直します。

`endGame()` を呼ばないゲームは、終わりなく動き続けます。

ゲームを止めるときは、`g.game.terminateGame()` を直接呼ばずに `endGame()` を使ってください。Akashic Engine はアセットを読み込めなかったときにも `g.game.terminateGame()` を呼ぶため、申告のないまま止まったゲームを、実行基盤はエラーで止まったものとして扱うことがあります。その場合、記録は残りません。

## 全インスタンスで実行される処理の中で呼ぶ

**終了の申告とスナップショット成績の記録は、アクティブインスタンスで呼ばれたときだけ実行基盤へ送られます。** プレイヤーの画面（パッシブインスタンス）で呼んでも申告されません。

一方で `endGame()` は、どのインスタンスで呼んでも、そのインスタンスのゲームを止めます。

```javascript
// 申告されない。この分岐はプレイヤーの画面でしか通らず、そのプレイヤーの画面だけが止まる
if (player.id === g.game.selfId) {
  persistent.endGame();
}
```

```javascript
// 申告される。このコードは全インスタンスで実行されるため、アクティブインスタンスでの実行で申告され、
// すべてのインスタンスで同じ時点にゲームが止まる
scene.onMessage.add((ev) => {
  if (ev.data && ev.data.finished) {
    persistent.endGame();
  }
});
```

## スナップショットを保存する

実行基盤は、止まったゲームを最後に保存したスナップショットから再開します。**スナップショットを保存しないと、再開のたびにプレイの最初から追いつき直すことになり、実行基盤によっては止められます。** `g.game.requestSaveSnapshot()` で定期的に保存してください。

```javascript
function main(param) {
  // 再開したときは param.snapshot に保存した値が入っている
  const state = param.snapshot
    ? JSON.parse(JSON.stringify(param.snapshot.state))
    : { players: {} };

  // ...

  scene.onUpdate.add(() => {
    if (g.game.age > 0 && g.game.age % 1800 === 0) {
      g.game.requestSaveSnapshot(() => ({
        snapshot: { state: JSON.parse(JSON.stringify(state)) },
      }));
    }
  });
}
```

`param.snapshot` は書き換えず、複製してから使ってください。実行基盤によっては、保存済みのスナップショットまで書き換わります。

保存の間隔と、保存が途絶えたゲームをいつ止めるかは実行基盤が決めます。使う実行基盤の説明を確かめてください。

## 止まっていた間の時間

実行基盤がゲームを止めていた間、ゲームの中の時間（`g.game.age`）は進みません。再開すると、止まった時点の続きから動きます。実際の時刻に合わせたい処理は、ゲームの中で扱ってください。

## API

### `endGame()`

ゲームを正常に終えます。実行基盤へ申告してから、`g.game.terminateGame()` でこのインスタンスのゲームを止めます。止めたあと、このインスタンスではゲームが進みません。

対応している実行基盤は、このプレイを終えて記録を確定し、ゲームを最初から動かし直します。次のゲームには、このゲームの状態もスナップショット成績も引き継がれません。

対応していない実行基盤でも、ゲームは止まります。

### `setSnapshotPlayerRecord(playerId, patch)`

スナップショット成績のうち、プレイヤーごとの記録を更新します。

### `setSnapshotPlayRecord(patch)`

スナップショット成績のうち、プレイヤーに関係しないプレイ自体の記録を更新します。扱いは `setSnapshotPlayerRecord` と同じです。

### `isSupported()`

このインスタンスから終了の申告やスナップショット成績の記録ができるかを返します。

**結果はローカルです。** 同じ実行基盤の上でも、アクティブインスタンスでは `true`、プレイヤーの画面では `false` になります。表示を出すかどうかのようなローカルな判断にだけ使い、ゲーム状態をこれで分岐させないでください。

対応していない実行基盤（素の `akashic serve` や Akashic の headless runner）では `false` になり、`endGame()` はゲームを止めるだけ、ほかの関数は何もしません。例外は出ません。

## 記録できる値

キー名・値の型・上限は [@multi-indiegame/akashic-scoreboard の「記録できる値」](https://github.com/multi-indiegame/akashic-scoreboard/tree/main/packages/akashic-scoreboard#記録できる値)と同じです。上限はスナップショット成績と scoreboard の記録で別々に数えます。

形に合わない値はそのキーだけが破棄され、コンソールに警告が出ます。

## 動作確認

`akashic serve` はこの拡張に対応していないため、終了の申告とスナップショット成績の動作は確かめられません。`endGame()` はゲームを止め、ほかの関数は何もせずに戻るので、ゲームのほかの部分は `akashic serve` で確かめられます。

## 実行基盤を作る方は

[@multi-indiegame/akashic-persistent-plugin](../akashic-persistent-plugin) を参照してください。

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
