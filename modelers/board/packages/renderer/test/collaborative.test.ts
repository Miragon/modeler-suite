/**
 * The contract factory as far as it runs without a canvas: `board.unmounted` on a board that was
 * never attached, which waits for the editors a board asked its host for. Its parts have their
 * own tests (view, elements, imports; the count of the editors in board-context); the factory
 * mounted runs in the browser project. The editors' own `destroy()` on a mounted board, armed,
 * late and twice, is held in browser/overlay-surface.browser.test.tsx.
 */
import { describe, expect, it } from "vitest";

import { createCollaborativeModeler } from "../src/index.js";
import { boardRuntimeOf } from "../src/testing/index.js";

/** every microtask queued before it has run: what settles without a further event has settled */
const drained = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** what happened, in order: each settle of a signal is one entry */
function journal(): { entries: string[]; note(entry: string): () => void } {
  const entries: string[] = [];
  return { entries, note: (entry) => () => void entries.push(entry) };
}

describe("the end of a board that was never attached", () => {
  it("is pending until destroy(), and settles once after it", async () => {
    const modeler = createCollaborativeModeler();
    const { entries, note } = journal();
    void modeler.board.unmounted.then(note("unmounted"));
    await drained();
    expect(entries).toEqual([]);

    modeler.destroy();
    // the canvas would unmount a microtask later: destroy() returns before the end
    expect(entries).toEqual([]);
    await modeler.board.unmounted;
    expect(entries).toEqual(["unmounted"]);
  });

  it("settles once when destroy() is called twice, and stays the same promise", async () => {
    const modeler = createCollaborativeModeler();
    const signal = modeler.board.unmounted;
    const { entries, note } = journal();
    void signal.then(note("unmounted"));

    modeler.destroy();
    modeler.destroy();
    await signal;
    modeler.destroy();
    await drained();
    expect(modeler.board.unmounted).toBe(signal);
    expect(entries).toEqual(["unmounted"]);
  });

  it("waits for an editor that is still on its way, and settles after it was dealt with", async () => {
    const modeler = createCollaborativeModeler();
    // a surface asked the host for an editor whose answer has not come
    const answered = boardRuntimeOf(modeler).askEditor();
    const { entries, note } = journal();
    void modeler.board.unmounted.then(note("unmounted"));

    modeler.destroy();
    await drained();
    expect(entries).toEqual([]);

    note("the late editor destroyed")();
    answered();
    await modeler.board.unmounted;
    expect(entries).toEqual(["the late editor destroyed", "unmounted"]);
  });
});
