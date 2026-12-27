import { describe, expect, it } from "vitest";
import type { Size } from "../core/index.js";
import { ChromeContainer } from "./chrome-container.js";

const WIDE: Size = { width: 1280, height: 900 };
const NARROW: Size = { width: 720, height: 700 };
const VERY_NARROW: Size = { width: 420, height: 700 };

describe("ChromeContainer.dropdownProblems", () => {
  it("opens 8px under the trigger, at least 248px wide", () => {
    expect(
      ChromeContainer.of(WIDE).dropdownProblems({ left: 12, top: 60, width: 248, height: 300 }),
    ).toEqual([]);
    expect(
      ChromeContainer.of(WIDE).dropdownProblems({ left: 12, top: 62, width: 200, height: 300 }),
    ).toEqual([
      "dropdown: top is 62px, expected 60px (±1px)",
      "dropdown: width is 200px, at least 248px expected",
    ]);
  });

  it("stays 12px above the bottom and within min(320px, 100% − 24px)", () => {
    expect(
      ChromeContainer.of(NARROW).dropdownProblems({ left: 12, top: 60, width: 330, height: 640 }),
    ).toEqual([
      "dropdown: width is 330px, at most 320px expected",
      "dropdown: bottom is 0px, at least 12px expected",
    ]);
  });
});

describe("ChromeContainer.tooltipProblems", () => {
  const menu = { left: 12, top: 12, width: 40, height: 40 };

  it("stands under the top row at 60px, shifted to keep 12px to the side", () => {
    expect(
      ChromeContainer.of(WIDE).tooltipProblems(
        { left: 12, top: 60, width: 60, height: 28 },
        menu,
        "top",
      ),
    ).toEqual([]);
    expect(
      ChromeContainer.of(WIDE).tooltipProblems(
        { left: 2, top: 60, width: 60, height: 28 },
        menu,
        "top",
      ),
    ).toEqual([
      "tooltip: left is 2px, expected 12px (±1px)",
      "tooltip: left is 2px, at least 12px expected",
    ]);
  });

  it("stands under the second row at 112px, centred on its entry", () => {
    const entry = { left: 150, top: 68, width: 32, height: 32 };
    expect(
      ChromeContainer.of(NARROW).tooltipProblems(
        { left: 136, top: 112, width: 60, height: 28 },
        entry,
        "second-row",
      ),
    ).toEqual([]);
    expect(
      ChromeContainer.of(NARROW).tooltipProblems(
        { left: 136, top: 60, width: 60, height: 28 },
        entry,
        "second-row",
      ),
    ).toEqual(["tooltip: top is 60px, expected 112px (±1px)"]);
  });

  it("reports a second-row tooltip centred in the container instead of on its entry (guide §5.15)", () => {
    const entry = { left: 150, top: 68, width: 32, height: 32 };
    const centredInContainer = NARROW.width / 2 - 30;
    expect(
      ChromeContainer.of(NARROW).tooltipProblems(
        { left: centredInContainer, top: 112, width: 60, height: 28 },
        entry,
        "second-row",
      ),
    ).toEqual([`tooltip: left is ${centredInContainer}px, expected 136px (±1px)`]);
    expect(
      ChromeContainer.of(NARROW).tooltipProblems(
        { left: 300, top: 112, width: 60, height: 28 },
        entry,
        "second-row",
      ),
    ).toEqual(["tooltip: left is 300px, expected 136px (±1px)"]);
  });

  it("ends 60px above the bottom over the bottom row", () => {
    const zoomIn = { left: 1182, top: 852, width: 32, height: 32 };
    const tooltip = { left: 1150, top: 812, width: 96, height: 28 };
    expect(ChromeContainer.of(WIDE).tooltipProblems(tooltip, zoomIn, "bottom")).toEqual([]);
    expect(
      ChromeContainer.of(WIDE).tooltipProblems({ ...tooltip, top: 852 }, zoomIn, "bottom"),
    ).toEqual(["tooltip: bottom is 20px, expected 60px (±1px)"]);
  });
});

describe("ChromeContainer in the bottom row of the web column (0.2)", () => {
  it("reads an obstacle's top from the container's bottom", () => {
    expect(
      ChromeContainer.of(WIDE).bottomObstacle({ left: 1095, top: 848, width: 173, height: 40 }),
    ).toEqual({
      left: 1095,
      right: 1268,
      top: 52,
    });
  });

  it("stands the bottom-row tooltip 8px above a raised zoom row", () => {
    const zoomIn = { left: 330, top: 624, width: 32, height: 32 };
    const tooltip = { left: 298, top: 584, width: 96, height: 28 };
    expect(ChromeContainer.of(VERY_NARROW).tooltipProblems(tooltip, zoomIn, "bottom", 40)).toEqual(
      [],
    );
    expect(ChromeContainer.of(VERY_NARROW).tooltipProblems(tooltip, zoomIn, "bottom")).toEqual([
      "tooltip: bottom is 88px, expected 60px (±1px)",
    ]);
  });
});
