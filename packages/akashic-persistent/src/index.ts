import {
    DroppedEntry,
    ScoreRecordPatch,
    normalizeRecordPatch,
    readLimit,
} from "@multi-indiegame/akashic-scoreboard";
import { EXTERNAL_KEY, PersistentExternal } from "./protocol";

export { PERSISTENT_MODE } from "./protocol";
export {
    DEFAULT_LIMITS,
    DropReason,
    DroppedEntry,
    RECORD_KEY_PATTERN,
    ScoreValue,
    ScoreRecordPatch,
    ScoreboardLimits,
    isValidRecordKey,
} from "@multi-indiegame/akashic-scoreboard";

/*
 * WHY: lib に DOM を含めていないので console の型が無い。設定ミスを知らせる
 * 警告にだけ使うので、必要な形だけをここで宣言する。
 */
declare const console: { warn?: (...data: unknown[]) => void } | undefined;

function findExternal(): PersistentExternal | null {
    const external = g.game.external as { [key: string]: unknown } | undefined;
    if (!external) {
        return null;
    }
    const found = external[EXTERNAL_KEY] as PersistentExternal | undefined;
    if (
        !found ||
        typeof found.endGame !== "function" ||
        typeof found.setSnapshotPlayRecord !== "function" ||
        typeof found.setSnapshotPlayerRecord !== "function"
    ) {
        return null;
    }
    return found;
}

/**
 * 申告元をアクティブインスタンスに限る。
 *
 * WHY: パッシブインスタンスの申告は手元で書き換えられる恐れがある。終了の
 * 申告はプレイを終えるので、誰か 1 人の画面から通ると全員のゲームが止まる。
 * **この判定はライブラリが持つ**ので、実行基盤が external をどこに生やすかに
 * 関わらず指針が保たれる。
 */
function isActiveInstance(): boolean {
    const game = g.game as unknown as { isActiveInstance?: () => boolean };
    if (typeof game.isActiveInstance !== "function") {
        return false;
    }
    return game.isActiveInstance();
}

function canDetectActiveInstance(): boolean {
    const game = g.game as unknown as { isActiveInstance?: () => boolean };
    return typeof game.isActiveInstance === "function";
}

/**
 * 呼び出しを実行基盤へ渡してよいときに、external を返す。
 *
 * WHY: 判定できないときは渡さない。通らないほうが、アクティブでない
 * インスタンスからの申告が通るよりよい
 */
function activeExternal(): PersistentExternal | null {
    const external = findExternal();
    if (!external) {
        return null;
    }
    if (!canDetectActiveInstance()) {
        warnIfCannotDetect();
        return null;
    }
    if (!isActiveInstance()) {
        return null;
    }
    return external;
}

/**
 * このインスタンスから終了の申告やスナップショット成績の記録ができるか。
 *
 * **結果はローカル。** 同じ実行基盤の上でも、アクティブインスタンスでは true、
 * プレイヤーの画面では false ということがある。記録に関する表示を出すかどうかの
 * ようなローカルな判断にだけ使い、**ゲーム状態をこれで分岐させないこと**。
 */
export function isSupported(): boolean {
    return isActiveInstance() && findExternal() !== null;
}

/**
 * ゲームを正常に終える。
 *
 * 実行基盤へ正常に終わったことを申告してから、`g.game.terminateGame()` で
 * このインスタンスのゲームを止める。対応している実行基盤は、このプレイの
 * 記録を確定し、ゲームを最初から動かし直す。次のゲームにはこのゲームの状態を
 * 引き継がない。結果を残すには、呼ぶ前に `@multi-indiegame/akashic-scoreboard`
 * で記録しておくこと。
 *
 * **全インスタンスで実行される処理の中で呼ぶこと。** 申告はアクティブ
 * インスタンスからだけ送られ、ゲームはどのインスタンスでも止まる。
 * 結果は返らず、呼んだら待たずに返る。
 */
export function endGame(): void {
    const external = activeExternal();
    if (external) {
        external.endGame();
    }
    // WHY: 実行基盤が対応していなくても止める。対応の有無で分けると、
    // インスタンスによって止まる・止まらないが分かれ、ゲームの状態が食い違う。
    // 申告を先にするのは、申告のない終了を実行基盤がエラーとして扱えるようにするため
    g.game.terminateGame();
}

/**
 * 一度警告した内容。
 *
 * WHY: 素のオブジェクトにしないのは、キー名に `__proto__` のような文字列が
 * 来るため。配列にしないのは、警告のたびに全体を走査すると、破棄が大量に
 * 出たときにゲームのループを止めてしまうため。
 */
const _warnedKeys: { [mark: string]: true } = Object.create(null);
let _warnedCount = 0;

/** 控える警告の数。これを超えると同じ内容でも繰り返し出る */
const MAX_WARNED_MARKS = 256;

/**
 * 相手ごとに、これまで記録したキー。
 *
 * WHY: キー数の上限は積み上がった記録全体に掛かる。控えずに 1 回の記録ごとに
 * 数えると、既にあるキーへの上書きが「新しいキー」に見えて捨てられる。
 *
 * WHY: 素のオブジェクトにしないのは、playerId に `__proto__` のような名前が
 * 来たときに継承したプロパティへ当たるのを避けるため。
 */
const _sentKeys: { [subject: string]: { [key: string]: true } } =
    Object.create(null);

let _sentCount = 0;

/**
 * スナップショット成績のうち、プレイヤーごとの記録を更新する。
 *
 * `playerId` は、そのプレイヤーについてコンテンツが観測している in-game playerId
 * （`ev.player.id` の値）を渡すこと。それが誰かを決めるのは実行基盤で、
 * ライブラリは文字列として渡すだけ。
 *
 * 同じキーを後から書くと上書きされ、`null` を渡すとそのキーを消す。記録は
 * 最新の値として扱われ、過去の値は残らない。
 *
 * **アクティブインスタンスに通らない分岐の中に置くと記録されない。**
 * 結果は返らず、呼んだら待たずに返る。
 */
export function setSnapshotPlayerRecord(
    playerId: string,
    patch: ScoreRecordPatch,
): void {
    if (typeof playerId !== "string" || playerId === "") {
        return;
    }
    const external = activeExternal();
    if (!external) {
        return;
    }
    if (playerId.length > readLimit(external.limits, "playerIdLength")) {
        warnLongPlayerId();
        return;
    }
    const reported = normalize(external, patch, "player:" + playerId);
    if (!reported) {
        return;
    }
    external.setSnapshotPlayerRecord(playerId, reported.record);
    remember(reported.subject, reported.known, reported.record);
}

/**
 * スナップショット成績のうち、プレイヤーに紐づかないプレイ自体の記録を更新する。
 *
 * 扱いは {@link setSnapshotPlayerRecord} と同じ。
 */
export function setSnapshotPlayRecord(patch: ScoreRecordPatch): void {
    const external = activeExternal();
    if (!external) {
        return;
    }
    const reported = normalize(external, patch, "play");
    if (!reported) {
        return;
    }
    external.setSnapshotPlayRecord(reported.record);
    remember(reported.subject, reported.known, reported.record);
}

function normalize(
    external: PersistentExternal,
    patch: ScoreRecordPatch,
    subject: string,
): {
    record: ScoreRecordPatch;
    subject: string;
    known: { [key: string]: true };
} | null {
    const existing = _sentKeys[subject];
    const known = existing ?? (Object.create(null) as { [key: string]: true });
    const normalized = normalizeRecordPatch(patch, external.limits, known);
    warnDropped(normalized.dropped);
    // 捨てられて空になった差分は送らない。知らせるのは warnDropped が済ませている
    if (isEmpty(normalized.record)) {
        return null;
    }
    // WHY: 実行基盤も同じ数で打ち切る。ここで送っても記録されない
    if (
        !existing &&
        addedKeys(known, normalized.record).length > 0 &&
        _sentCount >= readLimit(external.limits, "subjectsPerPlay")
    ) {
        warnDropped([{ key: subject, reason: "TooManySubjects" }]);
        return null;
    }
    return { record: normalized.record, subject: subject, known: known };
}

/**
 * この記録で新しく増えるキー。相手の数を数えてよいかの判定に使う。
 *
 * WHY: キーを消すだけの記録では相手の記録が増えないので、相手の枠も要らない。
 */
function addedKeys(
    known: { [key: string]: true },
    record: ScoreRecordPatch,
): string[] {
    const added: string[] = [];
    const keys = Object.keys(record);
    for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (record[key] !== null && known[key] !== true) {
            added.push(key);
        }
    }
    return added;
}

function remember(
    subject: string,
    known: { [key: string]: true },
    record: ScoreRecordPatch,
): void {
    const keys = Object.keys(record);
    for (let i = 0; i < keys.length; i++) {
        if (record[keys[i]] === null) {
            delete known[keys[i]];
        } else {
            known[keys[i]] = true;
        }
    }
    const stored = _sentKeys[subject] !== undefined;
    // WHY: 記録が 1 つも残らない相手は控えない。実行基盤も枠を手放すので、
    // 控え続けると数え方がずれる
    if (Object.keys(known).length > 0) {
        if (!stored) {
            _sentKeys[subject] = known;
            _sentCount++;
        }
    } else if (stored) {
        delete _sentKeys[subject];
        _sentCount--;
    }
}

function isEmpty(record: ScoreRecordPatch): boolean {
    for (const key in record) {
        if (Object.prototype.hasOwnProperty.call(record, key)) {
            return false;
        }
    }
    return true;
}

/**
 * WHY: ライブラリが既定外の値を告知なしに破棄すると、投稿者の動作確認に支障が出るので警告する。
 * 同じキーで繰り返し警告しても新しい情報は無いので、キーごとに一度だけにする。
 */
function warnDropped(dropped: DroppedEntry[]): void {
    if (dropped.length === 0) {
        return;
    }
    if (typeof console === "undefined" || !console || !console.warn) {
        return;
    }
    for (let i = 0; i < dropped.length; i++) {
        const entry = dropped[i];
        const mark = entry.key + ":" + entry.reason;
        if (_warnedKeys[mark] === true) {
            continue;
        }
        if (_warnedCount < MAX_WARNED_MARKS) {
            _warnedKeys[mark] = true;
            _warnedCount++;
        }
        console.warn(
            "[akashic-persistent] 既定外の値だったため、記録せずに破棄しました " +
                "(key: " +
                entry.key +
                ", reason: " +
                entry.reason +
                ")",
        );
    }
}

let _warnedAboutLongPlayerId = false;

/**
 * WHY: 長すぎる playerId は実行基盤が相手として扱わない。黙って落ちると、
 * 投稿者は記録されない理由にたどり着けない。
 */
function warnLongPlayerId(): void {
    if (_warnedAboutLongPlayerId) {
        return;
    }
    _warnedAboutLongPlayerId = true;
    if (typeof console !== "undefined" && console && console.warn) {
        console.warn(
            "[akashic-persistent] playerId が長すぎるため記録しませんでした。" +
                "ev.player.id の値をそのまま渡してください。",
        );
    }
}

let _warnedAboutDetection = false;

/**
 * WHY: 本ライブラリはアクティブインスタンスか判定するAPIの存在を前提としている。
 * 動作しない致命的問題は警告で知らせる。
 */
function warnIfCannotDetect(): void {
    if (_warnedAboutDetection) {
        return;
    }
    _warnedAboutDetection = true;
    if (typeof console !== "undefined" && console && console.warn) {
        console.warn(
            "[akashic-persistent] この実行基盤では g.game.isActiveInstance() が" +
                "使えないため、終了の申告とスナップショット成績の記録を行いません。" +
                "Akashic Engine の版を上げてください。",
        );
    }
}
