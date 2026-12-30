import {
    EXTERNAL_KEY,
    PersistentExternal,
    UNTRUSTED_SIGNATURE,
} from "@multi-indiegame/akashic-persistent/protocol";
import type { ObjectSignature } from "@multi-indiegame/akashic-scoreboard/protocol";
import {
    RejectedRecordEntry,
    ScoreRecordPatch,
    ScoreRecordSubject,
    ScoreboardLimits,
    ScoreboardPlugin,
} from "@multi-indiegame/akashic-scoreboard-plugin";

export {
    EXTERNAL_KEY,
    PERSISTENT_MODE,
    PersistentExternal,
} from "@multi-indiegame/akashic-persistent/protocol";
export {
    DEFAULT_LIMITS,
    RejectedRecordEntry,
    ScoreRecordPatch,
    ScoreRecordSubject,
    ScoreValue,
    ScoreboardLimits,
} from "@multi-indiegame/akashic-scoreboard-plugin";

/**
 * 実行基盤が実装する側。
 *
 * ゲームが終わったあとに何をするか、スナップショット成績をどこに持ち誰に見せるかは、
 * すべて実装側の責務。このプラグインは呼び出しを橋渡しするだけで、セキュリティ
 * 境界ではない（PROTOCOL.md 8 章）。
 */
export interface PersistentBackend {
    /**
     * ゲームが正常に終わったことの申告を受け取る。
     *
     * 1 つのプレイで何度も呼ばれうる。2 回目以降をどう扱うかは実装が決める。
     */
    endGame(): void;
    /**
     * スナップショット成績の差分を受け取る。
     *
     * 同じキーを後から受け取ったら上書きし、値が `null` ならそのキーを消すこと。
     *
     * `rejected` は形が合わずに破棄された値。**黙って消さずログに残すこと。**
     * 投稿者から「値は送っているのに記録されない」と問われたときに、ここが
     * 唯一の手がかりになる。
     */
    record(
        subject: ScoreRecordSubject,
        patch: ScoreRecordPatch,
        rejected: RejectedRecordEntry[],
    ): void;
}

export interface PersistentPluginParameterObject {
    backend: PersistentBackend;
    /**
     * スナップショット成績に課す上限。省略すると拡張ライブラリの既定値が使われる。
     *
     * ここで指定した値はコンテンツ側からも読めるので、ライブラリが送る前の
     * 段階でも同じ上限で揃う。ただし**最終的な判定はこのプラグインが行う**ので、
     * 上限が渡らない実行基盤でも守られる。
     */
    limits?: ScoreboardLimits;
}

/**
 * アクティブインスタンスの `g.game.external.persistent` を組み立てる。
 *
 * WHY: 拡張ライブラリ自身が `g.game.isActiveInstance()` でアクティブ
 * インスタンスからの呼び出しに絞っているため、生える場所の取り決めには
 * 依存しない。それでもアクティブ側にだけ生やすのを勧める。生やさなければ、
 * パッシブ側で余計な処理も通信も起きない。
 */
export class PersistentPlugin {
    name: string = EXTERNAL_KEY;
    untrustedSignature: ObjectSignature = UNTRUSTED_SIGNATURE;
    _backend: PersistentBackend;
    /**
     * WHY: スナップショット成績は scoreboard と同じ形の記録なので、値の検証、
     * 上限の判定、相手ごとのキーの控えを scoreboard のプラグインに任せる
     */
    _records: ScoreboardPlugin;

    constructor(param: PersistentPluginParameterObject) {
        this._backend = param.backend;
        this._records = new ScoreboardPlugin({
            limits: param.limits,
            backend: {
                record: (subject, patch, rejected) =>
                    this._backend.record(subject, patch, rejected),
            },
        });
    }

    /**
     * `externalValue` に載せるオブジェクトを返す。
     *
     * headless-driver の `RunnerV3` では、ここで返した値がアクティブ
     * インスタンスの `g.game.external.persistent` になる。
     */
    createExternal(): PersistentExternal {
        const records = this._records.createExternal();
        const external: PersistentExternal = {
            endGame: () => {
                try {
                    this._backend.endGame();
                } catch (_err) {
                    // WHY: 実行基盤の都合でコンテンツの進行を止めない
                }
            },
            setSnapshotPlayRecord: (patch) => records.setPlayRecord(patch),
            setSnapshotPlayerRecord: (playerId, patch) =>
                records.setPlayerRecord(playerId, patch),
        };
        if (records.limits) {
            external.limits = records.limits;
        }
        return external;
    }
}
