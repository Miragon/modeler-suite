/**
 * What a group draws (src/nodes/group-node.tsx): its frame and its name, and what its own
 * controls write. The other nodes and the arrows have files of their own.
 */
import { afterEach, describe, expect, it } from "vitest";
import { BOARD_LOCAL } from "../../src/index.js";
import { BOARD_A } from "../support/board-texts.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { centreOf, click, doubleClick, key } from "../support/pointer.js";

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

const textOf = (board: MountedBoard, id: string): string | undefined =>
  board.modeler.board.store.getSnapshot().nodes.find((node) => node.id === id)?.attrs.text;

/** where a node is in the board file: its box, relative to its group when it has one */
interface Placed {
  x: number;
  y: number;
  width: number;
  height: number;
  parent: string | undefined;
}

function placedOf(board: MountedBoard, id: string): Placed {
  const nodes = board.modeler.board.store.getSnapshot().nodes;
  const { attrs, parentId } = present(
    nodes.find((node) => node.id === id),
    id,
  );
  return { x: attrs.x, y: attrs.y, width: attrs.width, height: attrs.height, parent: parentId };
}

/**
 * React Flow measures a node a frame after it mounts, which mountBoard does not wait for, and
 * draws an arrow only between measured nodes. A resize starts from that measure.
 */
async function drawnArrow(board: MountedBoard, id: string): Promise<SVGGElement> {
  const selector = `.react-flow__edge[data-id="${id}"] g.board-arrow`;
  await expect.poll(() => board.element.querySelector(selector)).not.toBeNull();
  return part<SVGGElement>(board.element, selector);
}

/** a drag as d3-drag hears it: the press on the element, the move and the release on the window */
function drag(handle: Element, by: { x: number; y: number }): void {
  const from = centreOf(handle);
  const to = { clientX: from.clientX + by.x, clientY: from.clientY + by.y };
  const init = { bubbles: true, cancelable: true, view: window, button: 0 };
  handle.dispatchEvent(new MouseEvent("mousedown", { ...init, ...from, buttons: 1 }));
  window.dispatchEvent(new MouseEvent("mousemove", { ...init, ...to, buttons: 1 }));
  window.dispatchEvent(new MouseEvent("mouseup", { ...init, ...to }));
}

describe("a group", () => {
  const GROUP = "n_group";
  const MEMBER = "n_note_a";
  const CORNER = ".react-flow__resize-control.handle.top.left";
  const groupOf = (board: MountedBoard): HTMLElement => part(board.node(GROUP), ".board-group");

  it("shows its name on a frame of four edges that follows the board zoom", async () => {
    const board = await mount(BOARD_A);
    const group = groupOf(board);

    expect(group.dataset.receiving).toBe("false");
    expect(
      [...group.querySelectorAll<HTMLElement>(":scope > .board-group__edge")].map(
        (edge) => edge.dataset.side,
      ),
    ).toEqual(["top", "right", "bottom", "left"]);
    expect(part(group, ":scope > .board-group__label").textContent).toBe("Inbox");
    const { zoom } = board.modeler.getViewState() as { zoom: number };
    expect(group.style.getPropertyValue("--board-zoom")).toBe(String(zoom));

    board.modeler.setViewState({ x: 0, y: 0, zoom: 0.5 });
    expect(group.style.getPropertyValue("--board-zoom")).toBe("0.5");
  });

  it("is renamed where its name stands", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const group = groupOf(board);

    doubleClick(part(group, ".board-group__label"));
    await expect.poll(() => group.querySelector("input.board-group__label")).not.toBeNull();
    const input = part<HTMLInputElement>(group, "input.board-group__label");
    expect(input.value).toBe("Inbox");
    expect(input.getAttribute("aria-label")).toBe("Group name");
    await expect.poll(() => document.activeElement).toBe(input);

    input.value = "  Outbox ";
    expect(key(input, "Enter").defaultPrevented).toBe(true);
    await expect
      .poll(() => group.querySelector("span.board-group__label")?.textContent)
      .toBe("Outbox");
    expect(textOf(board, GROUP)).toBe("Outbox");
    expect(writes()).toBe(1);
  });

  /** selects the group and drags its top-left corner by board units; resolves with the group as written */
  async function dragCorner(board: MountedBoard, by: { x: number; y: number }): Promise<Placed> {
    const before = placedOf(board, GROUP);
    const { zoom } = board.modeler.getViewState() as { zoom: number };
    await drawnArrow(board, "e_note_to_note");
    click(board.node(GROUP));
    await expect.poll(() => board.node(GROUP).querySelector(CORNER)).not.toBeNull();
    drag(part(board.node(GROUP), CORNER), { x: by.x * zoom, y: by.y * zoom });
    await expect.poll(() => placedOf(board, GROUP).x).not.toBe(before.x);
    const after = placedOf(board, GROUP);
    // the pointer is in screen px, the file in whole board units
    expect(Math.abs(after.x - before.x - by.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - before.y - by.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.x + after.width - before.x - before.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y + after.height - before.y - before.height)).toBeLessThanOrEqual(1);
    return after;
  }

  it("keeps a member where it is on the board when its top-left corner is dragged", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const [group, member] = [placedOf(board, GROUP), placedOf(board, MEMBER)];

    const moved = await dragCorner(board, { x: 20, y: 10 });
    // a member's place is relative to the corner that moved: it gets the opposite move
    expect(placedOf(board, MEMBER)).toEqual({
      ...member,
      x: member.x - (moved.x - group.x),
      y: member.y - (moved.y - group.y),
    });
    expect(writes()).toBe(1);

    board.modeler.board.undo();
    expect(board.modeler.exportText()).toBe(BOARD_A);
  });

  it("lets go of a member that its frame no longer holds, where it is on the board", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const [group, member] = [placedOf(board, GROUP), placedOf(board, MEMBER)];
    expect(member.parent).toBe(GROUP);

    await dragCorner(board, { x: 300, y: 200 });
    await expect.poll(() => placedOf(board, MEMBER).parent).toBeUndefined();
    expect(placedOf(board, MEMBER)).toEqual({
      ...member,
      x: group.x + member.x,
      y: group.y + member.y,
      parent: undefined,
    });
    expect(writes()).toBe(2);
    expect(board.modeler.exportText()).not.toContain(`"parent":"${GROUP}"`);
  });
});
