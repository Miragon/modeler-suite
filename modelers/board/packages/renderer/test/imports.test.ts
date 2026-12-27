/**
 * The imports of the contract factory (src/collaborative/imports.ts): their order, a text they
 * refuse, an import called from inside a delivery or a gesture, the fit after it, and what an
 * import asks of the canvas (it gives up what the canvas holds back before it writes and only for
 * a text it accepts; it leaves the view alone while a model is edited).
 */
import { describe, expect, it } from "vitest";
import * as Y from "yjs";

import { BOARD_LOCAL, BoardStore, createBoardDoc, type Viewport } from "../src/index.js";
import { ImportQueue } from "../src/collaborative/imports.js";
import { BOARD_A, BOARD_B, BOARD_EMPTY } from "./support/board-texts.js";

describe("the imports of a board", () => {
  /**
   * An import queue on a document, with a canvas that draws within one macrotask. `canvas.editing`
   * says whether a model of the document is armed, and `canvas.dropped` holds the text the
   * document had each time the queue gave up what the canvas held back.
   */
  const queueOn = (doc: Y.Doc, options: { fitOnImport?: boolean | undefined } = {}) => {
    const store = new BoardStore(doc);
    const state = { destroyed: false, lastText: store.text() };
    const fits: Viewport[] = [];
    const canvas = { editing: false, dropped: [] as string[] };
    const { importText } = new ImportQueue(
      state,
      store,
      options,
      {
        fitted: () => ({ x: 7, y: 7, zoom: 0.7 }),
        setView: (next) => void fits.push(next),
        rendered: () => new Promise<void>((resolve) => setTimeout(resolve, 0)),
      },
      {
        dropHeld: () => void canvas.dropped.push(store.text()),
        editsModel: () => canvas.editing,
      },
    );
    /** every text the document went through and every import that settled, in that order */
    const events: string[] = [];
    const names = new Map([
      [BOARD_A, "A"],
      [BOARD_B, "B"],
      [BOARD_EMPTY, "empty"],
    ]);
    let last = store.text();
    doc.on("afterTransaction", () => {
      const text = store.text();
      if (text !== last) events.push(`wrote ${names.get(text) ?? "another text"}`);
      last = text;
    });
    const run = (text: string): Promise<unknown> =>
      importText(text).then(
        () => events.push(`imported ${names.get(text) ?? "another text"}`),
        (error: unknown) => events.push(`refused: ${(error as Error).message}`),
      );
    return { store, state, fits, canvas, events, importText, run };
  };

  it("starts none before the call returns", async () => {
    const { store, importText } = queueOn(new Y.Doc());
    const imported = importText(BOARD_A);
    expect(store.text()).toBe(BOARD_EMPTY);
    await expect(imported).resolves.toEqual({ warnings: [] });
    expect(store.text()).toBe(BOARD_A);
  });

  it("runs them one after another in the order they were called", async () => {
    const { store, events, run } = queueOn(new Y.Doc());
    await Promise.all([run(BOARD_A), run(BOARD_B), run(BOARD_EMPTY), run(BOARD_A)]);
    expect(events).toEqual([
      "wrote A",
      "imported A",
      "wrote B",
      "imported B",
      "wrote empty",
      "imported empty",
      "wrote A",
      "imported A",
    ]);
    expect(store.text()).toBe(BOARD_A);
  });

  it("goes on with the next one after a text it refused, which left no trace", async () => {
    const { store, state, fits, events, run } = queueOn(createBoardDoc(BOARD_B));
    await Promise.all([run("not a board at all"), run(BOARD_A)]);
    expect(events[0]).toMatch(/^refused: not a board: /);
    expect(events.slice(1)).toEqual(["wrote A", "imported A"]);
    expect(store.text()).toBe(BOARD_A);
    expect(state.lastText).toBe(BOARD_A);
    // only the accepted one fitted the view
    expect(fits).toEqual([{ x: 7, y: 7, zoom: 0.7 }]);
  });

  it("starts one that was called while another wrote only after that one resolved", async () => {
    const { store, events, run } = queueOn(new Y.Doc());
    let echoed: Promise<unknown> | undefined;
    const stop = store.subscribe(() => {
      // as a host does that echoes a peer's text from inside a delivery
      echoed ??= run(BOARD_B);
    });
    await run(BOARD_A);
    stop();
    expect(echoed).toBeDefined();
    await echoed;
    expect(events).toEqual(["wrote A", "imported A", "wrote B", "imported B"]);
  });

  it("starts one that a gesture's listener called only once the gesture returned", async () => {
    const doc = createBoardDoc(BOARD_A);
    const { store, events, run } = queueOn(doc);
    let echoed: Promise<unknown> | undefined;
    doc.on("afterTransaction", (transaction: Y.Transaction) => {
      if (transaction.origin === BOARD_LOCAL) echoed ??= run(BOARD_B);
    });
    store.writeDrop({ n_note_b: { x: 900, y: 300 } });
    // the gesture's own write stands when its call returns: the import has not begun
    expect(events).toEqual(["wrote another text"]);
    expect(store.getSnapshot().nodes.find((node) => node.id === "n_note_b")?.attrs.x).toBe(900);
    await echoed;
    expect(events).toEqual(["wrote another text", "wrote B", "imported B"]);
  });

  it("fits the view after every accepted import, unless the host fits itself", async () => {
    const fitting = queueOn(new Y.Doc());
    await fitting.importText(BOARD_A);
    await fitting.importText(BOARD_B);
    expect(fitting.fits).toHaveLength(2);
    const plain = queueOn(new Y.Doc(), { fitOnImport: false });
    await plain.importText(BOARD_A);
    expect(plain.fits).toEqual([]);
  });

  it("leaves the view alone while a model of the document is edited in place", async () => {
    const { fits, canvas, importText } = queueOn(new Y.Doc());
    canvas.editing = true;
    await importText(BOARD_B);
    expect(fits).toEqual([]);
    canvas.editing = false;
    await importText(BOARD_B);
    expect(fits).toHaveLength(1);
  });

  it("gives up what the canvas held back before it writes, and only for a text it accepts", async () => {
    const { store, canvas, run, importText } = queueOn(createBoardDoc(BOARD_A));
    await run("not a board at all");
    expect(canvas.dropped).toEqual([]);
    await importText(BOARD_B);
    // asked once, while the document still held the text the held moves were made on
    expect(canvas.dropped).toEqual([BOARD_A]);
    expect(store.text()).toBe(BOARD_B);
    // an import that changes nothing replaces the document all the same
    await importText(BOARD_B);
    expect(canvas.dropped).toEqual([BOARD_A, BOARD_B]);
  });

  it("empties the history, so an undo after it changes nothing", async () => {
    const { store, importText } = queueOn(createBoardDoc(BOARD_A));
    store.writeDrop({ n_note_b: { x: 900, y: 300 } });
    expect(store.undo.undoStack).toHaveLength(1);
    await importText(BOARD_B);
    expect(store.undo.undoStack).toHaveLength(0);
    store.undo.undo();
    expect(store.text()).toBe(BOARD_B);
  });

  it("refuses on a board that was destroyed, before and while it runs", async () => {
    const before = queueOn(new Y.Doc());
    before.state.destroyed = true;
    await expect(before.importText(BOARD_A)).rejects.toThrow("the board was destroyed");
    expect(before.store.text()).toBe(BOARD_EMPTY);

    const during = queueOn(new Y.Doc());
    const stop = during.store.subscribe(() => {
      during.state.destroyed = true;
    });
    await expect(during.importText(BOARD_A)).rejects.toThrow(
      "the board was destroyed during the import",
    );
    stop();
  });
});
