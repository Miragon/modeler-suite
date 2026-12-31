/** A box's edges and what two boxes share (src/engine/box.ts), in the hundredths a file has. */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Box } from "../src/engine/box.js";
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
