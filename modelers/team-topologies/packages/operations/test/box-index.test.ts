/** What the index of boxes says lies at a place (src/engine/box-index.ts). */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Box } from "../src/engine/box.js";
import { BoxIndex } from "../src/engine/box-index.js";
import { HUNDREDTHS } from "./moved-drawings.js";

const box = (x: number, y: number, width: number, height: number): Box =>
  new Box({ x, y, width, height });

test("a box finds what it overlaps by a hundredth, and nothing it only meets, wherever they stand", () => {
  for (const [dx, dy] of HUNDREDTHS) {
    const [x, y] = [220 + dx / 100, 150 + dy / 100];
    const index = new BoxIndex<string>();
    // the first three meet the box asked for, the others reach a hundredth into it
    index.add(box(x, Box.hundredths(y - 96), 600, 96), "above");
    index.add(box(x, Box.hundredths(y + 95.3), 600, 96), "below");
    index.add(box(Box.hundredths(x + 600.7), y, 170, 96), "right");
    const asked = box(x, y, 600.7, 95.3);
    assert.deepEqual([index.all(asked), index.first(asked)], [[], undefined], `${x}, ${y}`);
    const reaching = box(Box.hundredths(x + 600.69), y, 170, 96);
    index.add(reaching, "over the end");
    index.add(box(x, Box.hundredths(y + 95.29), 600, 96), "over the lower edge");
    const found = index.all(asked).map((hit) => hit.value);
    assert.deepEqual(found, ["over the end", "over the lower edge"], `${x}, ${y}`);
    assert.equal(index.first(asked)!.rect, reaching, "the box as it was added");
  }
});

test("a box a hundredth wide lies where it stands", () => {
  const index = new BoxIndex<string>();
  index.add(box(220, 150, 600, 96), "lane");
  assert.equal(index.first(box(300, 160, 0.01, 0.01))?.value, "lane");
  assert.equal(index.first(box(820, 160, 0.01, 0.01)), undefined);
});

test("boxes with more decimals lie where their first write has them", () => {
  // 100 and 240 as written, so it ends at 340, though the sum is 340.008
  const long = box(100.004, 150, 240.004, 96);
  const next = box(340, 150, 170, 96);
  const index = new BoxIndex<string>();
  index.add(long, "before");
  assert.equal(index.first(next), undefined);
  assert.equal(index.first(box(339.99, 150, 170, 96))!.rect, long, "the box as it was added");
  const other = new BoxIndex<string>();
  other.add(next, "after");
  assert.deepEqual(other.all(long), []);
});
