/** Where a sweep goes on past what covers its slot (src/engine/sweep.ts). */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Box } from "../src/engine/box.js";
import { type Direction, Sweep } from "../src/engine/sweep.js";

test("a sweep goes on from the far edges in hundredths of all that covers the slot", () => {
  // right and bottom edge are 301.5, though the sum is 301.49999999999994
  const large = new Box({ x: -511.8, y: -511.8, width: 813.3, height: 813.3 });
  const small = new Box({ x: 0, y: 0, width: 96, height: 96 });
  const sweep = new Sweep((slot) => [small, large].filter((box) => box.overlaps(slot)));
  const start = { x: 0, y: 0, width: 170, height: 150 };
  const to = (direction: Direction) => sweep.from(start, direction, 60);
  assert.deepEqual(to("right"), { rect: { ...start, x: 362 }, swept: true });
  assert.deepEqual(to("left"), { rect: { ...start, x: -742 }, swept: true });
  assert.deepEqual(to("down"), { rect: { ...start, y: 362 }, swept: true });
  assert.deepEqual(to("up"), { rect: { ...start, y: -722 }, swept: true });
});
