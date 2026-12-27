/**
 * The real board on a host this package builds: a board through the renderer's entry, on
 * `createFilesHost` over a memory backend behind the protocol's own channel, with the stand-in
 * modeler as the one registered editor. The wait is the one of the renderer's `mountBoard`.
 */
import {
  connectBackend,
  createMemoryBackend,
  PICTURE_SUFFIXES,
  suffixRule,
  type BoardFiles,
  type FilesBackend,
  type FilesRule,
  type MemoryBackend,
  type MemoryFile,
} from "@miragon/board-files";
import {
  createCollaborativeModeler,
  type BoardHost,
  type CollaborativeBoard,
} from "@miragon/board-renderer";
import { boardRuntimeOf, type BoardRuntime } from "@miragon/board-renderer/testing";
import { attachedHost } from "@miragon/modeler-api/conformance";
import { expect } from "vitest";
import { commands } from "vitest/browser";

import "../../src/assets/embed.css";
import { createFilesHost, followMoves } from "../../src/index.js";
import { SOON } from "./on-board.js";
import {
  standInEditors,
  type StandInEditors,
  type StandInEditorsOptions,
  type StandInModeler,
} from "./stand-in-modeler.js";

export interface HostBoard {
  readonly modeler: CollaborativeBoard;
  /** the element the board was attached to */
  readonly element: HTMLElement;
  readonly runtime: BoardRuntime;
  readonly backend: MemoryBackend;
  readonly files: BoardFiles;
  readonly host: BoardHost & { dispose(): void };
  readonly editors: StandInEditors;
  /** every text session the host opened on the port, with how often it was closed */
  readonly sessions: Array<{ path: string; closes: number }>;
  /** every path the host asked the port to open as a text, in order, opened or refused */
  readonly opens: string[];
  /** every path the host asked the port to show, in order, shown or refused */
  readonly shows: string[];
  /** how often the board reported a change of its own file */
  boardChanges(): number;
  /** the React Flow wrapper of a node; throws when there is none */
  node(id: string): HTMLElement;
  /** the element the board made for a model node's editor, in the node or in the layer */
  engine(id: string): HTMLElement;
  /** the stand-in modeler that shows `path` in the engine of node `id` */
  editorOf(id: string): StandInModeler;
  /** two animation frames and 30 ms */
  settle(): Promise<void>;
  /** destroys the board, waits until its editors are gone, then ends the host and the port */
  destroy(): Promise<void>;
  /** the state a model node's engine says (`data-embed-state`) */
  stateOf(id: string): string | undefined;
  /** the state badge of a model node's engine; throws when there is none */
  badgeOf(id: string): HTMLElement;
  /** resolves once every node of `ids` says it is ready */
  ready(...ids: string[]): Promise<void>;
  /** the hit area of an item the editor of node `id` draws; throws when there is none */
  itemOf(id: string, item: string): Element;
  /** the palette of the editor of node `id`; throws when there is none */
  paletteOf(id: string): HTMLElement;
  /** the board's zoom */
  zoom(): number;
  /** the engine of node `id` stands in the overlay layer */
  inLayer(id: string): boolean;
  /** a real double-click below the model's content, as a person arms a model */
  arm(id: string): Promise<void>;
  /**
   * Lets everything the backend said so far arrive at the page: the port's messages keep their
   * order, so the answer to a question asked now comes after them. For a test that expects
   * nothing to happen, which cannot poll for it.
   */
  delivered(): Promise<void>;
}

export interface HostBoardOptions extends StandInEditorsOptions {
  /** the board's box in the window of 1280 x 800 */
  size?: { width: number; height: number } | undefined;
  containHistoryKeys?: boolean | undefined;
  /** the host gets a text session only once this settles; the port has opened it by then */
  sessionGate?: Promise<void> | undefined;
  /** the line of a file its modeler refuses, where the host has one of its own */
  invalidText?: string | undefined;
  /** what the host lets a board reach; absent: the suffixes of its editors and the board's pictures */
  rule?: FilesRule | undefined;
  /**
   * The backend the port is connected to, made of the memory backend: one that shows files, or
   * one that refuses a write. Absent: the memory backend itself, which shows no file.
   */
  serve?: ((memory: MemoryBackend) => FilesBackend) | undefined;
  /** false: the board is left without `followMoves`, as in an app that does not call it */
  followMoves?: boolean | undefined;
}

/** the first run of a file loads every lazy part of the board from the dev server */
const DRAWN_TIMEOUT_MS = 10_000;
const POLL_MS = 20;

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** what the canvas still lacks of the document; undefined once it shows all of it */
function missingOnCanvas(modeler: CollaborativeBoard, element: HTMLElement): string | undefined {
  if (!element.querySelector(".board-toolbar")) return "the toolbar";
  const loading = element.querySelector(".board-slot:not(.board-slot--error)");
  if (loading) return `the part "${loading.textContent}", which is still loading`;
  const wrappers = new Set(
    [...element.querySelectorAll(".react-flow__node")].map((node) => node.getAttribute("data-id")),
  );
  const absent = modeler.board.store.getSnapshot().nodes.find((node) => !wrappers.has(node.id));
  return absent ? `the node ${absent.id}` : undefined;
}

const MODEL_NODE = { width: 480, height: 360 } as const;

/** a model node of a board file, in the canonical form */
export const modelNode = (id: string, file: string, x: number, y: number): string =>
  JSON.stringify({ file, ...MODEL_NODE, id, kind: "node", type: "model", x, y, z: "a0" });

/** a board file from the lines of its elements, sorted as the canonical form has them */
export const boardText = (...elements: string[]): string =>
  [
    String.raw`{"format":"structured-model","meta":{"title":"Host board","version":1},"version":1}`,
    ...[...elements].sort((a, b) => (idOf(a) < idOf(b) ? -1 : 1)),
    "",
  ].join("\n");
const idOf = (line: string): string => (JSON.parse(line) as { id: string }).id;

async function drawn(modeler: CollaborativeBoard, element: HTMLElement): Promise<void> {
  const started = performance.now();
  for (;;) {
    const missing = missingOnCanvas(modeler, element);
    if (missing === undefined) return;
    if (performance.now() - started > DRAWN_TIMEOUT_MS) {
      throw new Error(`the canvas does not show ${missing}`);
    }
    await sleep(POLL_MS);
  }
}

/**
 * Resolves once the canvas shows the text: the toolbar, a wrapper per node and every lazily
 * loaded part in place. It does not wait for an editor: poll `data-embed-state` or
 * `runtime.mounted(id)`.
 */
export async function mountHostBoard(
  files: Record<string, MemoryFile>,
  text: string,
  options: HostBoardOptions = {},
): Promise<HostBoard> {
  const backend = createMemoryBackend(files);
  const editors = standInEditors(options);
  // what a host passes: the suffixes of the editors it shows, and the pictures a board draws
  const rule =
    options.rule ?? suffixRule({ models: editors.entry.suffixes, pictures: PICTURE_SUFFIXES });
  const port = connectBackend(options.serve?.(backend) ?? backend, rule);
  const sessions: HostBoard["sessions"] = [];
  const opens: string[] = [];
  const shows: string[] = [];
  const counted: BoardFiles = {
    ...port,
    async showFile(path) {
      shows.push(path);
      await port.showFile?.(path);
    },
    async openText(path) {
      opens.push(path);
      const session = await port.openText(path);
      await options.sessionGate;
      const entry = { path, closes: 0 };
      sessions.push(entry);
      const close = session.close.bind(session);
      session.close = () => {
        entry.closes += 1;
        close();
      };
      return session;
    },
  };
  const host = createFilesHost({
    files: counted,
    editors: [editors.entry],
    containHistoryKeys: options.containHistoryKeys,
    invalidText: options.invalidText,
  });
  const size = options.size ?? { width: 1200, height: 720 };
  const element = attachedHost(size.width, size.height);
  const modeler = createCollaborativeModeler({ host });
  // what an app does with the board it made: the image nodes follow their files
  const stopMoves = options.followMoves === false ? undefined : followMoves(modeler, counted);
  let changes = 0;
  modeler.onContentChanged(() => void (changes += 1));
  const engines = new Map<string, HTMLElement>();
  const board: HostBoard = {
    modeler,
    element,
    runtime: boardRuntimeOf(modeler),
    backend,
    files: port,
    host,
    editors,
    sessions,
    opens,
    shows,
    boardChanges: () => changes,
    node(id) {
      const wrapper = element.querySelector<HTMLElement>(
        `.react-flow__node[data-id="${CSS.escape(id)}"]`,
      );
      if (!wrapper) throw new Error(`the board shows no node ${id}`);
      return wrapper;
    },
    engine(id) {
      // An armed engine is in the layer, outside its node: it is known from when it was inside,
      // and one the board made while its node was armed (its file moved) is the one in the layer.
      const inNode = board.node(id).querySelector<HTMLElement>(".board-engine");
      if (inNode) engines.set(id, inNode);
      const known = inNode ?? engines.get(id);
      const engine = known?.isConnected
        ? known
        : board.runtime.armedId() === id
          ? element.querySelector<HTMLElement>(".board-overlay-layer > .board-engine")
          : null;
      if (!engine?.isConnected) throw new Error(`the node ${id} has no engine`);
      engines.set(id, engine);
      return engine;
    },
    editorOf(id) {
      const engine = board.engine(id);
      const found = editors.made.find(
        (made) => made.record.destroyed === 0 && engine.contains(made.container() ?? null),
      );
      if (!found) throw new Error(`no stand-in modeler is mounted in the node ${id}`);
      return found;
    },
    async settle() {
      await nextFrame();
      await nextFrame();
      await sleep(30);
    },
    stateOf: (id) => board.engine(id).dataset.embedState,
    badgeOf(id) {
      const badge = board.engine(id).querySelector<HTMLElement>(":scope > .board-host-state");
      if (!badge) throw new Error(`the node ${id} has no state badge`);
      return badge;
    },
    async ready(...ids) {
      for (const id of ids) await expect.poll(() => board.stateOf(id), SOON).toBe("ready");
    },
    itemOf(id, item) {
      const hit = board.engine(id).querySelector(`.djs-shape[data-element-id="${item}"] .djs-hit`);
      if (!hit) throw new Error(`the editor of ${id} draws no item ${item}`);
      return hit;
    },
    paletteOf(id) {
      const palette = board.engine(id).querySelector<HTMLElement>(".djs-container > .djs-palette");
      if (!palette) throw new Error(`the editor of ${id} has no palette`);
      return palette;
    },
    zoom: () => (modeler.getViewState() as { zoom: number }).zoom,
    inLayer: (id) =>
      board.engine(id).parentElement?.classList.contains("board-overlay-layer") === true,
    async arm(id) {
      const body = board.engine(id).getBoundingClientRect();
      await commands.realInput([
        { type: "dblclick", x: body.left + body.width / 2, y: body.top + body.height * 0.92 },
      ]);
      await expect.poll(() => board.runtime.armedId(), SOON).toBe(id);
      await expect.poll(() => board.inLayer(id), SOON).toBe(true);
      await board.settle();
    },
    async delivered() {
      await port.readBytes("assets/logo.png");
      await board.settle();
    },
    async destroy() {
      stopMoves?.();
      modeler.destroy();
      // the board unmounts its canvas a microtask later; the editors end their sessions then
      const started = performance.now();
      while (element.querySelector(".board-engine") && performance.now() - started < 2000) {
        await sleep(POLL_MS);
      }
      host.dispose();
      port.dispose();
      element.parentElement?.remove();
    },
  };
  try {
    modeler.attachTo(element);
    await modeler.board.mounted;
    await modeler.importText(text);
    await drawn(modeler, element);
  } catch (error) {
    await board.destroy();
    throw error;
  }
  return board;
}
