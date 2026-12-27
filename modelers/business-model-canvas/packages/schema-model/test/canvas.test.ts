import { describe, expect, test } from "vitest";
import { BusinessModelCanvas, type CanvasDocument, type Sticky } from "../src/index.js";

const sticky = (id: string, extra: Partial<Sticky> = {}): Sticky => ({
  id,
  text: id,
  attributes: [],
  notes: [],
  ...extra,
});

describe("blocks", () => {
  test("a new block lands at its place in the method's order", () => {
    const { document } = BusinessModelCanvas.empty()
      .withStickyInserted("cost-structure", 0, sticky("a"))
      .withStickyInserted("customer-segments", 0, sticky("b"))
      .withStickyInserted("channels", 0, sticky("c"));
    expect(document.blocks.map((block) => block.blockId)).toEqual([
      "customer-segments",
      "channels",
      "cost-structure",
    ]);
  });

  test("an existing block keeps its place in the file", () => {
    const document: CanvasDocument = {
      header: [],
      notes: [],
      blocks: [{ blockId: "cost-structure", items: [], notes: [], attributes: [] }],
      extras: [],
    };
    const next = BusinessModelCanvas.of(document)
      .withStickyInserted("key-partners", 0, sticky("a"))
      .withStickyInserted("cost-structure", 0, sticky("b")).document;
    expect(next.blocks.map((block) => block.blockId)).toEqual(["key-partners", "cost-structure"]);
  });
});

describe("moving", () => {
  test("splices the sticky between the others, into another block or to the end", () => {
    const document: CanvasDocument = {
      header: [],
      notes: [],
      blocks: [
        {
          blockId: "channels",
          items: [sticky("a"), sticky("b"), sticky("c")],
          notes: [{ text: "stays", attributes: [] }],
          attributes: [],
        },
      ],
      extras: [],
    };
    const canvas = BusinessModelCanvas.of(document);
    const ids = (moved: BusinessModelCanvas) => moved.stickiesIn("channels").map((item) => item.id);
    expect(ids(canvas.withStickyMoved("c", "channels", 0))).toEqual(["c", "a", "b"]);
    expect(ids(canvas.withStickyMoved("a", "channels", 99))).toEqual(["b", "c", "a"]);
    expect(canvas.withStickyMoved("c", "channels", 0).block("channels")!.notes).toEqual([
      { text: "stays", attributes: [] },
    ]);
    const elsewhere = canvas.withStickyMoved("b", "key-partners", 0);
    expect(elsewhere.document.blocks.map((block) => block.blockId)).toEqual([
      "channels",
      "key-partners",
    ]);
    expect(elsewhere.withoutSticky("b").block("key-partners")).toEqual({
      blockId: "key-partners",
      items: [],
      notes: [],
      attributes: [],
    });
  });
});

describe("canvas fields", () => {
  test("sets the title in place, appends it after other fields and drops a blank one", () => {
    const owned = BusinessModelCanvas.of({
      ...BusinessModelCanvas.empty().document,
      header: [{ key: "x-owner", value: "sales" }],
    });
    const canvas = owned.withTitle("Shop").withTitle("Bakery");
    expect(canvas.document.header).toEqual([
      { key: "x-owner", value: "sales" },
      { key: "title", value: "Bakery" },
    ]);
    expect(canvas.withTitle("  ").title()).toBeUndefined();
  });

  test("sets the columns in place and drops them at the default of two", () => {
    const titled = BusinessModelCanvas.empty("Shop");
    expect(titled.columns()).toBe(2);
    const canvas = titled.withColumns(3).withColumns(4);
    expect(canvas.document.header).toEqual([
      { key: "title", value: "Shop" },
      { key: "columns", value: 4 },
    ]);
    expect(canvas.columns()).toBe(4);
    expect(canvas.withColumns(2).document.header).toEqual([{ key: "title", value: "Shop" }]);
  });

  test("reads a column count it does not know as the default", () => {
    const odd = BusinessModelCanvas.of({
      ...BusinessModelCanvas.empty().document,
      header: [{ key: "columns", value: 7 }],
    });
    expect(odd.columns()).toBe(2);
  });
});

describe("ids on the canvas", () => {
  test("refuses a sticky whose id it holds", () => {
    const canvas = BusinessModelCanvas.empty().withStickyInserted("channels", 0, sticky("a"));
    expect(() => canvas.withStickyInserted("cost-structure", 0, sticky("a"))).toThrow(
      /already holds a sticky "a"/,
    );
  });

  test("adds a sticky under its id, or the first free one after it", () => {
    const canvas = BusinessModelCanvas.empty()
      .withStickyAdded("channels", sticky("a"))
      .withStickyAdded("channels", sticky("a"))
      .withStickyAdded("cost-structure", sticky("a"));
    expect(canvas.stickies().map((item) => item.id)).toEqual(["a", "a-2", "a-3"]);
    expect(canvas.stickiesIn("channels").map((item) => item.text)).toEqual(["a", "a"]);
  });
});

describe("a blank canvas", () => {
  test("holds nothing but the title a new canvas has", () => {
    expect(BusinessModelCanvas.empty().isBlank("New")).toBe(true);
    expect(BusinessModelCanvas.empty("New").isBlank("New")).toBe(true);
    expect(BusinessModelCanvas.empty("Tea shop").isBlank("New")).toBe(false);
    expect(BusinessModelCanvas.empty("New").withColumns(3).isBlank("New")).toBe(false);
    expect(
      BusinessModelCanvas.empty()
        .withNotesAt({ kind: "canvas" }, [{ text: "n", attributes: [] }])
        .isBlank("New"),
    ).toBe(false);
    expect(
      BusinessModelCanvas.empty().withStickyInserted("channels", 0, sticky("a")).isBlank("New"),
    ).toBe(false);
  });
});

describe("a sticky's text and colour", () => {
  test("changes the one sticky, and no colour clears its tape", () => {
    const canvas = BusinessModelCanvas.empty()
      .withStickyInserted("channels", 0, sticky("a", { color: "sky" }))
      .withStickyInserted("channels", 1, sticky("b"))
      .withStickyText("a", "Shop")
      .withStickyColor("b", "sun");
    expect(canvas.stickiesIn("channels")).toEqual([
      sticky("a", { text: "Shop", color: "sky" }),
      sticky("b", { color: "sun" }),
    ]);
    expect(canvas.withStickyColor("a", undefined).sticky("a")?.sticky.color).toBeUndefined();
  });
});

describe("notes", () => {
  const note = (text: string) => ({ text, attributes: [] });

  test("reads and replaces the notes of the canvas, a block and a sticky", () => {
    const canvas = BusinessModelCanvas.empty()
      .withStickyInserted("channels", 0, sticky("a"))
      .withNotesAt({ kind: "canvas" }, [note("whole")])
      .withNotesAt({ kind: "block", blockId: "cost-structure" }, [note("block")])
      .withNotesAt({ kind: "sticky", id: "a" }, [note("sticky")]);
    expect(canvas.notesAt({ kind: "canvas" })).toEqual([note("whole")]);
    expect(canvas.notesAt({ kind: "block", blockId: "cost-structure" })).toEqual([note("block")]);
    expect(canvas.notesAt({ kind: "sticky", id: "a" })).toEqual([note("sticky")]);
    expect(canvas.notesAt({ kind: "sticky", id: "gone" })).toEqual([]);
  });

  test("a block left with nothing in it goes from the file", () => {
    const scope = { kind: "block", blockId: "cost-structure" } as const;
    const noted = BusinessModelCanvas.empty().withNotesAt(scope, [note("block")]);
    expect(noted.document.blocks.map((block) => block.blockId)).toEqual(["cost-structure"]);
    expect(noted.withNotesAt(scope, []).document.blocks).toEqual([]);
  });
});
