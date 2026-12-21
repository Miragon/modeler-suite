/**
 * The count of the editors a board asked its host for (src/runtime/board-context.tsx), which the
 * end of a board waits on: answered at once with none, after the last answer in any order, an
 * answer given twice counted once, and every waiter told.
 */
import { describe, expect, it } from "vitest";
import * as Y from "yjs";

import type { BoardOptions } from "../src/arming/index.js";
import { BoardStore } from "../src/index.js";
import { BoardRuntimeFactory } from "../src/runtime/index.js";

/** every microtask queued before it has run: what settles without a further event has settled */
const drained = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const PARAMS: BoardOptions = {
  viewport: { x: 0, y: 0, zoom: 1 },
  arm: null,
  armzoom: null,
  armedzoom: null,
  armreturn: null,
  armmotion: null,
};

/** what happened, in order: each settle of a signal is one entry */
function journal(): { entries: string[]; note(entry: string): () => void } {
  const entries: string[] = [];
  return { entries, note: (entry) => () => void entries.push(entry) };
}

describe("the editors a board asked its host for", () => {
  const runtime = () =>
    new BoardRuntimeFactory(PARAMS, { store: new BoardStore(new Y.Doc()), host: {} }).create();

  it("are all answered at once while none was asked for", async () => {
    const { entries, note } = journal();
    void runtime().editorsAnswered().then(note("answered"));
    await drained();
    expect(entries).toEqual(["answered"]);
  });

  it("are answered once the last of them was dealt with, whatever the order", async () => {
    const board = runtime();
    const first = board.askEditor();
    const second = board.askEditor();
    const { entries, note } = journal();
    void board.editorsAnswered().then(note("answered"));

    second();
    await drained();
    expect(entries).toEqual([]);
    first();
    await drained();
    expect(entries).toEqual(["answered"]);
  });

  it("count an answer that is given twice once", async () => {
    const board = runtime();
    const first = board.askEditor();
    const second = board.askEditor();
    const { entries, note } = journal();
    void board.editorsAnswered().then(note("answered"));

    first();
    first();
    await drained();
    expect(entries).toEqual([]);
    second();
    await drained();
    expect(entries).toEqual(["answered"]);
  });

  it("tell every waiter, also one that came while an answer was still out", async () => {
    const board = runtime();
    const { entries, note } = journal();
    void board.editorsAnswered().then(note("before"));
    const answered = board.askEditor();
    void board.editorsAnswered().then(note("while out"));

    await drained();
    expect(entries).toEqual(["before"]);
    answered();
    await drained();
    expect(entries).toEqual(["before", "while out"]);
  });
});
