# @multi-indiegame/akashic-persistent-plugin

常時起動型のゲームが [@multi-indiegame/akashic-persistent](../akashic-persistent) で申告するゲームの終了とスナップショット成績を、コンテンツ実行基盤が受け取るためのプラグイン。

実行基盤の開発者向けです。ゲームを作る方は [@multi-indiegame/akashic-persistent](../akashic-persistent) を使ってください。

## インストール

```sh
npm install @multi-indiegame/akashic-persistent-plugin
```

## 組み込み方

**常時起動型のプレイで、アクティブインスタンスの `g.game.external.persistent` に入れます。** headless-driver の `RunnerV3` では `externalValue` に渡します。

```typescript
import {
  PERSISTENT_MODE,
  PersistentPlugin,
} from "@multi-indiegame/akashic-persistent-plugin";

const plugin = new PersistentPlugin({
  backend: {
    endGame() {
      // このプレイを終えて、ゲームを最初から動かし直す
      closeAndRestart(playId);
    },
    record(subject, patch, rejected) {
      for (const entry of rejected) {
        console.warn("スナップショット成績の値を破棄しました", entry);
      }
      // subject は { kind: "play" } か { kind: "player", playerId }
      mergeSnapshotScore(playId, subject, patch);
    },
  },
});

const runner = new RunnerV3({
  executionMode: "active",
  externalValue: { persistent: plugin.createExternal() },
  // ...
});
```

常時起動型のゲームは、`game.json` の `environment.nicolive.supportedModes` に `PERSISTENT_MODE`（`"multi_persistent"`）だけを書いて宣言しています。起動時に送る `":akashic"` の `start` メッセージでは、`parameters.mode` を `PERSISTENT_MODE` にしてください。

実行基盤からコンテンツへの通知はありません。

## 実行基盤が満たすこと

`supportedModes` に `PERSISTENT_MODE` を書いたゲームを受け入れる実行基盤は、次を満たしてください。

- **時間でプレイを打ち切らない。** 参加者がいなくなっても動かし続ける
- 止めたプレイを再開するときは、最初からやり直さず、playlog と保存されたスナップショットから続きを動かす

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md) 6.B の「実効化」として、この拡張は次を求めます。

- 終了の申告を受け入れたら、そのプレイを終え、ゲームを最初から動かし直す。新しいゲームには、前のゲームの状態もスナップショット成績も引き継がない
- スナップショット成績を受け入れたら、マージした最新の値を、そのプレイが続いている間、参加者が見られるようにする

## 受け取った値の扱い

- `playerId` は、実行基盤がコンテンツへ申告している in-game playerId です。コンテンツが渡した文字列なので、実在の参加者とは限りません
- スナップショット成績の値は、コンテンツが申告した検証していない値です。string はテキストとしてエスケープしてください
- 名前の公開に同意していないプレイヤーの記録を、アカウント名やアカウントを特定できる id と結び付けて表示しないでください
- 再開でゲームを追いつかせている間の呼び出しは、受け入れないでください。ゲームが同じ処理をやり直すので、申告済みの終了やスナップショット成績がもう一度届きます

## ゲームが止まるとき

コンテンツは、終了を申告した直後に `g.game.terminateGame()` でゲームを止めます。以後、アクティブインスタンスのゲームは進みません。

Akashic Engine は、アセットを読み込めなかったときにも `g.game.terminateGame()` を呼びます。申告のないまま止まったゲームをどう扱うかは、実行基盤が決めてください。

## API

### `new PersistentPlugin({ backend, limits })`

| 項目                                       | 内容                                                                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `backend.endGame()`                        | 終了の申告で呼ばれる。1 つのプレイで何度も呼ばれることがある                                                           |
| `backend.record(subject, patch, rejected)` | スナップショット成績の差分で呼ばれる。同じキーは上書きし、値が `null` ならそのキーを消す。`rejected` はログに残す      |
| `limits`                                   | スナップショット成績に課す上限。省略すると既定値。形は `@multi-indiegame/akashic-scoreboard-plugin` の `limits` と同じ |

`backend` が例外を出しても、コンテンツの進行は止まりません。

### `plugin.createExternal()`

`g.game.external.persistent` に入れるオブジェクトを返します。

## ライセンス

MIT
