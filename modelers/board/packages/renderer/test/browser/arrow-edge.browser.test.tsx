/**
 * What an arrow draws (src/edges/arrow-edge.tsx with arrow-shape.ts): its line, its head and its
 * label, and what its own controls write. The nodes have files of their own.
 */
import { Position } from "@xyflow/react";
import { afterEach, describe, expect, it } from "vitest";
import { ArrowGeometry, ArrowPath } from "../../src/edges/index.js";
import { BOARD_LOCAL } from "../../src/index.js";
import { BOARD_A, BOARD_B } from "../support/board-texts.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { doubleClick, key } from "../support/pointer.js";
import { createTestHost } from "../support/test-host.js";

let mounted: MountedBoard | undefined;

async function mount(...args: Parameters<typeof mountBoard>): Promise<MountedBoard> {
  mounted = await mountBoard(...args);
  return mounted;
}

afterEach(() => {
  mounted?.destroy();
  mounted = undefined;
});

function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`the board shows no ${what}`);
  return value;
}

const part = <T extends Element = HTMLElement>(within: Element, selector: string): T =>
  present(within.querySelector<T>(selector), selector);

/** how many gestures the board wrote into its document since this was called */
function countWrites(board: MountedBoard): () => number {
  let writes = 0;
  board.modeler.board.store.doc.on("afterTransaction", (transaction: { origin: unknown }) => {
    if (transaction.origin === BOARD_LOCAL) writes += 1;
  });
  return () => writes;
}

const labelOf = (board: MountedBoard, id: string): string | undefined =>
  board.modeler.board.store.getSnapshot().edges.find((edge) => edge.id === id)?.attrs.label;

/**
 * React Flow measures a node a frame after it mounts, which mountBoard does not wait for, and
 * draws an arrow only between measured nodes. A resize starts from that measure.
 */
async function drawnArrow(board: MountedBoard, id: string): Promise<SVGGElement> {
  const selector = `.react-flow__edge[data-id="${id}"] g.board-arrow`;
  await expect.poll(() => board.element.querySelector(selector)).not.toBeNull();
  return part<SVGGElement>(board.element, selector);
}

describe("an arrow", () => {
  const labelLayer = (board: MountedBoard, id: string): HTMLElement | null =>
    board.element.querySelector<HTMLElement>(`.board-arrow-label[data-edge="${id}"]`);

  async function labelOfArrow(board: MountedBoard, id: string): Promise<HTMLElement> {
    await drawnArrow(board, id);
    await expect.poll(() => labelLayer(board, id)).not.toBeNull();
    return present(labelLayer(board, id), "arrow label");
  }

  async function inputOf(board: MountedBoard, id: string): Promise<HTMLInputElement> {
    const selector = "input.board-arrow-label__text";
    await expect.poll(() => labelLayer(board, id)?.querySelector(selector)).toBeTruthy();
    const input = part<HTMLInputElement>(present(labelLayer(board, id), "arrow label"), selector);
    await expect.poll(() => document.activeElement).toBe(input);
    return input;
  }

  it("draws a line with a filled head and its label beside it", async () => {
    const board = await mount(BOARD_A);
    const arrow = await drawnArrow(board, "e_note_to_note");

    expect(arrow.dataset.moving).toBe("false");
    const line = part<SVGPathElement>(arrow, "path.react-flow__edge-path.board-arrow__line");
    expect(line.getAttribute("d")).toMatch(/^M/);
    expect(part(arrow, "path.react-flow__edge-interaction").getAttribute("d")).toBe(
      line.getAttribute("d"),
    );
    const head = part<SVGPolygonElement>(arrow, "polygon.board-arrow__head");
    expect(head.points.numberOfItems).toBe(3);
    const label = await labelOfArrow(board, "e_note_to_note");
    expect(label.className).toBe("board-arrow-label nodrag nopan");
    expect(part(label, "span.board-arrow-label__text").textContent).toBe("leads to");
    expect(board.element.querySelector(".board-arrow-grip")).toBeNull();
  });

  it("opens its label on a double-click, and Enter writes it", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const id = "e_note_to_note";
    const label = await labelOfArrow(board, id);

    doubleClick(part(label, "span.board-arrow-label__text"));
    const input = await inputOf(board, id);
    expect(input.className).toBe(
      "board-arrow-label__text board-inline-input nodrag nopan nowheel nokey",
    );
    expect(input.value).toBe("leads to");
    expect(input.getAttribute("aria-label")).toBe("Arrow label");

    input.value = "follows";
    expect(key(input, "Enter").defaultPrevented).toBe(true);
    await expect.poll(() => label.querySelector("span")?.textContent).toBe("follows");
    expect(label.querySelector("input")).toBeNull();
    expect(labelOf(board, id)).toBe("follows");
    expect(writes()).toBe(1);
    expect(board.modeler.exportText()).toBe(BOARD_A.replace(`"leads to"`, `"follows"`));
  });

  it("opens an input on a double-click on its line, and an emptied label leaves the file", async () => {
    const board = await mount(BOARD_B, { host: createTestHost() });
    const id = "e_remark_to_order";
    const arrow = await drawnArrow(board, id);
    expect(labelLayer(board, id)).toBeNull();

    doubleClick(part(arrow, ".react-flow__edge-interaction"));
    const input = await inputOf(board, id);
    expect(input.value).toBe("");
    input.value = "blocks";
    key(input, "Enter");
    const shown = (): string | null | undefined =>
      labelLayer(board, id)?.querySelector("span.board-arrow-label__text")?.textContent;
    await expect.poll(shown).toBe("blocks");
    expect(labelOf(board, id)).toBe("blocks");
    expect(board.modeler.exportText()).toContain(`"label":"blocks"`);

    doubleClick(part(await labelOfArrow(board, id), "span.board-arrow-label__text"));
    const again = await inputOf(board, id);
    expect(again.value).toBe("blocks");
    again.value = "";
    key(again, "Enter");
    await expect.poll(() => board.modeler.exportText()).toBe(BOARD_B);
  });
});

describe("the shape of an arrow", () => {
  const source = { x: 0, y: 0, position: Position.Right };
  const target = { x: 200, y: 0, position: Position.Left };

  it("ends its line before the target, puts the head's tip on it and the label beside the line", () => {
    const shape = new ArrowGeometry(source, target).shape(10);
    expect(shape.path.startsWith("M0,0 C")).toBe(true);
    expect(shape.path.endsWith(" 190,0")).toBe(true);
    expect(shape.head).toEqual({ tip: "200,0", left: "189,-4.4", right: "189,4.4" });
    expect(shape.labelTransform).toMatch(/^translate\(-50%, -100%\) /);

    const down = new ArrowGeometry(
      { x: 0, y: 0, position: Position.Bottom },
      { x: 0, y: 200, position: Position.Top },
    ).shape(0);
    expect(down.path.endsWith(" 0,200")).toBe(true);
    expect(down.head).toEqual({ tip: "0,200", left: "4.4,189", right: "-4.4,189" });
    expect(down.labelTransform).toMatch(/^translate\(0, -50%\) /);
  });

  it("finds a point along the line from either end, and no further than its share of a short line", () => {
    const straight = "M0,0 C100,0 200,0 300,0";
    const from = (point: { x: number; y: number }): number[] => [Math.round(point.x), point.y];
    expect(from(new ArrowPath(straight).pointAlong(30, false))).toEqual([30, 0]);
    expect(from(new ArrowPath(straight).pointAlong(30, true))).toEqual([270, 0]);
    expect(from(new ArrowPath(straight).pointAlong(500, false))).toEqual([90, 0]);
    expect(from(new ArrowPath(straight).pointAlong(500, true, 0.5))).toEqual([150, 0]);
  });
});
