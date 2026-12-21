/**
 * The contract factory (src/collaborative/collaborative.tsx) on a mounted board, beyond the
 * conformance kit.
 *
 * The canvas that moved here runs in the suite's toolchain: Vite serves its lazily loaded parts
 * and its sheet, React Flow measures its nodes in Chromium, and the test support (the mount, the
 * in-memory host, the synthetic input) drives it. What a part of the canvas does is checked in
 * that part's own file.
 *
 * The edges of the contract the conformance kit does not reach, because no hook of its harness
 * drives them: a move by the arrow keys that still rests when a text is imported or the board
 * goes, what the change event counts as this board's own, a listener that leaves in the middle
 * of a delivery, a destroy under a waiting import, and where a revealed element is looked for.
 *
 * The option `liveDocument`: a board on a document the host shares with other people. The board
 * shows it without an import and fits it once (a document that is still empty when its first
 * node arrives), draws a peer's change without reporting one, imports into it, and leaves it
 * alone when it is destroyed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { BOARD_A, BOARD_B, BOARD_EMPTY, MODEL_PATH, INVALID } from "../support/board-texts.js";
import { complaintsOf, RESIZE_OBSERVER_LINE } from "../support/console-complaints.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { click, doubleClick, key } from "../support/pointer.js";
import { createTestHost } from "../support/test-host.js";
import { decodeBoard, NEW_NODE } from "@miragon/board-schema-model";
import { attachedHost } from "@miragon/modeler-api/conformance";
import * as Y from "yjs";
import {
  createBoardDoc,
  createCollaborativeModeler,
  ELEMENTS_KEY,
  readSnapshot,
  reconcileSnapshot,
  type Viewport,
  type BoardModelerOptions,
  type CollaborativeBoard,
  BoardStore,
} from "../../src/index.js";

describe("the board in the toolchain", () => {
  let mounted: MountedBoard | undefined;

  /** every test's board goes with the test, whether it passed or not */
  async function mount(...args: Parameters<typeof mountBoard>): Promise<MountedBoard> {
    mounted = await mountBoard(...args);
    return mounted;
  }

  afterEach(() => {
    mounted?.destroy();
    mounted = undefined;
    vi.restoreAllMocks();
  });

  const shownNodes = (board: MountedBoard): string[] =>
    [...board.element.querySelectorAll(".react-flow__node")]
      .map((node) => node.getAttribute("data-id") ?? "")
      .sort();

  describe("the board in the suite's toolchain", () => {
    it("shows the three nodes of a board of notes and a pane that takes the focus", async () => {
      const board = await mount(BOARD_A);
      expect(shownNodes(board)).toEqual(["n_group", "n_note_a", "n_note_b"]);
      expect(
        board.element.querySelector(".board-module > .board-root[data-embedded='true']"),
      ).not.toBeNull();
      for (const id of shownNodes(board)) {
        const box = board.node(id).getBoundingClientRect();
        expect(box.width).toBeGreaterThan(0);
        expect(box.height).toBeGreaterThan(0);
      }
      // React Flow's sheet came with the board's own: without it a node is no positioned box
      expect(getComputedStyle(board.node("n_note_a")).position).toBe("absolute");

      const pane = board.pane();
      expect(pane.tabIndex).toBe(0);
      expect(pane.getAttribute("aria-label")).toBe("Board");
      pane.focus();
      expect(document.activeElement).toBe(pane);
      await board.settle();
      expect(board.runtime.lines).toEqual([]);
    });

    it("asks the host once for the editor of a model node and shows it in the node", async () => {
      const host = createTestHost();
      const board = await mount(BOARD_B, { host });
      const { runtime } = board;
      await expect.poll(() => runtime.mounted("n_order")).toBe(true);

      expect(host.events).toEqual([{ event: "open", nodeId: "n_order", path: MODEL_PATH }]);
      expect(runtime.counters.mounts).toEqual({ n_order: 1 });
      const engine = board.node("n_order").querySelector<HTMLElement>(".board-engine");
      expect(engine).not.toBeNull();
      expect(engine).toBe(host.contexts.get("n_order")?.element);
      expect({ ...engine?.dataset }).toEqual({
        strategy: "overlay",
        armed: "false",
        layout: "preview",
      });
      expect(engine?.querySelector("[data-test-editor='n_order']")?.textContent).toBe(MODEL_PATH);
      // the board's own sheet came with the entry: only there is the header a flex row
      const header = board.node("n_order").querySelector(".board-node__header");
      expect(header && getComputedStyle(header).display).toBe("flex");
      expect(runtime.lines).toEqual([]);
    });

    it.each([
      ["a board of notes", BOARD_A],
      ["a board with a model and an image, on a host that offers nothing", BOARD_B],
      ["an empty board", BOARD_EMPTY],
    ])("gives back the text of %s as it was imported", async (_name, text) => {
      const board = await mount(text);
      expect(board.modeler.exportText()).toBe(text);
    });
  });

  describe("the test support on a mounted board", () => {
    it("leaves nothing behind when the text is no board", async () => {
      await expect(mountBoard("not a board at all")).rejects.toThrow(/not a board/);
      expect(document.querySelector(".board-module")).toBeNull();
    });

    it.each([
      ["sync", true, MODEL_PATH],
      ["async", true, MODEL_PATH],
      ["none", false, `${MODEL_PATH} cannot be shown here`],
      ["reject", false, `${MODEL_PATH} was refused by the test host`],
    ] as const)("answers the board's open() as the seed says: %s", async (editors, shown, text) => {
      const host = createTestHost({ editors });
      const board = await mount(BOARD_B, { host });
      await expect.poll(() => board.runtime.mounted("n_order")).toBe(shown);
      const engine = host.contexts.get("n_order")?.element;
      expect(engine?.textContent).toBe(text);
      expect(engine?.classList.contains("board-engine--failed")).toBe(!shown);
      expect(host.events).toEqual([{ event: "open", nodeId: "n_order", path: MODEL_PATH }]);
    });

    it("holds an editor's ready until the test settles it", async () => {
      const host = createTestHost({ ready: "manual" });
      const board = await mount(BOARD_B, { host });
      await board.settle();
      expect(board.runtime.mounted("n_order")).toBeUndefined();
      host.settleReady("n_order");
      await expect.poll(() => board.runtime.mounted("n_order")).toBe(true);
      expect(() => host.settleReady("n_order")).toThrow(/no editor of n_order waits/);
    });

    it("clicks select and unselect, and a key on the pane is the board's", async () => {
      const board = await mount(BOARD_A);
      const { modeler } = board;
      click(board.node("n_note_b"));
      await expect.poll(() => modeler.elements.selection()).toEqual(["n_note_b"]);
      click(board.pane());
      await expect.poll(() => modeler.elements.selection()).toEqual([]);

      click(board.node("n_note_b"));
      await expect.poll(() => modeler.elements.selection()).toEqual(["n_note_b"]);
      expect(key(board.pane(), "a").defaultPrevented).toBe(false);
      expect(key(board.pane(), "Delete").defaultPrevented).toBe(true);
      await expect.poll(() => shownNodes(board)).toEqual(["n_group", "n_note_a"]);
    });

    it("records what the board does with a model's editor, from the double-click to the end", async () => {
      const host = createTestHost();
      const board = await mount(BOARD_B, { host });
      const { modeler, runtime } = board;
      await expect.poll(() => runtime.mounted("n_order")).toBe(true);
      const editor = { nodeId: "n_order", path: MODEL_PATH };
      const engine = host.contexts.get("n_order")?.element;
      expect(modeler.getViewState()).not.toMatchObject({ zoom: 1 });

      doubleClick(board.node("n_order"));
      await expect
        .poll(() => host.events.at(-1), { timeout: 5000 })
        .toEqual({ event: "focus", ...editor });
      expect(host.events.slice(1)).toEqual([
        { event: "armed", ...editor, armed: true },
        { event: "focus", ...editor },
      ]);
      expect(runtime.armedId()).toBe("n_order");
      expect(modeler.getViewState()).toMatchObject({ zoom: 1 });
      expect(engine?.parentElement?.classList.contains("board-overlay-layer")).toBe(true);
      expect(engine?.contains(document.activeElement)).toBe(true);

      modeler.setViewState({ x: 0, y: 0, zoom: 0.5 });
      await expect.poll(() => runtime.armedId()).toBeNull();
      await expect.poll(() => host.events.length).toBe(5);
      expect(host.events.slice(3)).toEqual([
        { event: "release", ...editor, armed: true },
        { event: "armed", ...editor, armed: false },
      ]);
      expect(engine?.closest(".react-flow__node")).toBe(board.node("n_order"));
      expect(engine?.contains(document.activeElement)).toBe(false);

      board.destroy();
      await expect.poll(() => host.events.at(-1)).toEqual({ event: "destroy", ...editor });
      expect(host.events.filter((entry) => entry.event === "destroy")).toHaveLength(1);
      expect(engine?.isConnected).toBe(false);
      expect(runtime.counters.arm.lateDisarms).toBe(0);
    });
  });

  describe("what a test hears through console.error", () => {
    it("leaves out Chromium's ResizeObserver line as Vitest prints it, and nothing else", () => {
      const complaints = vi.spyOn(console, "error").mockImplementation(() => undefined);

      // as Chromium reports it: a window error with a message and no error object
      window.dispatchEvent(new ErrorEvent("error", { message: RESIZE_OBSERVER_LINE }));
      console.error("[board]", "the side panel is gone");
      console.error(new Error("another error"));
      console.error(RESIZE_OBSERVER_LINE);

      // Vitest's runner printed the window error: without the filter it is a complaint of its own
      expect(complaints.mock.calls).toHaveLength(4);
      expect(complaints.mock.calls[0]).toEqual([new Error(RESIZE_OBSERVER_LINE)]);
      expect(complaintsOf(complaints)).toEqual([
        ["[board]", "the side panel is gone"],
        [new Error("another error")],
        [RESIZE_OBSERVER_LINE],
      ]);
    });
  });
});

describe("the edges of the contract", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
    vi.restoreAllMocks();
  });

  const track = (board: MountedBoard): MountedBoard => {
    cleanups.push(board.destroy);
    return board;
  };

  /** the canvas follows the document within a few commits, and slower on a busy machine */
  const SOON = { timeout: 5000 };
  /** past the rest of a move by the arrow keys (KEY_MOVE_REST_MS in board-flow.tsx, 400 ms) */
  const RESTED_MS = 650;
  /** one step of an arrow key, in board px (React Flow's own) */
  const KEY_STEP = 5;

  const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
  const microtask = (): Promise<void> => new Promise((resolve) => queueMicrotask(resolve));

  /** how often onContentChanged was called since */
  function countChanges(board: MountedBoard): () => number {
    let changes = 0;
    board.modeler.onContentChanged(() => changes++);
    return () => changes;
  }

  const NOTE = "n_note_b";
  /** board A with its second note somewhere else */
  const noteAt = (x: number, y: number): string => {
    const moved = BOARD_A.replace(`"x":760,"y":80`, `"x":${x},"y":${y}`);
    if (moved === BOARD_A) throw new Error("board A has no note at 760, 80");
    return moved;
  };
  /** where the canvas shows a node: the transform React Flow gives its wrapper */
  const shownAt = (x: number, y: number): string => `translate(${x}px, ${y}px)`;

  /** the note selected and focused, as after a click on it: React Flow moves such a node by the arrow keys */
  async function focusedNote(board: MountedBoard): Promise<HTMLElement> {
    expect(board.modeler.elements.reveal(NOTE)).toBe(true);
    const wrapper = board.node(NOTE);
    await expect.poll(() => wrapper.classList.contains("selected"), SOON).toBe(true);
    await board.settle();
    wrapper.focus();
    expect(document.activeElement).toBe(wrapper);
    return wrapper;
  }

  /**
   * One arrow key on the focused note: the canvas shows the step, and the document does not hold
   * it yet. React commits the step in a microtask, and no timer runs before a microtask: whatever
   * the test does next meets the move inside its rest, however busy the machine is.
   */
  async function stepRight(board: MountedBoard, wrapper: HTMLElement): Promise<void> {
    const before = board.modeler.exportText();
    expect(key(wrapper, "ArrowRight").defaultPrevented).toBe(true);
    await microtask();
    expect(wrapper.style.transform).toBe(shownAt(760 + KEY_STEP, 80));
    expect(board.modeler.exportText()).toBe(before);
  }

  describe("a move by the arrow keys", () => {
    it("is written once the keys rest, as one change that one undo takes back", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const changes = countChanges(board);
      const wrapper = await focusedNote(board);

      key(wrapper, "ArrowRight");
      key(wrapper, "ArrowRight");
      key(wrapper, "ArrowDown");
      await microtask();
      expect(wrapper.style.transform).toBe(shownAt(770, 85));
      expect(modeler.exportText()).toBe(BOARD_A);
      expect(changes()).toBe(0);

      await expect.poll(() => modeler.exportText(), SOON).toBe(noteAt(770, 85));
      expect(changes()).toBe(1);
      expect(modeler.board.store.undo.undoStack).toHaveLength(1);
      modeler.board.undo();
      expect(modeler.exportText()).toBe(BOARD_A);
    });

    it("is given up by an import inside its rest: no write, no event, no entry of the history", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const { undo } = modeler.board.store;
      const changes = countChanges(board);
      const wrapper = await focusedNote(board);

      // a peer moved the same note meanwhile, and the host imports the text that says so
      await stepRight(board, wrapper);
      const theirs = noteAt(100, 900);
      await modeler.importText(theirs);
      expect(modeler.exportText()).toBe(theirs);
      await sleep(RESTED_MS);
      expect(modeler.exportText()).toBe(theirs);
      expect(changes()).toBe(0);
      expect(undo.undoStack).toHaveLength(0);
      expect(board.node(NOTE).style.transform).toBe(shownAt(100, 900));
    });

    it("is given up by an import of the same text too, and the node stands where the document has it", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const { undo } = modeler.board.store;
      const changes = countChanges(board);
      const wrapper = await focusedNote(board);

      await stepRight(board, wrapper);
      await modeler.importText(BOARD_A);
      await expect.poll(() => wrapper.style.transform, SOON).toBe(shownAt(760, 80));
      await sleep(RESTED_MS);
      expect(modeler.exportText()).toBe(BOARD_A);
      expect(changes()).toBe(0);
      expect(undo.undoStack).toHaveLength(0);

      // the next key starts from the document's place, not from the one that was given up
      expect(key(wrapper, "ArrowRight").defaultPrevented).toBe(true);
      await expect.poll(() => modeler.exportText(), SOON).toBe(noteAt(760 + KEY_STEP, 80));
      expect(changes()).toBe(1);
    });

    it("is kept by an import that is refused", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const changes = countChanges(board);
      const wrapper = await focusedNote(board);

      await stepRight(board, wrapper);
      await expect(modeler.importText(INVALID[0] ?? "")).rejects.toThrow("not a board");
      await expect.poll(() => modeler.exportText(), SOON).toBe(noteAt(760 + KEY_STEP, 80));
      expect(changes()).toBe(1);
    });

    it("is written for a node whose id is __proto__, which only a live document can hold", async () => {
      // the reader refuses that id in a file (schema-model/format.ts); a peer's document has no reader
      const id = "__proto__";
      const doc = createBoardDoc(BOARD_A);
      const board = track(await mountBoard(BOARD_A, { liveDocument: doc }));
      const { modeler } = board;
      doc.transact(() => {
        const elements = doc.getMap<Y.Map<unknown>>(ELEMENTS_KEY);
        const copy = new Y.Map<unknown>();
        for (const [name, value] of elements.get(NOTE)?.entries() ?? []) copy.set(name, value);
        elements.set(id, copy);
      }, "peer");
      await expect.poll(() => modeler.elements.reveal(id), SOON).toBe(true);
      await expect
        .poll(
          () => board.element.querySelector(`.react-flow__node[data-id="${id}"].selected`),
          SOON,
        )
        .not.toBeNull();
      const wrapper = board.node(id);
      await board.settle();
      wrapper.focus();

      key(wrapper, "ArrowRight");
      await microtask();
      expect(wrapper.style.transform).toBe(shownAt(760 + KEY_STEP, 80));
      await expect.poll(() => readSnapshot(doc).elements[id]?.x, SOON).toBe(760 + KEY_STEP);
    });

    it("is written when the board is destroyed inside its rest, and no listener hears of it", async () => {
      // a document of the host's, which is still there to read once the board is gone
      const doc = createBoardDoc(BOARD_A);
      const board = track(await mountBoard(BOARD_A, { liveDocument: doc }));
      const changes = countChanges(board);
      const wrapper = await focusedNote(board);

      await stepRight(board, wrapper);
      board.modeler.destroy();
      const moved = noteAt(760 + KEY_STEP, 80);
      expect(BoardStore.textOf(doc)).toBe(moved);
      expect(changes()).toBe(0);
      await sleep(RESTED_MS);
      expect(BoardStore.textOf(doc)).toBe(moved);
      expect(changes()).toBe(0);
    });

    it("does not keep the board from going when an observer of the host's document throws at that write", async () => {
      const complaints = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const doc = createBoardDoc(BOARD_A);
      const board = track(await mountBoard(BOARD_A, { liveDocument: doc }));
      const wrapper = await focusedNote(board);
      await stepRight(board, wrapper);
      // as a provider that was closed before the board: its update handler has nowhere to send
      doc.on("update", () => {
        throw new Error("the provider is closed");
      });

      expect(() => board.modeler.destroy()).not.toThrow();
      expect(BoardStore.textOf(doc)).toBe(noteAt(760 + KEY_STEP, 80));
      await microtask();
      expect(board.element.querySelector(".board-module")).toBeNull();
      expect(complaintsOf(complaints).map((call) => call.slice(0, 2))).toEqual([
        ["[board]", "the last write of a destroyed board failed: the provider is closed"],
      ]);
    });
  });

  describe("the change event of a board", () => {
    it("compares a gesture with the text a foreign transaction left, without a live document too", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const { store } = modeler.board;
      const changes = countChanges(board);

      // a write under another origin into the board's own document, as the exported reconcileSnapshot makes it
      const theirs = noteAt(900, 80);
      reconcileSnapshot(store.doc, decodeBoard(theirs));
      expect(modeler.exportText()).toBe(theirs);
      expect(changes()).toBe(0);
      // the place that write gave the note already: written again, and no change
      store.writeDrop({ [NOTE]: { x: 900, y: 80 } });
      expect(changes()).toBe(0);
      // back to where the note was at the import: a change of the document as it stands
      store.writeDrop({ [NOTE]: { x: 760, y: 80 } });
      expect(modeler.exportText()).toBe(BOARD_A);
      expect(changes()).toBe(1);
    });

    it("reports an amend as this board's change, and no undo takes it back", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const { store } = modeler.board;
      const exported: string[] = [];
      modeler.onContentChanged(() => exported.push(modeler.exportText()));

      store.amend((tx) => tx.update(NOTE, { x: 900 }));
      expect(exported).toEqual([noteAt(900, 80)]);
      expect(store.undo.undoStack).toHaveLength(0);
      modeler.board.undo();
      expect(modeler.exportText()).toBe(noteAt(900, 80));
      // an amend that leaves the text as it is reports nothing
      store.amend((tx) => tx.update(NOTE, { x: 900 }));
      expect(exported).toHaveLength(1);
    });

    it("does not call a listener that an earlier listener of the same delivery unsubscribed", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;

      const changes: string[] = [];
      let leave = (): void => undefined;
      modeler.onContentChanged(() => {
        changes.push("first");
        leave();
      });
      leave = modeler.onContentChanged(() => changes.push("second"));
      modeler.onContentChanged(() => changes.push("third"));
      modeler.board.store.addNode(
        { type: "text", text: "New", ...NEW_NODE.text },
        { x: 0, y: 900 },
      );
      expect(changes).toEqual(["first", "third"]);

      const selections: string[] = [];
      modeler.elements.onSelection(() => {
        selections.push("first");
        leave();
      });
      leave = modeler.elements.onSelection(() => selections.push("second"));
      modeler.elements.onSelection(() => selections.push("third"));
      expect(modeler.elements.reveal(NOTE)).toBe(true);
      expect(selections).toEqual(["first", "third"]);
    });
  });

  describe("an import and the canvas it waits for", () => {
    it("resolves only once the canvas the board was attached to exists", async () => {
      const element = attachedHost();
      const modeler = createCollaborativeModeler();
      cleanups.push(() => {
        modeler.destroy();
        element.parentElement?.remove();
      });
      let canvas = false;
      void modeler.board.mounted.then(() => (canvas = true));
      modeler.attachTo(element);
      await modeler.importText(BOARD_A);
      expect(canvas).toBe(true);
      expect(element.querySelector(".react-flow__viewport")).not.toBeNull();
    });

    it("is refused at once when the board is destroyed while it waits", async () => {
      const element = attachedHost();
      const modeler = createCollaborativeModeler();
      cleanups.push(() => element.parentElement?.remove());
      modeler.attachTo(element);
      const outcome = modeler.importText(BOARD_A).then(
        () => "resolved",
        (error: unknown) => (error instanceof Error ? error.message : String(error)),
      );
      // the import has written by now and waits for the canvas, which is not there yet
      await microtask();
      await microtask();
      expect(modeler.exportText()).toBe(BOARD_A);
      expect(element.querySelector(".react-flow__viewport")).toBeNull();

      modeler.destroy();
      const waited = await Promise.race([outcome, sleep(2000).then(() => "still waiting")]);
      expect(waited).toBe("the board was destroyed during the import");
    });

    it("resolves although the host's free area throws, with the fit of the whole box", async () => {
      const complaints = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const plain = track(await mountBoard(BOARD_A));
      const board = track(
        await mountBoard(BOARD_A, {
          freeArea: {
            insets() {
              throw new Error("the side panel is gone");
            },
          },
        }),
      );
      expect(board.modeler.exportText()).toBe(BOARD_A);
      expect(board.modeler.getViewState()).toEqual(plain.modeler.getViewState());
      expect(complaintsOf(complaints).map((call) => call[0])).toEqual(["[board]"]);
    });
  });

  describe("the view of a board the person moved by hand", () => {
    const PAN_STEP = 40;

    /** a point of the pane with nothing of the board over it: where a person presses to pan */
    const barePoint = (pane: Element): { x: number; y: number } => {
      const box = pane.getBoundingClientRect();
      for (let y = box.bottom - 12; y > box.top; y -= 24) {
        for (let x = box.left + 12; x < box.right; x += 24) {
          if (document.elementFromPoint(x, y) === pane) return { x, y };
        }
      }
      throw new Error("the pane has no bare point to press on");
    };
    // React Flow pans with d3-zoom, which binds the move and the release on the event's view
    const mouse = (target: EventTarget, type: string, x: number, y: number): void => {
      target.dispatchEvent(
        new MouseEvent(type, {
          bubbles: true,
          cancelable: true,
          view: window,
          clientX: x,
          clientY: y,
        }),
      );
    };
    /** a press on the bare pane, moved `steps` times to the right and released */
    function panRight(board: MountedBoard, steps: number): void {
      const pane = board.pane();
      const start = barePoint(pane);
      mouse(pane, "mousedown", start.x, start.y);
      for (let step = 1; step <= steps; step++) {
        mouse(window, "mousemove", start.x + step * PAN_STEP, start.y);
      }
      mouse(window, "mouseup", start.x + steps * PAN_STEP, start.y);
    }
    const insideHost = (board: MountedBoard, id: string): boolean => {
      const node = board.node(id).getBoundingClientRect();
      const host = board.element.getBoundingClientRect();
      return (
        node.left >= host.left &&
        node.right <= host.right &&
        node.top >= host.top &&
        node.bottom <= host.bottom
      );
    };
    const viewOf = (board: MountedBoard): Viewport => board.modeler.getViewState() as Viewport;

    it("is where a revealed element is looked for, not the view that was set last", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler } = board;
      const fitted = viewOf(board);
      expect(insideHost(board, NOTE)).toBe(true);

      // the fit leaves 24 px beside the note: three steps put its right edge out of the box
      panRight(board, 3);
      await board.settle();
      const panned = viewOf(board);
      expect(panned.x).toBeCloseTo(fitted.x + 3 * PAN_STEP, 6);
      expect(panned.zoom).toBe(fitted.zoom);
      expect(insideHost(board, NOTE)).toBe(false);

      expect(modeler.elements.reveal(NOTE)).toBe(true);
      await board.settle();
      expect(insideHost(board, NOTE)).toBe(true);
      // brought into view at the zoom the person had
      expect(viewOf(board).zoom).toBe(panned.zoom);
    });

    it("is still answered when the board is destroyed, until its canvas is gone", async () => {
      const board = track(await mountBoard(BOARD_A));
      const { modeler, element } = board;
      const fitted = viewOf(board);
      panRight(board, 2);
      await board.settle();
      const left = viewOf(board);
      expect(left.x).toBeCloseTo(fitted.x + 2 * PAN_STEP, 6);

      modeler.destroy();
      expect(modeler.getViewState()).toEqual(left);
      await microtask();
      expect(element.querySelector(".board-module")).toBeNull();
      // As built, and not as meant: React Flow resets its store before the board asks it one last
      // time, so the view the destroy kept is overwritten with the reset one (the guide's Deferred
      // section has it). A host that keeps a view reads it before it destroys the board.
      expect(modeler.getViewState()).toEqual({ x: 0, y: 0, zoom: 1 });
    });
  });
});

describe("the option liveDocument", () => {
  interface LiveBoard {
    readonly modeler: CollaborativeBoard;
    /** the element the board was attached to */
    readonly element: HTMLElement;
    /** how often onContentChanged was called since the board was made */
    changes(): number;
  }

  const cleanups: Array<() => void> = [];

  afterEach(() => {
    for (const cleanup of cleanups.splice(0)) cleanup();
  });

  /** a board on `doc`, attached and mounted, with no import; `first` runs before it is attached */
  async function mountLive(
    doc: Y.Doc,
    options: BoardModelerOptions = {},
    first?: (modeler: CollaborativeBoard) => void,
  ): Promise<LiveBoard> {
    const element = attachedHost();
    const modeler = createCollaborativeModeler({ ...options, liveDocument: doc });
    cleanups.push(() => {
      modeler.destroy();
      element.parentElement?.remove();
    });
    let changes = 0;
    modeler.onContentChanged(() => changes++);
    first?.(modeler);
    modeler.attachTo(element);
    await modeler.board.mounted;
    return { modeler, element, changes: () => changes };
  }

  /** a board that keeps a document of its own, filled by an import */
  async function mountOwn(text: string): Promise<CollaborativeBoard> {
    const board = await mountBoard(text);
    cleanups.push(board.destroy);
    return board.modeler;
  }

  const shownNodes = (element: HTMLElement): string[] =>
    [...element.querySelectorAll(".react-flow__node")]
      .map((node) => node.getAttribute("data-id") ?? "")
      .sort();

  /** a change as a sync provider applies it: a transaction that is not this board's own */
  function asPeer(doc: Y.Doc, id: string, attrs: Record<string, unknown>): void {
    doc.transact(() => {
      const element = doc.getMap(ELEMENTS_KEY).get(id);
      if (!(element instanceof Y.Map)) throw new Error(`the document has no element ${id}`);
      for (const [key, value] of Object.entries(attrs)) element.set(key, value);
    }, "peer");
  }

  const microtask = (): Promise<void> => new Promise((resolve) => queueMicrotask(resolve));

  /** the canvas draws a change of the document some commits later, and slower on a busy machine */
  const SOON = { timeout: 5000 };

  describe("a board on a live document of the host", () => {
    it("shows the document without an import, fitted as an import fits it", async () => {
      const live = await mountLive(createBoardDoc(BOARD_A));
      await expect
        .poll(() => shownNodes(live.element), SOON)
        .toEqual(["n_group", "n_note_a", "n_note_b"]);

      const own = await mountOwn(BOARD_A);
      const fitted = own.getViewState();
      expect(fitted).not.toEqual({ x: 0, y: 0, zoom: 1 });
      expect(live.modeler.getViewState()).toEqual(fitted);
      expect(live.modeler.exportText()).toBe(BOARD_A);
      expect(live.changes()).toBe(0);
    });

    it("does not fit a document for a host that fits itself or that set a view before", async () => {
      const unfitted = await mountLive(createBoardDoc(BOARD_A), { fitOnImport: false });
      expect(unfitted.modeler.getViewState()).toEqual({ x: 0, y: 0, zoom: 1 });

      const chosen = { x: -150, y: 60, zoom: 0.5 };
      const viewed = await mountLive(createBoardDoc(BOARD_A), {}, (modeler) =>
        modeler.setViewState(chosen),
      );
      expect(viewed.modeler.getViewState()).toEqual(chosen);
    });

    /** board A as a provider's first sync brings it: one update, not this board's own */
    const syncBoardA = (doc: Y.Doc): void =>
      Y.applyUpdate(doc, Y.encodeStateAsUpdate(createBoardDoc(BOARD_A)), "peer");
    const PLAIN = { x: 0, y: 0, zoom: 1 };

    it("fits a document that was empty at the attach once a peer gives it its first node", async () => {
      const doc = new Y.Doc();
      const live = await mountLive(doc);
      expect(live.modeler.getViewState()).toEqual(PLAIN);

      syncBoardA(doc);
      const fitted = (await mountOwn(BOARD_A)).getViewState();
      expect(fitted).not.toEqual(PLAIN);
      expect(live.modeler.getViewState()).toEqual(fitted);
      expect(live.modeler.exportText()).toBe(BOARD_A);
      expect(live.changes()).toBe(0);
      await expect
        .poll(() => shownNodes(live.element), SOON)
        .toEqual(["n_group", "n_note_a", "n_note_b"]);

      // once: what a peer changes afterwards moves no view
      asPeer(doc, "n_note_b", { x: 4000 });
      expect(live.modeler.getViewState()).toEqual(fitted);
    });

    it("fits it too when the first node arrives before the canvas is there", async () => {
      const doc = new Y.Doc();
      const element = attachedHost();
      const modeler = createCollaborativeModeler({ liveDocument: doc });
      cleanups.push(() => {
        modeler.destroy();
        element.parentElement?.remove();
      });
      modeler.attachTo(element);
      syncBoardA(doc);
      await modeler.board.mounted;
      expect(modeler.getViewState()).toEqual((await mountOwn(BOARD_A)).getViewState());
    });

    it("does not fit it late for a host that fits itself, set a view or imported meanwhile", async () => {
      const unfitted = await mountLive(new Y.Doc(), { fitOnImport: false });
      syncBoardA(unfitted.modeler.board.store.doc);
      expect(unfitted.modeler.getViewState()).toEqual(PLAIN);

      const chosen = { x: -150, y: 60, zoom: 0.5 };
      const viewed = await mountLive(new Y.Doc());
      viewed.modeler.setViewState(chosen);
      syncBoardA(viewed.modeler.board.store.doc);
      expect(viewed.modeler.getViewState()).toEqual(chosen);

      const imported = await mountLive(new Y.Doc());
      await imported.modeler.importText(BOARD_EMPTY);
      syncBoardA(imported.modeler.board.store.doc);
      expect(imported.modeler.getViewState()).toEqual(PLAIN);
    });

    it("does not fit it for a first node this board's own gesture made, nor for what follows", async () => {
      const doc = new Y.Doc();
      const live = await mountLive(doc);
      live.modeler.board.store.addNode(
        { type: "text", text: "Mine", ...NEW_NODE.text },
        { x: 900, y: 700 },
      );
      expect(live.changes()).toBe(1);
      expect(live.modeler.getViewState()).toEqual(PLAIN);

      syncBoardA(doc);
      expect(live.modeler.getViewState()).toEqual(PLAIN);
    });

    it("draws a peer's change and reports none, and reports this board's own gesture", async () => {
      const doc = createBoardDoc(BOARD_A);
      const live = await mountLive(doc);
      const { modeler } = live;
      await expect.poll(() => shownNodes(live.element), SOON).toHaveLength(3);

      // the peer: a document of its own with the same board, whose change arrives as an update
      const peer = new Y.Doc();
      Y.applyUpdate(peer, Y.encodeStateAsUpdate(doc));
      const peerStore = new BoardStore(peer);
      const theirs = peerStore.addNode(
        { type: "text", text: "From a peer", ...NEW_NODE.text },
        { x: 400, y: 700 },
      );
      Y.applyUpdate(doc, Y.encodeStateAsUpdate(peer), "peer");
      expect(live.changes()).toBe(0);
      expect(modeler.exportText()).toBe(peerStore.text());
      expect(modeler.exportText()).not.toBe(BOARD_A);
      await expect.poll(() => shownNodes(live.element), SOON).toContain(theirs);
      expect(live.changes()).toBe(0);

      const exported: string[] = [];
      modeler.onContentChanged(() => exported.push(modeler.exportText()));
      const mine = modeler.board.store.addNode(
        { type: "text", text: "Mine", ...NEW_NODE.text },
        { x: 900, y: 700 },
      );
      expect(live.changes()).toBe(1);
      // inside the listener the export already held the new node, next to the peer's
      expect(exported).toEqual([BoardStore.textOf(doc)]);
      expect(exported[0]).toContain(`"id":"${mine}"`);
      expect(exported[0]).toContain(`"id":"${theirs}"`);
      await expect.poll(() => shownNodes(live.element), SOON).toContain(mine);
    });

    it("compares a gesture with the text a peer left, not with the one it saw last", async () => {
      const doc = createBoardDoc(BOARD_A);
      const live = await mountLive(doc);
      const { store } = live.modeler.board;

      asPeer(doc, "n_note_b", { x: 900 });
      expect(live.changes()).toBe(0);
      // back to where the note was when this board was made: a change of the document as it stands
      store.writeDrop({ n_note_b: { x: 760, y: 80 } });
      expect(BoardStore.textOf(doc)).toBe(BOARD_A);
      expect(live.changes()).toBe(1);

      asPeer(doc, "n_note_b", { x: 900 });
      // the place the peer gave it already: written again, and no change
      store.writeDrop({ n_note_b: { x: 900, y: 80 } });
      expect(live.changes()).toBe(1);
    });

    it("imports into the document it was given, and only what differs", async () => {
      const doc = createBoardDoc(BOARD_A);
      const live = await mountLive(doc);
      const { modeler } = live;
      expect(modeler.board.store.doc).toBe(doc);
      // whoever shares the document gets an import as updates of it
      const peer = new Y.Doc();
      Y.applyUpdate(peer, Y.encodeStateAsUpdate(doc));
      doc.on("update", (update: Uint8Array) => Y.applyUpdate(peer, update));

      const untouched = doc.getMap(ELEMENTS_KEY).get("n_note_a");
      const moved = BOARD_A.replace(`"x":760`, `"x":800`);
      expect(moved).not.toBe(BOARD_A);
      await modeler.importText(moved);
      expect(BoardStore.textOf(doc)).toBe(moved);
      expect(BoardStore.textOf(peer)).toBe(moved);
      expect(doc.getMap(ELEMENTS_KEY).get("n_note_a")).toBe(untouched);

      await modeler.importText(BOARD_B);
      expect(BoardStore.textOf(doc)).toBe(BOARD_B);
      expect(BoardStore.textOf(peer)).toBe(BOARD_B);
      await expect
        .poll(() => shownNodes(live.element), SOON)
        .toEqual(["n_image", "n_order", "n_remark"]);
      expect(live.changes()).toBe(0);
    });

    it("leaves the document to the host when it is destroyed", async () => {
      const doc = createBoardDoc(BOARD_A);
      const live = await mountLive(doc);
      await expect.poll(() => shownNodes(live.element), SOON).toHaveLength(3);

      live.modeler.destroy();
      await microtask();
      // the teardown ran: the canvas is gone
      expect(live.element.querySelector(".board-module")).toBeNull();
      expect(doc.isDestroyed).toBe(false);
      expect(BoardStore.textOf(doc)).toBe(BOARD_A);
      // the host and its peers go on with it, and the board that is gone hears nothing of it
      asPeer(doc, "n_note_b", { x: 900 });
      expect(BoardStore.textOf(doc)).toBe(BOARD_A.replace(`"x":760`, `"x":900`));
      expect(live.changes()).toBe(0);

      // a document of the board's own goes with the board
      const own = await mountOwn(BOARD_A);
      const ownDoc = own.board.store.doc;
      own.destroy();
      await microtask();
      expect(ownDoc.isDestroyed).toBe(true);
    });
  });
});
