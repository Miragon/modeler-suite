/**
 * What the server keeps of one page (server.ts): the texts it serves and what waits for its turn.
 */
import type { BackendText, FilesBackend } from "./backend.js";
import type { FilesRule } from "./paths.js";
import type { DropReason } from "./port.js";
import type { Channel, ClientMessage, HostMessage } from "./protocol.js";

/** the words of a path the page may not reach, in every answer that refuses one */
export const OUTSIDE = "this path is outside the repository";
export const HIDDEN = "a board reaches no dot file and no file in a dot folder";

/** a text the page has open: one subscription, however many of the page's sessions read it */
export interface Served {
  readonly text: BackendText;
  /** the place said that the file went away, and not yet that it is back */
  gone: boolean;
  /**
   * Counts what the page was told of this text: 1 with the opened text, one more with every
   * update. The page's edits do not count; each says which of these it was made on.
   */
  version: number;
  /** the text the place handed out last: what the next write is made on */
  known: string;
  readonly stop: Array<() => void>;
}

/** a path the page asked for: the place may still be opening it */
export interface Asked {
  readonly pending: Promise<Served>;
  /** the text once the place opened it, so that a close can end it at once */
  served: Served | undefined;
  /** the page's writes of this path, one after the other and behind the open: the last of them */
  writing: Promise<void>;
  /** writes that came and have not settled */
  waiting: number;
  /** the version the write that settled last was made on, where the place refused that write */
  refusedOn: number | undefined;
  /**
   * An edit that is not in the place and that no later write made good, with the version a
   * refused one was made on: told to the page once the writes of the path settled.
   */
  lost: { reason: DropReason; on: number | undefined } | undefined;
  /** counts the edits of this path as they come: which of two came later */
  edits: number;
  /**
   * The last edit that got no place in the line because too many waited, with the version it
   * was made on. Undefined once an edit that came after it is in the place: the page made that
   * one from this one's text.
   */
  overflowed: { turn: number; version: unknown } | undefined;
}

/** one read of the backend, for every request that asked for the path while it was on its way */
export interface Reading {
  readonly path: string;
  readonly askers: Array<{ requestId: number; life: number }>;
  /** handed to the backend: bytes that change from now on are not in its answer for certain */
  running: boolean;
}

interface Reads {
  /** the read a new request for its path joins; a running one whose bytes changed is not here */
  readonly joinable: Map<string, Reading>;
  /** not handed to the backend yet, oldest first */
  readonly waiting: Reading[];
  running: number;
}

/** a new file that waits for its turn, with its bytes as they came */
export interface NewFile {
  readonly requestId: number;
  readonly life: number;
  readonly path: string;
  readonly base64: string;
  readonly mime: string;
}

interface Creates {
  readonly waiting: NewFile[];
  /** the base64 characters the waiting ones hold */
  held: number;
  running: boolean;
}

interface Shows {
  readonly waiting: Array<{ requestId: number; life: number; path: string }>;
  running: boolean;
}

/** what the server keeps: one object, so that the answer to each message is a function of its own */
export interface Serving {
  readonly channel: Channel<HostMessage, ClientMessage>;
  readonly backend: FilesBackend;
  readonly rule: FilesRule;
  /** by path: a second open of a path waits for the first and opens nothing */
  readonly texts: Map<string, Asked>;
  /** settles once every write that came so far is dealt with, those of a closed text too */
  writes: Promise<void>;
  /** the characters of the edits that wait for their turn or are being written */
  heldEdits: number;
  /** the edits that wait for their turn or are being written, those of an earlier page included */
  waitingEdits: number;
  readonly reads: Reads;
  readonly creates: Creates;
  readonly shows: Shows;
  /** the requests of this life that wait for their answer */
  waiting: number;
  /** ends what a hello subscribed: the list, the bytes and the moves */
  stops: Array<() => void>;
  /**
   * Counts the lives of the page. A hello starts one, since a webview that was reloaded says
   * hello again, and `dispose` ends the last. An answer that was awaited across the end of its
   * life is never sent: the page that asked is gone, and the next one counts its requests from 1.
   */
  life: number;
  /** why no request is served: no hello yet, or one of another protocol; undefined once greeted */
  refusal: string | undefined;
  ended: boolean;
}

export type MessageOf<Type extends ClientMessage["type"]> = Extract<ClientMessage, { type: Type }>;
