/**
 * A box's edges and what two boxes share (src/engine/box.ts), in the hundredths a file has: a
 * sum or a difference can miss one in its last bit, and what is compared must not.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Box } from "../src/engine/box.js";
import { add, batchTests, help, move, remove } from "./lane-batches.js";
import { drawn, LANES } from "./lane-fixtures.js";
import { HUNDREDTHS } from "./moved-drawings.js";

const box = (x: number, y: number, width: number, height: number): Box =>
  new Box({ x, y, width, height });

test("the far edges of a box, and the size of one around others, are in hundredths", () => {
  const lane = box(-434.8, 150.04, 736.3, 95.3);
  // the sums are 301.49999999999994 and 245.33999999999997
  assert.deepEqual([lane.right, lane.bottom], [301.5, 245.34]);
  // 820.32 - 220.02 is 600.3000000000001, and 402.04 - 150.04 is 252.00000000000003
  const around = Box.around([box(220.02, 150.04, 600, 96), box(300, 306.04, 520.32, 96)])!;
  assert.deepEqual({ ...around }, { x: 220.02, y: 150.04, width: 600.3, height: 252 });
  assert.equal(Box.around([]), undefined);
});

test("boxes that meet do not overlap, and those that share a hundredth do, wherever they stand", () => {
  const overlapping = (by: number): number =>
    HUNDREDTHS.filter(([dx, dy]) => {
      const [x, y] = [220 + dx / 100, 150 + dy / 100];
      const upper = box(x, y, 600.3, 95.3);
      const lower = box(x, Box.hundredths(y + 95.3 - by), 600, 96);
      const right = box(Box.hundredths(x + 600.3 - by), y, 170, 96);
      const each = [upper.overlaps(lower), lower.overlaps(upper), upper.overlaps(right)];
      assert.equal(new Set(each).size, 1);
      return each[0];
    }).length;
  assert.equal(overlapping(0), 0);
  assert.equal(overlapping(0.01), HUNDREDTHS.length);
});

test("a box with more decimals is read as its first write rounds it, position and size each by itself", () => {
  // 100 and 240 as written, though the sum is 340.008
  const short = box(100.004, 100.004, 240.004, 240.004);
  assert.deepEqual([short.right, short.bottom], [340, 340]);
  assert.deepEqual(Box.around([box(100, 100, 96, 96), short])!.size, { width: 240, height: 240 });
  // 100.01 and 240.01 as written, though the sum is 340.012
  const long = box(100.006, 100.006, 240.006, 240.006);
  assert.deepEqual([long.right, long.bottom], [340.02, 340.02]);
  for (const next of [box(340, 100, 170, 96), box(100, 340, 170, 96)]) {
    assert.deepEqual([short.overlaps(next), next.overlaps(short)], [false, false]);
    assert.deepEqual([long.overlaps(next), next.overlaps(long)], [true, true]);
  }
});

test("a box beside another one goes from its far edge in hundredths", () => {
  // both far edges are 301.5, though the sum is 301.49999999999994
  const across = box(-511.8, 200, 813.3, 96);
  const down = box(200, -511.8, 96, 813.3);
  const size = { width: 170, height: 150 };
  assert.deepEqual(across.beside(size, "rightOf", 60), { x: 362, y: 173, ...size });
  assert.deepEqual(across.beside(size, "leftOf", 60), { x: -742, y: 173, ...size });
  assert.deepEqual(down.beside(size, "below", 60), { x: 163, y: 362, ...size });
  assert.deepEqual(down.beside(size, "above", 60), { x: 163, y: -722, ...size });
});

test("two that went alike have the same shift", () => {
  const shifts = HUNDREDTHS.map(([dx, dy]) => {
    const from = { x: 220 + dx / 100, y: 150 + dy / 100 };
    const to = { x: Box.hundredths(from.x + 60.1), y: Box.hundredths(from.y - 30.2) };
    return Box.shift(from, to);
  });
  for (const shift of shifts) assert.deepEqual(shift, { dx: 60.1, dy: -30.2 });
});

test("how far it is from one place to another is the same for two that went alike", () => {
  const [lane, platform] = [426.21, 552.21].map((y) =>
    Box.shift({ x: 220.4, y }, { x: 220.4, y: y - 126 }),
  );
  assert.deepEqual(platform, lane, "426.21 - 552.21 is -126.00000000000006");
  assert.deepEqual(platform, { dx: 0, dy: -126 });
  const box = new Box({ x: 0.1, y: 552.21, width: 600, height: 110 });
  assert.deepEqual(box.movedBy({ dx: 0.2, dy: -126 }).position, { x: 0.3, y: 426.21 });
});

/** the platform stands at decimals, its triangle right of the middle, where a person drew it */
const OFF = drawn(
  { ...LANES, p: [220, 552.21, 600, 110], l4: [1120, 150, 600, 96] },
  { p: ["x-as-a-service", 700, 525] },
);
/** the lanes at decimals, an enabling team beside two of them that is higher than they need */
const HIGH = drawn(
  {
    l1: [220.33, 150.67, 600, 96],
    l2: [220.33, 276.67, 600, 96],
    l3: [220.33, 402.67, 600, 96],
    p: [220.33, 552.67, 600, 110],
    e: [40.33, 266.67, 120, 250],
  },
  {
    p: ["x-as-a-service", 520, 525],
    e2: ["facilitating", 190, 324],
    e3: ["facilitating", 190, 450],
  },
);
/** a team that works with nobody, 84 left of the lanes, further than an interaction reaches */
const FAR = drawn(
  {
    l1: [220.17, 150, 600, 96],
    l2: [220.17, 276, 600, 96],
    p: [220.17, 426, 600, 110],
    e: [16.17, 138, 120, 120],
  },
  { p: ["x-as-a-service", 520, 399] },
);

batchTests({
  "a triangle goes with its lane and its platform": {
    from: OFF,
    ops: [remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426.21, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a lane leaves its stack": {
    from: OFF,
    ops: [move(["l2"], "rightOf", "l4")],
    teams: { l2: [2020, 150, 600, 96], l3: [220, 276, 600, 96], p: [220, 426.21, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved team_l2 right of team_l4",
    ],
  },
  "a team keeps the height a person gave it": {
    from: HIGH,
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      e: [40.33, 392.67, 120, 250],
      l1: [220.33, 276.67, 600, 96],
      l2: [220.33, 402.67, 600, 96],
      l3: [220.33, 528.67, 600, 96],
      l4: [220.33, 150.67, 600, 96],
      p: [220.33, 678.67, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, e ~ l2, e ~ l3",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_e down with the lanes",
      "moved int_e2 with team_e and team_l2",
      "moved int_e3 with team_e and team_l3",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a team out of reach of its lane comes closer": {
    from: FAR,
    ops: [help("e", "l1")],
    teams: { e: [40, 138, 120, 120] },
    reads: "p > l1 l2, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "moved team_e left of team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
});
