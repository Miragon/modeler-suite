import { describe, expect, test } from "vitest";
import {
  BusinessModelCanvas,
  validateDocument,
  type CanvasDocument,
  type Sticky,
} from "../src/index.js";

const sticky = (id: string, extra: Partial<Sticky> = {}): Sticky => ({
  id,
  text: id,
  attributes: [],
  notes: [],
  ...extra,
});

describe("validation", () => {
  test("keeps a __proto__ key inside a field the canvas does not know", () => {
    const value = JSON.parse('{"__proto__": {"x": 1}, "k": 1}') as never;
    const { document } = BusinessModelCanvas.empty().withStickyInserted(
      "channels",
      0,
      sticky("a", { attributes: [{ key: "x", value }] }),
    );
    const [kept] = validateDocument(document).blocks[0]!.items[0]!.attributes;
    expect(Object.keys(kept!.value as object)).toEqual(["__proto__", "k"]);
  });

  test("rejects a duplicate id and a name diagram-js cannot hold", () => {
    const twice: CanvasDocument = {
      header: [],
      notes: [],
      blocks: [
        { blockId: "channels", items: [sticky("a"), sticky("a")], notes: [], attributes: [] },
      ],
      extras: [],
    };
    expect(() => validateDocument(twice)).toThrow(/Duplicate/);
    const reserved = BusinessModelCanvas.empty().withStickyInserted(
      "channels",
      0,
      sticky("constructor"),
    );
    expect(() => validateDocument(reserved.document)).toThrow(/no usable sticky id/);
  });
});
