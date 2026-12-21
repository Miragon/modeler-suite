import { describe, it, expect } from "vitest";
import MapProjection from "../src/modeling/MapProjection.js";

describe("size config helpers", () => {
  it("sets or removes config.size without touching other fields", () => {
    const config = { title: "T", style: "dark" as const, size: { width: 720, height: 460 } };
    expect(MapProjection.configWithSize(config, { width: 1440, height: 900 })).toEqual({
      title: "T",
      style: "dark",
      size: { width: 1440, height: 900 },
    });
    expect(MapProjection.configWithSize(config, undefined)).toEqual({ title: "T", style: "dark" });
  });

  it("drops raw size statements only by their keyword", () => {
    const drops = (line: string) =>
      MapProjection.withoutRawSizeStatements([line, "keep"])?.length === 1;
    expect(drops("size [1e3, 5e2]")).toBe(true);
    expect(drops("  Size [800 600]")).toBe(true);
    expect(drops("size")).toBe(true);
    expect(drops("sizes [1, 2]")).toBe(false);
    expect(drops("size-x [1, 2]")).toBe(false);
    expect(drops("sizeä [1, 2]")).toBe(false);
    expect(drops("// size [1, 2]")).toBe(false);
    expect(drops("component size [0.5, 0.5]")).toBe(false);
  });

  it('keeps block comment lines that start with "size"', () => {
    const raw = ["/* Context:", "   Size of market: large", "size: x", "*/", "size [1e3, 5e2]"];
    expect(MapProjection.withoutRawSizeStatements(raw)).toEqual([
      "/* Context:",
      "   Size of market: large",
      "size: x",
      "*/",
    ]);
  });

  it("keeps the comment of a dropped size statement", () => {
    expect(
      MapProjection.withoutRawSizeStatements(["size [x] /* opens", "still comment */"]),
    ).toEqual(["/* opens", "still comment */"]);
    expect(MapProjection.withoutRawSizeStatements(["size [x]"])).toBeUndefined();
  });
});
