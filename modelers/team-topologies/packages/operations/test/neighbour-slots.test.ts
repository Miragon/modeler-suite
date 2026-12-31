/**
 * Where a team goes next to another one (src/engine/neighbour-slots.ts): right beside it, so that
 * the same move again changes nothing.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { batchTests, move, THREE } from "./lane-batches.js";
import { drawn, LANES, P, SERVES } from "./lane-fixtures.js";

/** two stacks, each over a platform, far more between them than between two lanes */
const TWO = drawn(
  {
    ...LANES,
    p: P,
    l4: [220, 850, 600, 96],
    l5: [220, 976, 600, 96],
    p2: [220, 1126, 600, 110],
  },
  { p: SERVES, p2: ["x-as-a-service", 520, 1099] },
);

batchTests({
  "in columns a team goes on with the gap of those it goes under": {
    from: drawn({ l1: [240, 200, 240, 96], l2: [560, 200, 240, 96], l3: [240, 468, 240, 96] }),
    ops: [move(["l2"], "below", "l3")],
    teams: { l2: [240, 736, 240, 96] },
    reads: "",
    lines: ["moved team_l2 below team_l3"],
  },
});

test("a move of a lane out of its stack sent again changes nothing", async () => {
  for (const [from, op] of [
    [TWO, move(["l5"], "above", "l1")],
    [THREE, move(["l2"], "below", "p")],
    [THREE, move(["l2"], "rightOf", "l3")],
  ] as const) {
    const { text } = await TOPOLOGY.apply(from, [op]);
    assert.equal((await TOPOLOGY.apply(text, [op])).unchanged, true);
  }
});
