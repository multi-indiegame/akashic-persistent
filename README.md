# akashic-persistent

常時起動型のゲームを扱う [Akashic Engine](https://akashic-games.github.io/) 拡張。

常時起動型のゲームは、時間で打ち切られずに動き続け、止まったときも保存したスナップショットから続きを動かします。この拡張を使うと、ゲームはサイクルの区切りを申告して最初からやり直したり、いまの状態をスナップショット成績として実行基盤の画面に出したりできます。

## パッケージ

| パッケージ                                                                       | 使う人           | 内容                                                   |
| -------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------ |
| [@multi-indiegame/akashic-persistent](packages/akashic-persistent)               | ゲーム開発者     | コンテンツに入れる拡張ライブラリ                       |
| [@multi-indiegame/akashic-persistent-plugin](packages/akashic-persistent-plugin) | 実行基盤の開発者 | 区切りの申告とスナップショット成績を受け取るプラグイン |

## 設計の指針

**申告を受け付けるのはアクティブインスタンスからだけです。** 区切りの申告はプレイを終えるので、プレイヤーの画面から申告できないようにしています。

**スナップショット成績は最新の値だけを持ちます。** 値の形と上限は [akashic-scoreboard](https://github.com/multi-indiegame/akashic-scoreboard) の記録と同じです。サイクルの結果を残すには akashic-scoreboard を使います。

**区切りで何をするかを決めるのは実行基盤です。** この拡張が求める効果は [@multi-indiegame/akashic-persistent-plugin](packages/akashic-persistent-plugin) にまとめています。

## 開発

```sh
npm install
npm run build
npm run format
```

## 仕様

[akashic-external-protocol](https://github.com/multi-indiegame/akashic-external-protocol) に従います。

## ライセンス

MIT
