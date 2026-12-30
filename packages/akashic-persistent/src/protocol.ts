/**
 * g にも DOM にも触れない層。コンテンツ側パッケージと実行基盤向けパッケージの
 * 双方がこのファイルだけを共有する。
 *
 * 仕様: https://github.com/multi-indiegame/akashic-external-protocol/blob/main/PROTOCOL.md
 */
import type {
    ObjectSignature,
    ScoreRecordPatch,
    ScoreboardLimits,
} from "@multi-indiegame/akashic-scoreboard/protocol";

/** `g.game.external` 上のキー */
export const EXTERNAL_KEY = "persistent";

/**
 * `game.json` の `environment.nicolive.supportedModes` に書く値。
 *
 * WHY: 終わりなく動き続けることを前提にしたゲームは、決まった時間で終える
 * 実行基盤では意図どおりに動かない。他のモードと並べずにこの値だけを書くと、
 * 対応していない実行基盤は起動を断る。
 */
export const PERSISTENT_MODE = "multi_persistent";

/**
 * `g.game.external.persistent` に生えるオブジェクト。
 *
 * WHY: 結果を返す口を置かない。呼び出しが通るのはアクティブインスタンス
 * だけで、そこに結果を知らせる相手がいない。
 *
 * WHY: スナップショット成績の記録は scoreboard と同じ形にする。値の形と
 * 上限の規則を 2 つの拡張で揃え、どちらかだけが変わることのないようにする。
 */
export interface PersistentExternal {
    /** ゲームが正常に終わったことを申告する */
    endGame: () => void;
    /** スナップショット成績のうち、プレイ自体の記録を更新する */
    setSnapshotPlayRecord: (patch: ScoreRecordPatch) => void;
    /** スナップショット成績のうち、プレイヤーごとの記録を更新する */
    setSnapshotPlayerRecord: (
        playerId: string,
        patch: ScoreRecordPatch,
    ) => void;
    /** 実行基盤が課すスナップショット成績の上限。渡ってこなければ既定値を使う */
    limits?: ScoreboardLimits;
}

/**
 * `untrusted: true` の実行基盤で関数呼び出しを橋渡しするためのメタデータ。
 *
 * この拡張は結果を返さないので callbackProp は無い。`limits` は関数ではないため
 * 橋渡しの対象外で、渡らない実行基盤では既定値が使われる。
 */
export const UNTRUSTED_SIGNATURE: ObjectSignature = {
    type: "object",
    content: {
        endGame: { type: "function", callbackProp: null },
        setSnapshotPlayRecord: { type: "function", callbackProp: null },
        setSnapshotPlayerRecord: { type: "function", callbackProp: null },
    },
};
