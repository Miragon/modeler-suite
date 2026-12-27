/**
 * The host's side of the protocol: a backend, the place that keeps the files, behind a channel.
 * The server checks every path a page sends before the backend sees it, first as a path and then
 * against the host's rule of what a board may reach, and what a message holds before it reads
 * it: the page is the side that is not trusted. A path is checked as a text (`paths.ts` says
 * what that leaves to a backend).
 */
import { PathCheck, type FilesRule } from "./paths.js";
import { NewFiles } from "./new-files.js";
import type { DropReason } from "./port.js";
import {
  isBoardMessage,
  PROTOCOL,
  toBase64,
  type Channel,
  type ClientMessage,
  type HostMessage,
} from "./protocol.js";
import { type FilesBackend, WriteRefusal } from "./backend.js";
import {
  HIDDEN,
  OUTSIDE,
  type Asked,
  type MessageOf,
  type Reading,
  type Served,
  type Serving,
} from "./serving.js";

/** reads the backend is asked at once; those behind them wait in the order they came */
export const READS_AT_ONCE = 4;

/**
 * Requests of one page that may wait for their answer at one time, of every kind together. One
 * more is failed at once, so a page cannot make the server keep more than this.
 */
export const WAITING_LIMIT = 4096;

const NO_HELLO = "the page has not said hello";
const NO_SHOW = "this host cannot show a file";
const BUSY = "too many requests are waiting for this host";
const BUSY_SHOWS = "another file is being shown, try again in a moment";
export { HELD_FILES_LIMIT } from "./new-files.js";
/** the characters the edits that wait for their turn may hold together */
export const HELD_EDITS_LIMIT = 32 * 1024 * 1024;
/**
 * The edits of one page that may wait for their turn at one time, of every path together. One
 * more is not kept, neither its text nor a place in the line: when the writes of its path
 * settled it is an edit the place did not take.
 */
export const WAITING_EDITS_LIMIT = 4096;
/** files that may wait to be shown behind the one that is being shown */
export const SHOWS_WAITING = 1;

/**
 * One page's server: the answer to each message, on what the server keeps of the page
 */
class FilesServer {
  readonly #serving: Serving;
  readonly #newFiles: NewFiles;

  constructor(serving: Serving) {
    this.#serving = serving;
    this.#newFiles = new NewFiles(serving, {
      fail: (requestId, message) => this.#fail(requestId, message),
      admit: (requestId) => this.#admit(requestId),
      leave: (life) => this.#leave(life),
      reasonOf: (error) => FilesServer.#reasonOf(error),
      noPicture: (path) => FilesServer.#noPicture(path),
    });
  }

  static #noModel(path: string): string {
    return `${path} is no model a board shows here`;
  }
  static #noPicture(path: string): string {
    return `${path} is no picture a board shows here`;
  }
  static #reasonOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
  static #ignore(): void {}

  #fail(requestId: number, message: string): void {
    this.#serving.channel.post({ type: "board.failed", requestId, message });
  }

  /**
   * Takes one more request to wait for its answer, or fails it where too many wait already. What
   * the server keeps of a page is bounded by this count.
   */
  #admit(requestId: number): boolean {
    if (this.#serving.waiting >= WAITING_LIMIT) {
      this.#fail(requestId, BUSY);
      return false;
    }
    this.#serving.waiting += 1;
    return true;
  }

  /** the request has its answer; one of a page that is gone was forgotten with that page */
  #leave(life: number): void {
    if (life === this.#serving.life) this.#serving.waiting -= 1;
  }

  /**
   * The path as a path of the repository, or undefined once the request was failed: for what is
   * no such path, and for a dot file or a dot folder.
   */
  #inRepository(path: unknown, requestId: number): string | undefined {
    const problem = new PathCheck(path).problem();
    if (problem === undefined) return path as string;
    this.#fail(requestId, problem === "hidden" ? HIDDEN : OUTSIDE);
    return undefined;
  }

  /**
   * The path as the backend may see it, or undefined once the request was failed: for what is no
   * path of the repository, for a dot file or a dot folder, and for a file the host's rule does
   * not let a board reach in this way.
   */
  #checked(path: unknown, requestId: number, as: "model" | "picture"): string | undefined {
    const safe = this.#inRepository(path, requestId);
    if (safe === undefined) return undefined;
    if (as === "model" ? this.#serving.rule.model(safe) : this.#serving.rule.picture(safe))
      return safe;
    this.#fail(
      requestId,
      as === "model" ? FilesServer.#noModel(safe) : FilesServer.#noPicture(safe),
    );
    return undefined;
  }

  /** a path the page may be told of: one a board reaches, as a model or as a picture */
  #reached(path: string): boolean {
    const { rule } = this.#serving;
    return new PathCheck(path).problem() === undefined && (rule.model(path) || rule.picture(path));
  }

  static #release(served: Served): void {
    for (const stop of served.stop) stop();
    served.text.close();
  }

  /**
   * At once for an open text nobody writes. A text the place still opens is closed when it
   * arrives, and one with writes on their way after the last of them: what the page wrote before
   * it closed, or went, still lands.
   */
  static #closeAsked(asked: Asked): void {
    if (asked.served !== undefined && asked.waiting === 0) {
      FilesServer.#release(asked.served);
      return;
    }
    void asked.writing.then(() => {
      if (asked.served !== undefined) FilesServer.#release(asked.served);
    });
  }

  endLife(): void {
    this.#serving.life += 1;
    for (const stop of this.#serving.stops) stop();
    this.#serving.stops = [];
    for (const [, asked] of this.#serving.texts) FilesServer.#closeAsked(asked);
    this.#serving.texts.clear();
    // What waited for its turn has nobody left to answer: a read is not made, a file is not shown,
    // and a new file is not stored, since no node will ever name it. What the backend already
    // works on runs to its end and is answered to nobody: the next page's read of such a path is
    // a read of its own, since nothing tells the server of bytes that change between two pages.
    const { reads, creates, shows } = this.#serving;
    reads.joinable.clear();
    reads.waiting.length = 0;
    creates.waiting.length = 0;
    creates.held = 0;
    shows.waiting.length = 0;
    this.#serving.waiting = 0;
  }

  #greet(protocol: unknown): void {
    // whatever the page before this hello had open is closed with it
    this.endLife();
    if (protocol !== PROTOCOL) {
      this.#serving.refusal = `this host speaks protocol ${PROTOCOL}, the page said ${String(protocol)}`;
      return;
    }
    this.#serving.refusal = undefined;
    const { backend, channel, reads } = this.#serving;
    channel.post({ type: "board.welcome", shows: backend.showFile !== undefined });
    // The backend's word as the page may have it: no path a board does not reach is named to it.
    const told = (path: string): boolean => this.#reached(path);
    const sendPaths = (): void =>
      channel.post({ type: "board.paths", paths: backend.list().filter(told) });
    this.#serving.stops = [
      backend.onListChanged(sendPaths),
      backend.onBytesChanged((changed) => {
        // A read that is with the backend may bring the bytes of before: a request that comes
        // from now on gets a read of its own.
        for (const path of changed) {
          if (reads.joinable.get(path)?.running === true) reads.joinable.delete(path);
        }
        const paths = changed.filter(told);
        if (paths.length > 0) channel.post({ type: "board.bytes.changed", paths });
      }),
      // a file that moved out of a board's reach is gone for the page, and its text says so
      backend.onMoved((moved) => {
        const moves = moved.filter((move) => told(move.from) && told(move.to));
        if (moves.length > 0) channel.post({ type: "board.moved", moves });
      }),
    ];
    sendPaths();
  }

  /**
   * A text of the place that the page did not write, or wrote in vain. It is the next version:
   * whatever the page writes before it hears of this one is made on a text the place has left.
   */
  #tell(path: string, served: Served, text: string): void {
    served.known = text;
    served.version += 1;
    this.#serving.channel.post({ type: "board.text.update", path, text, version: served.version });
  }

  async #subscribe(path: string): Promise<Served> {
    const text = await this.#serving.backend.openText(path);
    const served: Served = { text, gone: false, version: 1, known: text.text(), stop: [] };
    served.stop.push(
      text.onChange((changed) => {
        // The place's word of a text it handed out already, as after a save: no new version, or
        // what the page wrote on that text meanwhile would be dropped for nothing.
        if (!served.gone && changed === served.known) return;
        served.gone = false;
        this.#tell(path, served, changed);
      }),
      text.onGone(() => {
        served.gone = true;
        this.#serving.channel.post({ type: "board.text.gone", path });
      }),
    );
    return served;
  }

  #ask(path: string): Asked {
    const pending = this.#subscribe(path);
    const asked: Asked = {
      pending,
      served: undefined,
      writing: Promise.resolve(),
      waiting: 0,
      refusedOn: undefined,
      lost: undefined,
      edits: 0,
      overflowed: undefined,
    };
    asked.writing = pending.then((opened) => void (asked.served = opened), FilesServer.#ignore);
    this.#serving.texts.set(path, asked);
    return asked;
  }

  async #openText(message: MessageOf<"board.text.open">, life: number): Promise<void> {
    const { requestId } = message;
    const path = this.#checked(message.path, requestId, "model");
    if (path === undefined || !this.#admit(requestId)) return;
    const asked = this.#serving.texts.get(path) ?? this.#ask(path);
    let served: Served;
    try {
      served = await asked.pending;
    } catch (error) {
      this.#leave(life);
      if (this.#serving.texts.get(path) === asked) this.#serving.texts.delete(path);
      if (life === this.#serving.life) this.#fail(requestId, FilesServer.#reasonOf(error));
      return;
    }
    this.#leave(life);
    if (life !== this.#serving.life) return;
    if (this.#serving.texts.get(path) !== asked) {
      this.#fail(requestId, `${path} was closed before it was open`);
      return;
    }
    if (served.gone) {
      this.#fail(requestId, `${path} is gone`);
      return;
    }
    // the text the place handed out last, which is the one the page's next write is made on
    this.#serving.channel.post({
      type: "board.text.opened",
      requestId,
      path,
      text: served.known,
      readOnly: served.text.readOnly,
      version: served.version,
    });
  }

  /**
   * Why the place did not take a write, undefined when it took it. A write that throws or rejects
   * was refused, like one that says so: this never rejects.
   */
  static async #refusalOf(served: Served, value: string): Promise<DropReason | undefined> {
    const { text } = served;
    try {
      if (text.readOnly) return "refused";
      // false: the place has another text than the one this write was made on
      if (!(await text.write(value, served.known))) return "crossed";
      // read again and not taken from the page: a place may make its own text of a write
      served.known = text.text();
      return undefined;
    } catch (error) {
      return error instanceof WriteRefusal ? error.reason : "refused";
    }
  }

  /**
   * The page shows its last write. Only when that one settled is it known whether the place has
   * another text: a refused write with one the place took behind it needs no answer, and an
   * answer in between would show the page a text the place is about to leave. The same moment
   * says whether an edit of the page is lost for good, and that is told once, with its reason.
   */
  #afterWrites(path: string, asked: Asked): void {
    const { served } = asked;
    if (asked.waiting > 0 || served === undefined) return;
    // an edit that got no place in the line has its turn here, behind every edit that had one
    const { overflowed } = asked;
    asked.overflowed = undefined;
    if (overflowed !== undefined) FilesServer.#notTaken(asked, served, overflowed.version);
    const { lost } = asked;
    asked.lost = undefined;
    // closed meanwhile, or the page is another one: nobody is left who wrote this
    if (this.#serving.texts.get(path) !== asked) return;
    // a file that went away has no text to show, and the page was told that it went
    if (served.gone) return;
    // Not where nothing was refused, and not where the page was told a text since it made that
    // write: it shows the place's text already, and a second word of it would only cost the page
    // what it wrote since.
    if (asked.refusedOn === served.version) this.#tell(path, served, served.text.text());
    if (lost !== undefined) {
      this.#serving.channel.post({ type: "board.text.dropped", path, reason: lost.reason });
    }
  }

  /**
   * An edit the server did not keep, when its turn comes: one the place did not take, unless it
   * was made on an older version, which no place would have got either.
   */
  static #notTaken(asked: Asked, served: Served, version: unknown): void {
    if (version !== served.version) {
      asked.lost ??= { reason: "crossed", on: undefined };
      return;
    }
    asked.refusedOn = served.version;
    asked.lost ??= { reason: "refused", on: served.version };
  }

  /**
   * One edit when its turn comes. `kept` is its text, undefined for one the server did not keep.
   * Asked now and not when it came: the write before it may have been answered. An edit made on
   * an older version crossed a text the page had not heard of. That text is on its way to the
   * page and takes the edit's place there, so the place never gets it.
   */
  static async #writeEdit(
    asked: Asked,
    kept: string | undefined,
    version: unknown,
    turn: number,
  ): Promise<void> {
    const { served } = asked;
    if (served === undefined) return;
    if (kept === undefined || version !== served.version) {
      FilesServer.#notTaken(asked, served, version);
      return;
    }
    // the version the edit was made on: the place may tell another text while it writes
    const on = served.version;
    const refusal = await FilesServer.#refusalOf(served, kept);
    if (refusal !== undefined) {
      asked.refusedOn = on;
      asked.lost ??= { reason: refusal, on };
      return;
    }
    // The page made this text from the one the place refused, so the place has both now: nothing
    // of that edit is lost. The same for an earlier edit that got no place in the line.
    if (asked.lost?.on === on) asked.lost = undefined;
    if (asked.overflowed !== undefined && asked.overflowed.turn < turn)
      asked.overflowed = undefined;
    asked.refusedOn = undefined;
  }

  #editText(message: MessageOf<"board.text.edit">): void {
    // only a path that was opened, and so checked, has an entry
    const { path, version } = message;
    const asked = this.#serving.texts.get(path);
    if (asked === undefined || typeof message.text !== "string") return;
    const turn = ++asked.edits;
    // How many edits wait has a limit, whatever their size: each one that waits is a step of its
    // path's line. One beyond it is not kept. Behind edits of its own path it gets no step
    // either, and is dealt with when they settled; with none of them waiting it is a step
    // without a text, the one such step its path can have at a time, which is counted too.
    const full = this.#serving.waitingEdits >= WAITING_EDITS_LIMIT;
    if (full && asked.waiting > 0) {
      asked.overflowed = { turn, version };
      return;
    }
    // An edit waits with its whole text. What the waiting ones may hold together has a limit, and
    // one beyond it is not kept: when its turn comes it is a write the place did not take.
    const fits = !full && this.#serving.heldEdits + message.text.length <= HELD_EDITS_LIMIT;
    const kept = fits ? message.text : undefined;
    const held = kept?.length ?? 0;
    this.#serving.heldEdits += held;
    this.#serving.waitingEdits += 1;
    asked.waiting += 1;
    // No step of this chain rejects, so no write is ever skipped. The answer is not a step of
    // it: a channel that throws for a page that is gone must not cost the place the next write.
    asked.writing = asked.writing.then(async () => {
      await FilesServer.#writeEdit(asked, kept, version, turn);
      asked.waiting -= 1;
      this.#serving.heldEdits -= held;
      this.#serving.waitingEdits -= 1;
    });
    const { writing } = asked;
    this.#serving.writes = Promise.all([this.#serving.writes, writing]).then(FilesServer.#ignore);
    void writing.then(() => this.#afterWrites(path, asked));
  }

  /** answered once every edit that came before it is in the place, was refused or was dropped */
  async #settle(requestId: number, life: number): Promise<void> {
    if (!this.#admit(requestId)) return;
    await this.#serving.writes;
    this.#leave(life);
    if (life === this.#serving.life) this.#serving.channel.post({ type: "board.done", requestId });
  }

  #closeText(message: MessageOf<"board.text.close">): void {
    const asked = this.#serving.texts.get(message.path);
    if (!asked) return;
    this.#serving.texts.delete(message.path);
    FilesServer.#closeAsked(asked);
  }

  /** the one answer to every request of a read that is still there to hear it */
  #answerRead(
    reading: Reading,
    found: { bytes: Uint8Array; mime: string } | undefined,
    failure: string | undefined,
  ): void {
    // the page that asked may be gone, and the one that is there now may have joined
    const ids = reading.askers
      .filter((asker) => asker.life === this.#serving.life)
      .map((asker) => asker.requestId);
    this.#serving.waiting -= ids.length;
    const [requestId, ...alsoFor] = ids;
    if (requestId === undefined) return;
    if (failure !== undefined) {
      for (const id of ids) this.#fail(id, failure);
      return;
    }
    this.#serving.channel.post({
      type: "board.bytes",
      requestId,
      path: reading.path,
      base64: found ? toBase64(found.bytes) : null,
      mime: found?.mime ?? "",
      // one message for all of them: the bytes cross the channel once
      ...(alsoFor.length > 0 ? { alsoFor } : {}),
    });
  }

  async #read(reading: Reading): Promise<void> {
    const { reads } = this.#serving;
    let found: { bytes: Uint8Array; mime: string } | undefined;
    let failure: string | undefined;
    try {
      found = await this.#serving.backend.readBytes(reading.path);
    } catch (error) {
      failure = FilesServer.#reasonOf(error);
    }
    reads.running -= 1;
    if (reads.joinable.get(reading.path) === reading) reads.joinable.delete(reading.path);
    this.#answerRead(reading, found, failure);
  }

  /** hands the backend the reads that waited longest, while fewer than `READS_AT_ONCE` run */
  #nextReads(): void {
    const { reads } = this.#serving;
    while (reads.running < READS_AT_ONCE) {
      const reading = reads.waiting.shift();
      if (reading === undefined) return;
      reads.running += 1;
      reading.running = true;
      // also after an answer the channel threw for: a page that is gone must not hold up the rest
      const next = (): void => this.#nextReads();
      void this.#read(reading).then(next, next);
    }
  }

  /**
   * A read of a path that is on its way already asks the backend nothing: it joins that read and
   * is answered with it.
   */
  #readBytes(message: MessageOf<"board.bytes.read">, life: number): void {
    const { requestId } = message;
    const path = this.#checked(message.path, requestId, "picture");
    if (path === undefined || !this.#admit(requestId)) return;
    const { reads } = this.#serving;
    let reading = reads.joinable.get(path);
    if (reading === undefined) {
      reading = { path, askers: [], running: false };
      reads.joinable.set(path, reading);
      reads.waiting.push(reading);
    }
    reading.askers.push({ requestId, life });
    this.#nextReads();
  }

  async #show(asked: { requestId: number; life: number; path: string }): Promise<void> {
    const { requestId, life } = asked;
    let failure: string | undefined;
    try {
      await this.#serving.backend.showFile?.(asked.path);
    } catch (error) {
      failure = FilesServer.#reasonOf(error);
    }
    this.#leave(life);
    if (life !== this.#serving.life) return;
    if (failure === undefined) this.#serving.channel.post({ type: "board.done", requestId });
    else this.#fail(requestId, failure);
  }

  #nextShow(): void {
    const { shows } = this.#serving;
    if (shows.running) return;
    const next = shows.waiting.shift();
    if (next === undefined) return;
    shows.running = true;
    const done = (): void => {
      shows.running = false;
      this.#nextShow();
    };
    void this.#show(next).then(done, done);
  }

  /**
   * The host shows a file and hands the page nothing of it. The path is checked as a path and not
   * against the host's rule: what a page asks to have shown is a file no board shows. One file is
   * shown at a time and `SHOWS_WAITING` wait behind it: a person presses one card at a time, and
   * every file that is shown takes the place's front, so a page that asks for more is told that
   * the host is busy.
   */
  #showFile(message: MessageOf<"board.file.show">, life: number): void {
    const { requestId } = message;
    const path = this.#inRepository(message.path, requestId);
    if (path === undefined) return;
    if (this.#serving.backend.showFile === undefined) {
      this.#fail(requestId, NO_SHOW);
      return;
    }
    if (this.#serving.shows.waiting.length >= SHOWS_WAITING) {
      this.#fail(requestId, BUSY_SHOWS);
      return;
    }
    if (!this.#admit(requestId)) return;
    this.#serving.shows.waiting.push({ requestId, life, path });
    this.#nextShow();
  }

  answer(received: unknown): void {
    if (this.#serving.ended || !isBoardMessage(received)) return;
    const message = received as ClientMessage;
    if (message.type === "board.hello") {
      this.#greet(message.protocol);
      return;
    }
    // The client counts its requests from 1. NaN is a number too, and an answer under it reaches
    // the page as null, which no request waits for.
    const requestId = Number.isSafeInteger(received.requestId)
      ? (received.requestId as number)
      : undefined;
    if (this.#serving.refusal !== undefined) {
      // nothing reaches the backend before the hello; a page that waits is told why
      if (requestId !== undefined) this.#fail(requestId, this.#serving.refusal);
      return;
    }
    if (message.type === "board.text.edit") {
      this.#editText(message);
      return;
    }
    if (message.type === "board.text.close") {
      this.#closeText(message);
      return;
    }
    // whatever else there is waits for an answer, and without an id none can be given
    if (requestId === undefined) return;
    switch (message.type) {
      case "board.text.open":
        void this.#openText(message, this.#serving.life);
        return;
      case "board.text.settle":
        void this.#settle(requestId, this.#serving.life);
        return;
      case "board.bytes.read":
        this.#readBytes(message, this.#serving.life);
        return;
      case "board.file.create":
        this.#newFiles.create(message, this.#serving.life);
        return;
      case "board.file.show":
        this.#showFile(message, this.#serving.life);
        return;
      default:
        this.#fail(requestId, `unknown request ${received.type}`);
    }
  }
}

/**
 * Serves one page over one channel. Nothing is pushed before the page's hello, and every
 * request ends in its answer or in `board.failed`. `rule` is the host's word of what a board
 * may reach: a text is opened only for a path it calls a model, bytes are read and a file is
 * created only for one it calls a picture, and the page is told no other path of the list.
 * `dispose()` ends every subscription at once and closes every text, one that is being written
 * after its last write: what reached the server before its page went still lands.
 *
 * What a page can make the server keep is bounded. At most `WAITING_LIMIT` requests wait for
 * their answer. Of the reads `READS_AT_ONCE` are with the backend, one per path, and every
 * request for a path is answered by the one read of it. One new file is stored at a time, and
 * those that wait hold at most `HELD_FILES_LIMIT` characters of base64 together. One file is
 * shown at a time, and `SHOWS_WAITING` wait behind it. Of the edits at most
 * `WAITING_EDITS_LIMIT` wait for their turn, and they hold at most `HELD_EDITS_LIMIT`
 * characters together. What a channel holds of the answers it was handed is not the server's
 * to see.
 */
export function serveFiles(
  channel: Channel<HostMessage, ClientMessage>,
  backend: FilesBackend,
  rule: FilesRule,
): { dispose(): void } {
  const serving: Serving = {
    channel,
    backend,
    rule,
    texts: new Map(),
    writes: Promise.resolve(),
    heldEdits: 0,
    waitingEdits: 0,
    reads: { joinable: new Map(), waiting: [], running: 0 },
    creates: { waiting: [], held: 0, running: false },
    shows: { waiting: [], running: false },
    waiting: 0,
    stops: [],
    life: 0,
    refusal: NO_HELLO,
    ended: false,
  };
  const server = new FilesServer(serving);
  const off = channel.onMessage((message) => server.answer(message));
  return {
    dispose() {
      if (serving.ended) return;
      serving.ended = true;
      off();
      server.endLife();
    },
  };
}
