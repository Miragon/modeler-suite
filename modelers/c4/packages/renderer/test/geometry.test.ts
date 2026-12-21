import { describe, expect, it } from "vitest";
import { Rectangle } from "../src/geometry/index.js";

const BOX = { x: 100, y: 40, width: 200, height: 80 };

describe("Rectangle: a box in diagram coordinates", () => {
  it("has its centre in the middle", () => {
    expect(Rectangle.of(BOX).centre()).toEqual({ x: 200, y: 80 });
  });

  it("is left by a line from its centre where the line crosses its edge", () => {
    expect(Rectangle.of(BOX).exitToward({ x: 600, y: 80 })).toEqual({ x: 300, y: 80 });
    expect(Rectangle.of(BOX).exitToward({ x: 200, y: 0 })).toEqual({ x: 200, y: 40 });
    expect(Rectangle.of(BOX).exitToward({ x: 200, y: 80 })).toEqual({ x: 200, y: 80 });
  });

  it("equals a box of the same place and size only", () => {
    expect(Rectangle.of(BOX).equals({ ...BOX })).toBe(true);
    expect(Rectangle.of(BOX).equals({ ...BOX, width: 201 })).toBe(false);
  });
});
