import { describe, expect, it } from "vitest";

import {
  PRESENCE_MAX_SELECTION,
  presenceCanvasOf,
  presenceColor,
  presenceLabel,
} from "./presence.js";

describe("presenceLabel", () => {
  it("keeps a plain name and trims it", () => {
    expect(presenceLabel("  Ada Lovelace ")).toBe("Ada Lovelace");
    expect(presenceLabel("AI · Ada")).toBe("AI · Ada");
  });

  it("drops C0 controls, DEL, backslash and double quote, as designIQ does", () => {
    expect(presenceLabel('A\u0000d\u001fa\u007f\\"')).toBe("Ada");
    expect(presenceLabel("Ada\nLovelace")).toBe("AdaLovelace");
  });

  it("cuts the name to 24 UTF-16 units", () => {
    expect(presenceLabel("x".repeat(30))).toBe("x".repeat(24));
  });

  it.each([
    ["an empty name", ""],
    ["a name of controls only", "\u0001\u0002"],
    ["spaces only", "   "],
    ["no string", 42],
    ["undefined", undefined],
    ["null", null],
  ])("answers ? for %s", (_name, value) => {
    expect(presenceLabel(value)).toBe("?");
  });
});

describe("presenceColor", () => {
  it.each(["#abc", "#abcd", "#0e7490", "#0E7490FF"])("keeps the hex colour %s", (color) => {
    expect(presenceColor(color)).toBe(color);
  });

  it.each([
    ["a named colour", "red"],
    ["rgb()", "rgb(0, 0, 0)"],
    ["five digits", "#12345"],
    ["a CSS injection", "#000; background: url(x)"],
    ["no string", 0x0e7490],
    ["undefined", undefined],
  ])("answers undefined for %s", (_name, value) => {
    expect(presenceColor(value)).toBeUndefined();
  });
});

describe("presenceCanvasOf", () => {
  it("copies a selection and a finite pointer as plain data", () => {
    const cursor = { x: 1.5, y: -2, z: 3 };
    const canvas = presenceCanvasOf({ selection: ["a", "b"], cursor, extra: true });
    expect(canvas).toEqual({ selection: ["a", "b"], cursor: { x: 1.5, y: -2 } });
    expect(canvas?.cursor).not.toBe(cursor);
  });

  it("dedupes in first-seen order and drops what is no non-empty string", () => {
    expect(presenceCanvasOf({ selection: ["b", "a", "b", "", 1, null, "a", "c"] })).toEqual({
      selection: ["b", "a", "c"],
    });
  });

  it("caps the selection at designIQ's 50 ids, counted after the dedupe", () => {
    expect(PRESENCE_MAX_SELECTION).toBe(50);
    const ids = Array.from({ length: 70 }, (_, index) => `e${index % 60}`);
    const canvas = presenceCanvasOf({ selection: ["e0", ...ids] });
    expect(canvas?.selection).toHaveLength(50);
    expect(canvas?.selection.at(-1)).toBe("e49");
  });

  it.each([
    ["NaN", { x: Number.NaN, y: 0 }],
    ["Infinity", { x: 0, y: Number.POSITIVE_INFINITY }],
    ["a string coordinate", { x: "1", y: 2 }],
    ["a missing coordinate", { x: 1 }],
    ["null", null],
    ["a number", 3],
  ])("leaves out a pointer with %s", (_name, cursor) => {
    expect(presenceCanvasOf({ selection: ["a"], cursor })).toEqual({ selection: ["a"] });
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "a"],
    ["an array", ["a"]],
    ["an object without a selection", { cursor: { x: 1, y: 2 } }],
    ["a selection that is no array", { selection: "a" }],
  ])("answers null for %s", (_name, value) => {
    expect(presenceCanvasOf(value)).toBeNull();
  });

  it("keeps an empty selection: here, nothing selected", () => {
    expect(presenceCanvasOf({ selection: [] })).toEqual({ selection: [] });
  });
});
