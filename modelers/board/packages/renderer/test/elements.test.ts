/**
 * The elements of the contract factory as far as they run without a canvas
 * (src/collaborative/elements.ts): their names, the ends of an arrow, the list, the boxes, the
 * reveal and the selection, a listener unsubscribed inside a delivery and one that destroys the
 * board.
 */
import { describe, expect, it } from "vitest";

import { BoardStore, createBoardDoc } from "../src/index.js";
import { ElementsSurface } from "../src/collaborative/elements.js";
import { MirroredSelection } from "../src/collaborative/selection.js";
import { type BoardSession, BoardViewControl } from "../src/collaborative/view.js";
import { session } from "./support/board-session.js";
import { BOARD_A, BOARD_B } from "./support/board-texts.js";

describe("the name of an element", () => {
  it("is the first line of its text that says something, without the marks in front", () => {
    expect(ElementsSurface.firstLine("First note")).toBe("First note");
    expect(ElementsSurface.firstLine("## Second note\n\nWith a list:\n\n- one\n- two")).toBe(
      "Second note",
    );
    expect(ElementsSurface.firstLine("\n\n  > quoted\nmore")).toBe("quoted");
    expect(ElementsSurface.firstLine("- one\n- two")).toBe("one");
    expect(ElementsSurface.firstLine("* * *\n# \nBelow the rule")).toBe("Below the rule");
  });

  it("keeps the marks that are not in front", () => {
    expect(ElementsSurface.firstLine("**bold** and `code`")).toBe("bold** and `code`");
    expect(ElementsSurface.firstLine("a - b # c")).toBe("a - b # c");
  });

  it("is absent for no text and for a text of marks alone", () => {
    expect(ElementsSurface.firstLine(undefined)).toBeUndefined();
    expect(ElementsSurface.firstLine("")).toBeUndefined();
    expect(ElementsSurface.firstLine("\n \n")).toBeUndefined();
    expect(ElementsSurface.firstLine("# \n> \n- ")).toBeUndefined();
  });

  it.each([
    ["a number", 5],
    ["an object", { a: 1 }],
    ["a list", ["First note"]],
    ["null", null],
    ["true", true],
  ])("is absent for %s where a text belongs", (_name, value) => {
    expect(ElementsSurface.firstLine(value)).toBeUndefined();
  });
});

describe("the end of an arrow", () => {
  const node = { x: 10, y: 20, width: 100, height: 40 };

  it("is the middle of the side it names", () => {
    expect(ElementsSurface.endPoint(node, "top")).toEqual({ x: 60, y: 20 });
    expect(ElementsSurface.endPoint(node, "bottom")).toEqual({ x: 60, y: 60 });
    expect(ElementsSurface.endPoint(node, "left")).toEqual({ x: 10, y: 40 });
    expect(ElementsSurface.endPoint(node, "right")).toEqual({ x: 110, y: 40 });
  });

  it("is the middle of the node without a side", () => {
    expect(ElementsSurface.endPoint(node, undefined)).toEqual({ x: 60, y: 40 });
  });
});

describe("the elements of a board that has no canvas", () => {
  const surfaceOf = (text: string, state: BoardSession = session()) => {
    const store = new BoardStore(createBoardDoc(text));
    const mirror = new MirroredSelection(state, store);
    const view = new BoardViewControl(state, store, {}, Promise.resolve()).control();
    return { store, mirror, elements: new ElementsSurface(state, store, mirror, view).surface() };
  };

  it("lists nodes and stored arrows under their ids, named by their text or their file", () => {
    expect(surfaceOf(BOARD_A).elements.list()).toEqual([
      { id: "n_group", name: "Inbox" },
      { id: "n_note_a", name: "First note" },
      { id: "n_note_b", name: "Second note" },
      { id: "e_note_to_note", name: "leads to" },
    ]);
    expect(surfaceOf(BOARD_B).elements.list()).toEqual([
      { id: "n_order", name: "processes/order-to-cash.bpmn" },
      { id: "n_remark", name: "Check the credit limit first." },
      { id: "n_image", name: "assets/sketch.svg" },
      { id: "e_remark_to_order" },
    ]);
  });

  it("lists an element whose text, label or file is no text under its id alone", () => {
    // what a hand edit or another tool may leave: the reader takes it, and the view draws it
    const odd = [
      String.raw`{"format":"structured-model","meta":{},"version":1}`,
      String.raw`{"id":"e_odd","kind":"edge","label":{"a":1},"source":"n_note","target":"n_model"}`,
      String.raw`{"height":200,"id":"n_group","kind":"node","text":["Inbox"],"type":"group","width":300,"x":0,"y":300,"z":"c"}`,
      String.raw`{"file":7,"height":100,"id":"n_model","kind":"node","type":"model","width":200,"x":300,"y":0,"z":"b"}`,
      String.raw`{"height":100,"id":"n_note","kind":"node","text":5,"type":"text","width":200,"x":0,"y":0,"z":"a"}`,
      String.raw`{"height":100,"id":"n_plain","kind":"node","text":"Still named","type":"text","width":200,"x":0,"y":150,"z":"d"}`,
      "",
    ].join("\n");
    const { elements } = surfaceOf(odd);
    expect(elements.list()).toEqual([
      { id: "n_note" },
      { id: "n_model" },
      { id: "n_group" },
      { id: "n_plain", name: "Still named" },
      { id: "e_odd" },
    ]);
    expect(elements.bounds("n_note")).toEqual({ x: 0, y: 0, width: 200, height: 100 });
  });

  it("gives a node its box on the board and an arrow the box around its two ends", () => {
    const { elements } = surfaceOf(BOARD_A);
    // a member's place is relative to its group in the file and absolute here
    expect(elements.bounds("n_note_a")).toEqual({ x: 40, y: 80, width: 240, height: 160 });
    expect(elements.bounds("n_note_b")).toEqual({ x: 760, y: 80, width: 240, height: 160 });
    // from the right side of n_note_a to the left side of n_note_b, both at the same height
    expect(elements.bounds("e_note_to_note")).toEqual({ x: 280, y: 160, width: 480, height: 0 });
    expect(elements.bounds("n_nobody")).toBeUndefined();
  });

  it("reveals what is on the board, selects it at once and tells the listeners once", () => {
    const { elements } = surfaceOf(BOARD_A);
    const heard: string[][] = [];
    elements.onSelection((ids) => heard.push(ids));
    expect(elements.reveal("n_nobody")).toBe(false);
    expect(elements.selection()).toEqual([]);
    expect(elements.reveal("n_note_b")).toBe(true);
    expect(elements.selection()).toEqual(["n_note_b"]);
    expect(elements.reveal("n_note_b")).toBe(true);
    expect(heard).toEqual([["n_note_b"]]);
  });

  it("leaves out of the selection what left the board since", () => {
    const { store, mirror, elements } = surfaceOf(BOARD_A);
    mirror.setSelection(["n_note_a", "n_nobody", "e_note_to_note"]);
    expect(elements.selection()).toEqual(["n_note_a", "e_note_to_note"]);
    store.gesture((tx) => tx.remove("e_note_to_note"));
    expect(elements.selection()).toEqual(["n_note_a"]);
  });

  it("does not tell a listener that an earlier listener of the same delivery took off", () => {
    const { elements } = surfaceOf(BOARD_A);
    const heard: string[] = [];
    let leave = (): void => undefined;
    elements.onSelection(() => {
      heard.push("first");
      leave();
    });
    leave = elements.onSelection(() => heard.push("second"));
    elements.onSelection(() => heard.push("third"));
    expect(elements.reveal("n_note_a")).toBe(true);
    expect(heard).toEqual(["first", "third"]);
    // the one that left stays away, the others hear the next selection too
    expect(elements.reveal("n_note_b")).toBe(true);
    expect(heard).toEqual(["first", "third", "first", "third"]);
  });

  it("stops a delivery when a listener destroyed the board, and reveals nothing afterwards", () => {
    const state = session();
    const { elements } = surfaceOf(BOARD_A, state);
    const heard: string[] = [];
    elements.onSelection(() => {
      heard.push("first");
      state.destroyed = true;
    });
    elements.onSelection(() => heard.push("second"));
    expect(elements.reveal("n_note_a")).toBe(true);
    expect(heard).toEqual(["first"]);
    expect(elements.reveal("n_note_b")).toBe(false);
  });
});
