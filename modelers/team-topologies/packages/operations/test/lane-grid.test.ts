/**
 * The numbers lanes stand on (src/engine/lane-grid.ts), held to those of the tt-format
 * skill's references/layout.md. What a redraw draws with them: lane-drawing.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Box } from "../src/engine/box.js";
import { LaneGrid } from "../src/engine/lane-grid.js";

const box = (x: number, y: number, width: number, height: number): Box =>
  new Box({ x, y, width, height });
const rect = ({ x, y, width, height }: Box): number[] => [x, y, width, height];

/** the guide's grid */
const GRID = new LaneGrid(220, 600);

test("the gap of two lanes is one of the guide's, the nearest, and 90 where a stack ends", () => {
  const gaps = [-20, 0, 30, 44, 45, 60, 61, 90, 300].map((apart) => LaneGrid.gap(apart));
  assert.deepEqual(gaps, [30, 30, 30, 30, 60, 60, 90, 90, 90]);
  assert.equal(LaneGrid.gap(306.6 - 246.6), 60, "not 60.00000000000003, which is past the stack");
  assert.equal(LaneGrid.gap(291.09 - 246.09), 60, "not 44.99999999999997, which is nearer to 30");
});

test("a lane stands no further below another than its gap, on a whole unit", () => {
  assert.deepEqual([LaneGrid.top(246, 60), LaneGrid.top(246.5, 60)], [306, 306]);
  assert.equal(
    LaneGrid.top(246.9, 60),
    306,
    "rounded it would stand 60.1 below, in no stack with it",
  );
});

test("the grid of lanes goes from the leftmost, as wide as the widest that no team stands under", () => {
  const lane = (x: number, width: number, under?: number) => ({
    box: box(x, 150, width, 96),
    under: under === undefined ? undefined : box(under, 300, 170, 150),
  });
  const of = (...lanes: Parameters<typeof LaneGrid.of>[0]): number[] => {
    const { x, width, right } = LaneGrid.of(lanes);
    return [x, width, right];
  };
  assert.deepEqual(of(lane(231, 580), lane(213.7, 610)), [214, 610, 824]);
  assert.deepEqual(of(lane(220, 830, 880), lane(220, 600)), [220, 600, 820]);
  // with a team under each: up to the leftmost of them
  assert.deepEqual(of(lane(220, 1060, 1110), lane(220, 830, 880)), [220, 600, 820]);
  // one that ends before the team is to go under it is not extended yet
  assert.deepEqual(of(lane(220, 600, 400)), [220, 600, 820]);
  assert.deepEqual(of(lane(220, 600, 419.9)), [220, 600, 820]);
  assert.deepEqual(of(lane(220, 600, 420)), [220, 140, 360], "the narrowest a lane may be");
  // a lane dragged off the others' edge, the team under it not: that one stays where it is
  assert.deepEqual(of(lane(231, 819, 880), lane(220, 830, 880)), [220, 600, 820]);
});

test("the platforms stand in a row 54 below the lanes, 60 apart, the only one as wide as they are", () => {
  const row = (...widths: number[]): number[][] => {
    const sizes = widths.map((width) => ({ width, height: 110 }));
    return GRID.platformRow(sizes, 498.4).map(rect);
  };
  assert.deepEqual(row(380), [[220, 552, 600, 110]]);
  assert.deepEqual(row(700), [[220, 552, 700, 110]]);
  assert.deepEqual(row(270.4, 270, 100), [
    [220, 552, 270.4, 110],
    [550, 552, 270, 110],
    [880, 552, 100, 110],
  ]);
  // half a unit is what a width read off a team may be over
  assert.deepEqual([row(599.5)[0]![2], row(599.4)[0]![2]], [599.5, 600]);
});

test("a platform lies under the lanes where half a triangle does; else the lanes widen to its end, never narrower", () => {
  assert.equal(GRID.isOver(box(776, 552, 380, 110)), true);
  assert.equal(GRID.isOver(box(777, 552, 380, 110)), false);
  assert.deepEqual([GRID.widenedTo(1260).x, GRID.widenedTo(1260).width], [220, 1040]);
  assert.equal(GRID.widenedTo(800).width, 600);
  assert.equal(GRID.widthTo(1024.1), 804.1, "not 804.0999999999999");
});

test("a team under the extension of a lane stands 60 past the others' end, 54 below the lane", () => {
  const start = GRID.underExtension({ width: 170, height: 150 }, 372.4);
  assert.deepEqual(rect(start), [880, 426, 170, 150]);
  assert.equal(GRID.widthTo(start.right), 830, "the guide's extended lane");
  const broken = new LaneGrid(220, 600.5);
  const under = broken.underExtension({ width: 170, height: 150 }, 372);
  assert.equal(under.x, 880, "in whole units");
  const again = LaneGrid.of([{ box: box(220, 276, 830, 96), under }]);
  assert.equal(again.width, 600, "the lanes read off it get no wider");
});

test("a team beside one stands level with its middle, beside several over the whole of them", () => {
  const [first, second] = [box(220, 150, 600, 96), box(220, 276, 600, 96)];
  const enabling = { width: 120, height: 120 };
  assert.deepEqual(rect(LaneGrid.beside([first], "left", enabling)), [40, 138, 120, 120]);
  assert.deepEqual(rect(LaneGrid.beside([first], "right", enabling)), [880, 138, 120, 120]);
  const higher = box(220, 552, 600, 130);
  assert.deepEqual(rect(LaneGrid.beside([higher], "left", enabling)), [40, 557, 120, 120]);
  assert.deepEqual(rect(LaneGrid.beside([first, second], "left", enabling)), [40, 150, 120, 222]);
  // it is higher already: it stays so
  const tall = { width: 120, height: 300 };
  assert.deepEqual(rect(LaneGrid.beside([first, second], "left", tall)), [40, 111, 120, 300]);
  const uneven = box(220, 276, 600.25, 96.25);
  assert.deepEqual(
    rect(LaneGrid.beside([first, uneven], "right", { width: 119.5, height: 120 })),
    [880, 150, 119.5, 223],
    "in whole units",
  );
});

test("a team beside one gets as low as its type may be, but not higher than it is, nor off one of several", () => {
  const [first, second] = [box(220, 150, 600, 96), box(220, 276, 600, 96)];
  const size = { width: 170, height: 150 };
  const lowest = (teams: Box[], height: number): number[] =>
    rect(
      LaneGrid.lowestBeside(teams, "right", {
        type: "complicated-subsystem",
        size: { ...size, height },
      }),
    );
  assert.deepEqual(lowest([first], 150), [880, 148, 170, 100]);
  assert.deepEqual(lowest([first], 90), [880, 153, 170, 90]);
  assert.deepEqual(lowest([first, second], 300), [880, 150, 170, 222]);
});

test("a flow stands 54 above the first lane, or 24 above a team that reaches higher", () => {
  const lanes = box(220, 150, 600, 348);
  assert.equal(LaneGrid.topUnderFlows(lanes, box(40, 150, 830, 512)), 150);
  assert.equal(LaneGrid.topUnderFlows(lanes, box(40, 120, 830, 512)), 150);
  assert.equal(LaneGrid.topUnderFlows(lanes, box(40, 119, 830, 512)), 149);
});
