/**
 * Lanes that leave a drawing, change their place or their work (src/engine/stack-rows.ts,
 * stack-order.ts, triangles.ts, lane-pairs.ts): the stack closes, the triangle stays on the
 * lowest lane, and the platform serves whom it served before.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { add, batch, batchTests, move, ONE_OFF, remove, THREE, use, work } from "./lane-batches.js";
import { StackRows } from "../src/engine/stack-rows.js";
import { drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** the first two of three lanes work together */
const PAIR = drawn({ ...LANES, p: P }, { p: SERVES, a: ["collaboration", 520, 261] });
/** two areas of a stack */
const AREAS = drawn(
  { l1: L1, l2: [220, 306, 600, 96], l3: [220, 432, 600, 96], p: [220, 582, 600, 110] },
  { p: ["x-as-a-service", 520, 555] },
);

batchTests({
  "a removed lane closes the stack by its place": {
    from: THREE,
    ops: [remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "the first one leaves the others where they are": {
    from: THREE,
    ops: [remove("team_l1")],
    teams: {},
    reads: "p > l2 l3",
    lines: [],
  },
  "the lowest one leaves the triangle to the lane then lowest": {
    from: THREE,
    ops: [remove("team_l3")],
    teams: { p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
    ],
  },
  "two areas of a stack stay two when one between them goes": {
    from: AREAS,
    ops: [remove("team_l2")],
    teams: { l3: [220, 306, 600, 96], p: [220, 456, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "the last served lane gone, the others do not come down on the platform": {
    from: ONE_OFF,
    ops: [remove("team_l2", "team_l3")],
    teams: { p: [220, 240, 600, 110] },
    reads: "",
    lines: ["moved team_p up with the lanes"],
  },
  "removed with its triangle the lane takes the service of the others along": {
    from: THREE,
    ops: [remove("team_l3", "int_p")],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: [
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_p up with the lanes",
    ],
  },
  "a removed platform takes its triangle and moves no lane": {
    from: THREE,
    ops: [remove("team_p")],
    teams: {},
    reads: "",
    lines: [],
  },
  "a lane replaced in one batch: the new one stands in the stack": {
    from: THREE,
    ops: [remove("team_l3"), add("l4"), use("p", "l4")],
    teams: { l4: [220, 402, 600, 96] },
    reads: "p > l1 l2 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l2",
    ],
  },
  "a lane of the same id again is a new one": {
    from: THREE,
    ops: [remove("team_l3"), add("l3"), use("p", "l3")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "placed team_l3 below team_l2",
    ],
  },
  "a lane that becomes another type leaves the stack": {
    from: THREE,
    ops: [{ op: "retype", id: "team_l3", kind: "complicated-subsystem" }],
    teams: { l3: [880, 186, 170, 150], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "team team_l3: stream-aligned -> complicated-subsystem",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_l3 right of the stream-aligned teams",
    ],
  },
  "a platform that becomes a lane serves nobody any longer": {
    from: THREE,
    ops: [remove("int_p"), { op: "retype", id: "team_p", kind: "stream-aligned" }],
    teams: { p: [220, 528, 600, 96] },
    reads: "",
    lines: [
      "team team_p: platform -> stream-aligned",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "placed team_p below team_l3",
    ],
  },
  "the first lane goes last": {
    from: THREE,
    ops: [move(["l1"], "below", "l3")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
    ],
  },
  "the last lane goes first": {
    from: THREE,
    ops: [move(["l3"], "above", "l1")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 402, 600, 96], l3: [220, 150, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
    ],
  },
  "several lanes go together, in the order they stand": {
    from: THREE,
    ops: [move(["l3", "l2"], "above", "l1")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 above team_l1",
      "moved team_l3 above team_l1",
      "moved team_l1 down with the lanes",
    ],
  },
  "several lanes go below one": {
    from: THREE,
    ops: [move(["l1", "l2"], "below", "l3")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 402, 600, 96], l3: [220, 150, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_l2 below team_l3",
    ],
  },
  "above the platform a lane is its lowest": {
    from: ONE_OFF,
    ops: [move(["l1"], "above", "p")],
    teams: {
      l1: [220, 342, 600, 96],
      l2: [220, 90, 600, 96],
      l3: [220, 216, 600, 96],
      p: [220, 492, 600, 110],
    },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p serves team_l1 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 above team_p",
      "moved team_p up with the lanes",
    ],
  },
  "next to a lane that no platform serves the platform serves it no longer": {
    from: ONE_OFF,
    ops: [move(["l3"], "above", "l1")],
    teams: { l1: [220, 216, 600, 96], l2: [220, 402, 600, 96], l3: [220, 90, 600, 96] },
    reads: "p > l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
    ],
  },
  "moved there and connected it stays below the break": {
    from: ONE_OFF,
    ops: [move(["l3"], "above", "l1"), use("p", "l3")],
    teams: { l2: [220, 402, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l2 l3",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
    ],
  },
  "beside the others a lane leaves the stack, which closes": {
    from: THREE,
    ops: [move(["l2"], "rightOf", "l1")],
    teams: { l2: [880, 150, 600, 96], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved team_l2 right of team_l1",
    ],
  },
  "below the platform it leaves the stack too": {
    from: THREE,
    ops: [move(["l1"], "below", "p")],
    teams: { l1: [220, 692, 600, 96] },
    reads: "p > l2 l3",
    lines: [
      "team_p no longer serves team_l1, stacked over it before",
      "moved team_l1 below team_p",
    ],
  },
  "a triangle removed leaves the lanes where they are": {
    from: THREE,
    ops: [remove("int_p")],
    teams: {},
    reads: "",
    lines: ["team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before"],
  },
  "a triangle that becomes a collaboration serves nobody": {
    from: THREE,
    ops: [{ op: "set", id: "int_p", set: { mode: "collaboration" } }],
    teams: {},
    reads: "l3 - p (78)",
    lines: [
      "collaboration interaction int_p: mode x-as-a-service -> collaboration",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
    ],
  },
  "two lanes that work together change places, and go on between them": {
    from: PAIR,
    ops: [move(["l1"], "below", "l2")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "p > l1 l2 l3, l1 - l2",
    lines: [
      "re-seated int_a on team_l2 and team_l1",
      "moved team_l2 up with the lanes",
      "moved team_l1 below team_l2",
    ],
  },
  "a lane that works with one the platform is to serve no longer reaches over the break": {
    from: PAIR,
    ops: [remove("int_p"), use("p", "l2"), use("p", "l3")],
    teams: { l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l2 l3, l1 - l2 (114)",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "re-seated int_a on team_l1 and team_l2, as high as the gap between them needs",
      "team_p serves team_l2 through int_p_l3, the one triangle of its stack",
      "team_p no longer serves team_l1, stacked over it before",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "over the break an interaction of two lanes is made as high as the gap": {
    from: ONE_OFF,
    ops: [work("l1", "l2")],
    teams: {},
    reads: "p > l2 l3, l1 - l2 (114)",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "seated int_l1_l2 on team_l1 and team_l2",
    ],
  },
  "a lane that comes down brings its interaction back to its height": {
    from: drawn(
      { l1: [220, 90, 600, 96], l2: L2, l3: L3, p: P },
      { p: SERVES, a: ["collaboration", 520, 231, [112, 114]] },
    ),
    ops: [use("p", "l1")],
    teams: { l2: [220, 216, 600, 96], l3: [220, 342, 600, 96], p: [220, 492, 600, 110] },
    reads: "p > l1 l2 l3, l1 - l2",
    lines: [
      "re-seated int_a on team_l1 and team_l2, as high as the gap between them needs",
      "team_p serves team_l1 through int_p, the one triangle of its stack",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a lane between two that work together is parted from neither": {
    from: drawn(
      { ...LANES, p: P },
      { a: ["collaboration", 520, 261], b: ["collaboration", 520, 387] },
    ),
    ops: [use("p", "l1")],
    teams: { l1: [220, 462, 600, 96], l3: [220, 150, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l1, l1 - l2 (114), l2 - l3",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "re-seated int_a on team_l2 and team_l1, as high as the gap between them needs",
      "re-seated int_b on team_l3 and team_l2",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_p down with the lanes",
      "team_p serves team_l1 only; team_l3 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
});

test("a move sent again changes nothing", async () => {
  const ops = [move(["l1"], "below", "l3")];
  const { text } = await batch(THREE, ops);
  const again = await batch(text, ops);
  assert.equal(again.text, text);
  assert.deepEqual(again.lines, []);
});

/** the lanes `a`, `b`, … of the areas `at` (`-`: in none) with these gaps, the first `unserved` served by nobody, in another order; the gaps then */
const settled = (at: string, gaps: readonly number[], order: string, unserved = 0): string => {
  const lanes = [...at].map((area, i) => ({ id: "abcde"[i]!, area, gap: gaps[i]! }));
  const areaOf = new Map(lanes.map(({ id, area }) => [id, area]));
  const rows = new StackRows(lanes.map(({ id, gap }, i) => ({ id, gap, isServed: i >= unserved })));
  for (const { id } of lanes) if (!order.includes(id)) rows.take(id);
  rows.arrange([...order]);
  rows.settle((a, b) => {
    const [ofA, ofB] = [areaOf.get(a), areaOf.get(b)];
    return ofA === "-" || ofB === "-" ? undefined : ofA === ofB;
  });
  return rows.all.map(({ id, gap }, i) => (i === 0 ? id : `${gap} ${id}`)).join(" ");
};
test("lanes that come next to each other stand as far apart as their areas do", () => {
  assert.equal(settled("1122", [0, 30, 60, 40], "bacd"), "b 30 a 60 c 40 d");
  assert.equal(settled("1-22", [0, 30, 30, 45], "acd"), "a 30 c 45 d", "45 is within one area");
  assert.equal(settled("123", [0, 100, 30], "acb", 3), "a 30 c 100 b", "100 is between two stacks");
  assert.equal(settled("--12", [0, 30, 30, 60], "bacd"), "b 30 a 30 c 60 d", "a is in no area");
  assert.equal(settled("111", [0, 30, 100], "bac", 3), "b 30 a 100 c", "a stack of its own");
});
