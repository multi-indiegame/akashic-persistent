---
"@multi-indiegame/akashic-persistent": major
"@multi-indiegame/akashic-persistent-plugin": major
---

`endCycle()` を `endGame()` に置き換えた

- `endGame()` は、ゲームが正常に終わったことを実行基盤へ申告してから、`g.game.terminateGame()` でゲームを止める。申告はアクティブインスタンスからだけ送り、ゲームはどのインスタンスでも止める。`endCycle()` を呼んでいたゲームは `endGame()` に書き換え、全インスタンスで実行される処理の中で呼ぶ
- `g.game.external.persistent` の `endCycle` を `endGame` に、`PersistentBackend#endCycle()` を `PersistentBackend#endGame()` に改めた。実行基盤は `backend.endGame()` を実装する
