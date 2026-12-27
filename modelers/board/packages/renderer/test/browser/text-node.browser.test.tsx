/**
 * What a note draws (src/nodes/text-node.tsx): its Markdown, and what its editor writes. The
 * other nodes and the arrows have files of their own.
 */
import { afterEach, describe, expect, it } from "vitest";
import { BOARD_LOCAL } from "../../src/index.js";
import { BOARD_A } from "../support/board-texts.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { centreOf, click, doubleClick, key } from "../support/pointer.js";
import { NEW_NODE } from "@miragon/board-schema-model";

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

const texts = (elements: Iterable<Element>): Array<string | null> =>
  [...elements].map((element) => element.textContent);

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

describe("a note", () => {
  const NOTE = "n_note_b";
  const SOURCE = "## Second note\n\nWith a list:\n\n- one\n- two";
  const noteOf = (board: MountedBoard, id = NOTE): HTMLElement =>
    part(board.node(id), ".board-text");
  const editorOf = (note: Element): HTMLTextAreaElement | null =>
    note.querySelector<HTMLTextAreaElement>("textarea.board-text__editor");

  async function openEditor(note: HTMLElement): Promise<HTMLTextAreaElement> {
    doubleClick(note);
    await expect.poll(() => editorOf(note)).not.toBeNull();
    const area = present(editorOf(note), "note editor");
    await expect.poll(() => document.activeElement).toBe(area);
    return area;
  }

  it("renders its Markdown once the engine has loaded", async () => {
    const board = await mount(BOARD_A);
    const note = noteOf(board);
    const body = part(note, ".board-text__body");

    await expect.poll(() => body.querySelector("h2")?.textContent).toBe("Second note");
    expect(texts(body.querySelectorAll("ul > li"))).toEqual(["one", "two"]);
    expect(texts(body.querySelectorAll("p"))).toEqual(["With a list:"]);
    expect(body.dataset.empty).toBe("false");
    expect(note.className).toBe("board-text");
    expect({ ...note.dataset }).toEqual({ color: "plain", editing: "false" });
    const first = part(noteOf(board, "n_note_a"), ".board-text__body");
    expect(texts(first.children)).toEqual(["First note"]);
    expect(board.runtime.lines).toEqual([]);

    // a line break in the text is a line break in the note
    board.modeler.board.store.gesture((tx) =>
      tx.update("n_note_a", { text: "One line\nand the next" }),
    );
    await expect.poll(() => first.querySelectorAll("p > br").length).toBe(1);
    expect(first.textContent?.trim()).toBe("One line\nand the next");
  });

  it("draws no HTML, script or picture a note's text asks for, and opens a web link in a new tab", async () => {
    const board = await mount(BOARD_A);
    const body = part(noteOf(board), ".board-text__body");
    await expect.poll(() => body.querySelector("h2")).not.toBeNull();
    const hostile = [
      "<script>window.noteRan = true</script>",
      '<b onclick="window.noteRan = true">bold</b>',
      "![a picture](https://example.org/a.png)",
      "[a script](javascript:window.noteRan=true)",
      "[the web](https://example.org/page)",
      "[a mail](mailto:someone@example.org)",
      "[another file](other.md)",
    ].join("\n\n");

    board.modeler.board.store.gesture((tx) => tx.update(NOTE, { text: hostile }));
    await expect.poll(() => body.querySelectorAll("a").length).toBe(4);
    expect(body.querySelector("script, b, img, [onclick]")).toBeNull();
    expect(body.textContent).toContain("<script>window.noteRan = true</script>");
    expect(body.textContent).toContain("[a script](javascript:window.noteRan=true)");
    // a picture is a node of the board, never a part of a note: its address stays, as a link.
    // A link that is no web or mail address leads nowhere from a board and loses its address
    const newTab = ["_blank", "noopener noreferrer"];
    expect(
      [...body.querySelectorAll("a")].map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.target,
        link.rel,
      ]),
    ).toEqual([
      ["a picture", "https://example.org/a.png", ...newTab],
      ["the web", "https://example.org/page", ...newTab],
      ["a mail", "mailto:someone@example.org", ...newTab],
      ["another file", null, "", ""],
    ]);
    expect("noteRan" in window).toBe(false);
  });

  it("opens its source on a double-click and writes nothing when the text stayed", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const note = noteOf(board);

    const area = await openEditor(note);
    expect(area.value).toBe(SOURCE);
    expect(note.className).toBe("board-text nodrag nopan nowheel nokey");
    expect(note.dataset.editing).toBe("true");
    expect(note.querySelector(".board-text__body")).toBeNull();

    area.blur();
    await expect.poll(() => note.dataset.editing).toBe("false");
    expect(editorOf(note)).toBeNull();
    expect(note.className).toBe("board-text");
    await expect.poll(() => note.querySelector("h2")?.textContent).toBe("Second note");
    expect(writes()).toBe(0);
    expect(board.modeler.exportText()).toBe(BOARD_A);
  });

  it("commits a changed text once when the textarea is left", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    let changes = 0;
    board.modeler.onContentChanged(() => void changes++);
    const note = noteOf(board);
    const changed = "## Changed\n\n- three";

    const area = await openEditor(note);
    area.value = changed;
    area.blur();
    await expect.poll(() => note.dataset.editing).toBe("false");
    expect(textOf(board, NOTE)).toBe(changed);
    expect(writes()).toBe(1);
    expect(changes).toBe(1);
    await expect.poll(() => note.querySelector("h2")?.textContent).toBe("Changed");
    expect(texts(note.querySelectorAll("li"))).toEqual(["three"]);

    board.modeler.board.undo();
    expect(board.modeler.exportText()).toBe(BOARD_A);
  });

  it.each([
    ["Escape", {}],
    ["Enter", { ctrlKey: true }],
    ["Enter", { metaKey: true }],
  ] as const)(
    "commits once on %s %o, and no key typed in it leaves the note",
    async (name, init) => {
      const board = await mount(BOARD_A);
      const writes = countWrites(board);
      const note = noteOf(board);
      const heardByThePage: string[] = [];
      const listen = (event: KeyboardEvent): void => void heardByThePage.push(event.key);

      const area = await openEditor(note);
      expect(board.modeler.elements.selection()).toEqual([NOTE]);
      area.value = "Typed";
      document.addEventListener("keydown", listen);
      try {
        expect(key(area, "Enter").defaultPrevented).toBe(false);
        expect(key(area, "Backspace").defaultPrevented).toBe(false);
        await board.settle();
        expect(note.isConnected).toBe(true);
        expect(note.dataset.editing).toBe("true");
        expect(writes()).toBe(0);

        expect(key(area, name, init).defaultPrevented).toBe(true);
      } finally {
        document.removeEventListener("keydown", listen);
      }
      expect(heardByThePage).toEqual([]);
      await expect.poll(() => note.dataset.editing).toBe("false");
      expect(textOf(board, NOTE)).toBe("Typed");
      expect(writes()).toBe(1);
    },
  );

  it("does not write its old text over a change that came while it was open", async () => {
    const board = await mount(BOARD_A);
    const note = noteOf(board);
    const area = await openEditor(note);

    board.modeler.board.store.gesture((tx) => tx.update(NOTE, { text: "A peer's sentence" }));
    // the open note is drawn again with the new text before anyone leaves it
    await board.settle();
    let changes = 0;
    board.modeler.onContentChanged(() => void changes++);
    area.blur();
    await expect.poll(() => note.dataset.editing).toBe("false");
    await board.settle();
    expect(textOf(board, NOTE)).toBe("A peer's sentence");
    expect(changes).toBe(0);
    expect(note.querySelector("p")?.textContent).toBe("A peer's sentence");
  });

  it("offers its grounds and its editor while it is selected", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const note = noteOf(board);
    const toolbar = (): HTMLElement | null =>
      board.element.querySelector<HTMLElement>(".board-node-toolbar[role='toolbar']");
    expect(toolbar()).toBeNull();

    click(board.node(NOTE));
    await expect.poll(() => toolbar()).not.toBeNull();
    const swatches = [
      ...present(toolbar(), "note toolbar").querySelectorAll<HTMLElement>("button.board-swatch"),
    ];
    expect(swatches.map((swatch) => swatch.dataset.color)).toEqual([
      "plain",
      "amber",
      "green",
      "blue",
      "red",
    ]);
    expect(swatches.map((swatch) => swatch.getAttribute("aria-pressed"))).toEqual([
      "true",
      "false",
      "false",
      "false",
      "false",
    ]);

    click(present(swatches[1], "amber swatch"));
    await expect.poll(() => note.dataset.color).toBe("amber");
    expect(writes()).toBe(1);
    expect(board.modeler.exportText()).toContain(`"color":"amber"`);
    expect(board.modeler.elements.selection()).toEqual([NOTE]);

    click(part(present(toolbar(), "note toolbar"), "button.board-node-toolbar__button"));
    await expect.poll(() => editorOf(note)).not.toBeNull();
    expect(toolbar()).toBeNull();
    expect(writes()).toBe(1);
  });

  it("writes its new size once when a corner is dragged", async () => {
    const board = await mount(BOARD_A);
    const writes = countWrites(board);
    const before = placedOf(board, NOTE);
    const { zoom } = board.modeler.getViewState() as { zoom: number };
    await drawnArrow(board, "e_note_to_note");

    click(board.node(NOTE));
    const corner = ".react-flow__resize-control.handle.bottom.right";
    await expect.poll(() => board.node(NOTE).querySelector(corner)).not.toBeNull();
    drag(part(board.node(NOTE), corner), { x: 40 * zoom, y: 20 * zoom });
    await expect.poll(() => placedOf(board, NOTE).width).not.toBe(before.width);
    const after = placedOf(board, NOTE);
    expect([after.x, after.y]).toEqual([before.x, before.y]);
    // the pointer is in screen px, the file in whole board units
    expect(Math.abs(after.width - before.width - 40)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.height - before.height - 20)).toBeLessThanOrEqual(1);
    expect(writes()).toBe(1);
  });

  it("opens in its editor when it was asked for before the note mounted", async () => {
    const board = await mount(BOARD_A);
    const { store } = board.modeler.board;

    const id = store.addNode({ type: "text", ...NEW_NODE.text, text: "" }, { x: 1200, y: 400 });
    board.runtime.gestures.requestEdit(id);
    await expect
      .poll(() => board.element.querySelector(`.react-flow__node[data-id="${id}"] textarea`))
      .not.toBeNull();
    const note = noteOf(board, id);
    expect(note.dataset.editing).toBe("true");
    await expect.poll(() => document.activeElement).toBe(editorOf(note));
    expect(noteOf(board).dataset.editing).toBe("false");
    expect(noteOf(board, "n_note_a").dataset.editing).toBe("false");
  });
});
