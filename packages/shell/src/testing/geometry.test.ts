import { describe, expect, it } from "vitest";
import type { Size } from "../core/index.js";
import { BoxComparison, GEOMETRY_TOLERANCE_PX, type IslandBox } from "./geometry.js";

const WIDE: Size = { width: 1280, height: 900 };

describe("tolerance", () => {
  const box: IslandBox = { left: 1095, top: 848, width: 173, height: 40 };

  it("is 1px", () => {
    expect(GEOMETRY_TOLERANCE_PX).toBe(1);
  });

  it("accepts a box exactly 1px off and rejects one 1.5px or 2px off", () => {
    const expected = { right: 12, bottom: 12, width: 173, height: 40 };
    expect(
      new BoxComparison({ ...box, left: box.left + 1 }, WIDE).mismatches({
        name: "zoom",
        expected,
      }),
    ).toEqual([]);
    expect(
      new BoxComparison({ ...box, left: box.left + 1.5 }, WIDE).mismatches({
        name: "zoom",
        expected,
      }),
    ).toEqual(["zoom: right is 10.5px, expected 12px (±1px)"]);
    expect(
      new BoxComparison({ ...box, top: box.top - 2 }, WIDE).mismatches({ name: "zoom", expected }),
    ).toEqual(["zoom: bottom is 14px, expected 12px (±1px)"]);
  });

  it("checks the horizontal centre", () => {
    const palette = { left: 562, top: 12, width: 160, height: 40 };
    expect(
      new BoxComparison(palette, WIDE).mismatches({ name: "palette", expected: { centerX: 640 } }),
    ).toEqual(["palette: centerX is 642px, expected 640px (±1px)"]);
  });

  it("applies the tolerance to limits as well", () => {
    const legend = { left: 12, top: 700, width: 183, height: 100 };
    expect(
      new BoxComparison(legend, WIDE).limitViolations({
        name: "legend",
        limits: { minWidth: 184 },
      }),
    ).toEqual([]);
    expect(
      new BoxComparison({ ...legend, width: 182.5 }, WIDE).limitViolations({
        name: "legend",
        limits: { minWidth: 184 },
      }),
    ).toEqual(["legend: width is 182.5px, at least 184px expected"]);
  });
});
