/**
 * The teams under the end of a lane in a batch (src/engine/lane-unders.ts): each stands past
 * the end of the other lanes and gives way to what a lane below it needs there; the lane ends
 * over the last of them, or with the others again.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, remove, SIDES, THREE, use, work } from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, teamsAt } from "./lane-fixtures.js";

const set = (id: string, mode: string): Ops[number] => ({ op: "set", id, set: { mode } });

/** a subsystem serves the first lane, one the second, two the second, and one the first past the end of the second */
const UPPER = drawn(
  { l1: [220, 150, 830, 96], l2: L2, l3: L3, p: P, s: [880, 300, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 273] },
);
const SECOND = drawn(
  { l1: L1, l2: [220, 276, 830, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 399] },
);
const TWO = drawn(
  {
    l1: L1,
    l2: [220, 276, 1060, 96],
    l3: L3,
    p: P,
    s: [880, 426, 170, 150],
    s2: [1110, 426, 170, 150],
  },
  { p: SERVES, s: ["x-as-a-service", 965, 399], s2: ["x-as-a-service", 1195, 399] },
);
const STEPS = drawn(
  {
    l1: [220, 150, 1060, 96],
    l2: [220, 276, 830, 96],
    l3: L3,
    p: P,
    s: [1110, 300, 170, 150],
    s2: [880, 426, 170, 150],
  },
  { p: SERVES, s: ["x-as-a-service", 1195, 273], s2: ["x-as-a-service", 965, 399] },
);

batchTests({
  "one under an upper lane gives way to the end of a lower one": {
    from: UPPER,
    ops: [add("s2"), use("s2", "l3")],
    teams: {
      l1: [220, 150, 1060, 96],
      l3: [220, 402, 830, 96],
      s: [1110, 300, 170, 150],
      s2: [880, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, s > l1, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l1 and team_s",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "a lane with one under its end comes up beside one under another lane": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        l4: [220, 528, 830, 96],
        p: [220, 678, 600, 110],
        s: [880, 300, 170, 150],
        s4: [880, 678, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 651],
        s: ["x-as-a-service", 965, 273],
        s4: ["x-as-a-service", 965, 651],
      },
    ),
    ops: [remove("team_l3")],
    teams: {
      l1: [220, 150, 1060, 96],
      l4: [220, 402, 830, 96],
      p: [220, 552, 600, 110],
      s: [1110, 300, 170, 150],
      s4: [880, 552, 170, 150],
    },
    reads: "p > l1 l2 l4, s > l1, s4 > l4",
    lines: [
      "moved team_l4 up with the lanes",
      "moved team_s4 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "moved int_p with team_l4 and team_p",
      "re-seated int_s on team_l1 and team_s",
      "moved int_s4 with team_l4 and team_s4",
    ],
  },
  "one that gave way keeps its place once the lane below it ends with the others again": {
    from: STEPS,
    ops: [remove("team_s2")],
    teams: { l2: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3, s > l1",
    lines: ["narrowed team_l2, as team_s2 no longer stands under its end"],
  },
  "one that a person put further out stays there": {
    from: drawn(
      { l1: L1, l2: [220, 276, 1160, 96], l3: L3, p: P, s: [1210, 426, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 1295, 399] },
    ),
    ops: [add("s2"), use("s2", "l3")],
    teams: { l3: [220, 402, 830, 96], s2: [880, 552, 170, 150] },
    reads: "p > l1 l2 l3, s > l2, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "the lane ends over the first of two where the second goes": {
    from: TWO,
    ops: [remove("team_s2")],
    teams: { l2: [220, 276, 830, 96] },
    reads: "p > l1 l2 l3, s > l2",
    lines: ["narrowed team_l2 to the end of team_s"],
  },
  "the second stays where the first one goes": {
    from: TWO,
    ops: [remove("team_s")],
    teams: {},
    reads: "p > l1 l2 l3, s2 > l2",
    lines: [],
  },
  "the lane still ends over one that no longer provides": {
    from: TWO,
    ops: [set("int_s", "collaboration"), remove("team_s2")],
    teams: { l2: [220, 276, 830, 96] },
    reads: "p > l1 l2 l3, l2 - s (78)",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "narrowed team_l2 to the end of team_s",
    ],
  },
  "the lane still reaches an interaction with another wide one": {
    from: drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: [220, 276, 1060, 96],
        l3: L3,
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
        s: [1110, 426, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 651],
        s: ["x-as-a-service", 1195, 399],
        a: ["collaboration", 1000, 261],
      },
    ),
    ops: [remove("team_s")],
    teams: { l2: [220, 276, 836, 96] },
    reads: "p > l1 l2 l3 l4, l1 - l2",
    lines: ["narrowed team_l2, as team_s no longer stands under its end"],
  },
  "one that becomes a platform keeps its place, a new lane ends with the others": {
    from: SECOND,
    ops: [{ op: "retype", id: "team_s", kind: "platform" }, add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, s > l2",
    lines: [
      "team team_s: complicated-subsystem -> platform",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a team beside the lane comes back with its end": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s: [880, 426, 170, 150],
        s2: [1110, 249, 170, 150],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 399], s2: ["collaboration", 1080, 324] },
    ),
    ops: [remove("int_s")],
    teams: { l2: [220, 276, 600, 96], s2: [880, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s2",
    lines: [
      "narrowed team_l2, as team_s no longer stands under its end",
      "moved team_s2 left with the end of team_l2",
      "re-seated int_s2 on team_l2 and team_s2",
    ],
  },
  "a new team beside the lane below stands there, the one under the upper lane gives way": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        p: P,
        s: [880, 300, 170, 150],
        e: [40, 264, 120, 120],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 273], e: ["facilitating", 190, 324] },
    ),
    ops: [add("s2"), work("s2", "l2")],
    teams: { l1: [220, 150, 1060, 96], s: [1110, 300, 170, 150], s2: [880, 249, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l2, l2 - s2, s > l1",
    lines: [
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "placed team_s2 right of team_l2",
      "re-seated int_s on team_l1 and team_s",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "two new ones, one under a lane and one beside the next": {
    from: THREE,
    ops: [add("s"), add("s2"), use("s", "l1"), work("s2", "l2")],
    teams: { l1: [220, 150, 1060, 96], s: [1110, 300, 170, 150], s2: [880, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s2, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "placed team_s2 right of team_l2",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "a new lane ends where most do, not with one that a person made wider": {
    from: drawn({ l1: [220, 150, 830, 96], l2: L2, l3: L3, p: P }, { p: SERVES }),
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "it is as wide as the lowest where that is wider: what is under that is under it then": {
    from: drawn({ l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P }, { p: SERVES }),
    ops: [add("l4")],
    teams: { l4: [220, 528, 830, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a collaboration that becomes a service has its team go under the lane": {
    from: SIDES,
    ops: [set("int_s", "x-as-a-service")],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, s > l2",
    lines: [
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "moved team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "so has the help of an enabling team": {
    from: drawn(
      { ...LANES, p: P, e: [40, 264, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 324] },
    ),
    ops: [set("int_e", "x-as-a-service")],
    teams: { e: [880, 426, 120, 120], l2: [220, 276, 780, 96] },
    reads: "p > l1 l2 l3, e > l2",
    lines: [
      "x-as-a-service interaction int_e: mode facilitating -> x-as-a-service",
      "moved team_e under team_l2",
      "widened team_l2 over team_e",
      "seated int_e on team_l2 and team_e",
    ],
  },
  "a note that an operation before puts on the collaboration goes where that is then": {
    from: SIDES,
    ops: [
      { op: "add", kind: "annotation", text: "T", on: "int_s" },
      set("int_s", "x-as-a-service"),
    ],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, s > l2",
    lines: [
      'annotation ann_s "T" on int_s',
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "moved team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s on team_l2 and team_s",
      "placed ann_s right of int_s, further down where it was free",
    ],
  },
  "a mode set and set back": {
    from: SIDES,
    ops: [set("int_s", "x-as-a-service"), set("int_s", "collaboration")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "the lane still reaches an interaction with the one below it": {
    from: drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s: [1110, 300, 170, 150],
        s2: [880, 426, 170, 150],
      },
      {
        p: SERVES,
        s: ["x-as-a-service", 1195, 273],
        s2: ["x-as-a-service", 965, 399],
        a: ["collaboration", 965, 261],
      },
    ),
    ops: [remove("team_s")],
    teams: { l1: [220, 150, 801, 96] },
    reads: "p > l1 l2 l3, l1 - l2, s2 > l2",
    lines: ["narrowed team_l1, as team_s no longer stands under its end"],
  },
  "a team beside the end of a lane stays where another lane comes": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s: [880, 426, 170, 150],
        s2: [1110, 249, 170, 150],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 399], s2: ["collaboration", 1080, 324] },
    ),
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l2 - s2, s > l2",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a mode set twice": {
    from: SIDES,
    ops: [
      set("int_s", "x-as-a-service"),
      set("int_s", "collaboration"),
      set("int_s", "x-as-a-service"),
    ],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, s > l2",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "moved team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "a connect that finds it after that": {
    from: SIDES,
    ops: [set("int_s", "x-as-a-service"), use("s", "l2", { ifAbsent: true })],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, s > l2",
    lines: [
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "int_s already connects team_s and team_l2; connect added none (ifAbsent)",
      "moved team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "two lanes that work together stay where that becomes a service": {
    from: drawn({ ...LANES, p: P }, { p: SERVES, a: ["collaboration", 520, 261] }),
    ops: [set("int_a", "x-as-a-service")],
    teams: {},
    reads: "p > l1 l2 l3, l2 > l1 (72)",
    lines: ["x-as-a-service interaction int_a: mode collaboration -> x-as-a-service"],
  },
  "one that works with the lane from under its end stays there as its service": {
    from: drawn(
      { l1: L1, l2: [220, 276, 830, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
      { p: SERVES, s: ["collaboration", 965, 399] },
    ),
    ops: [set("int_s", "x-as-a-service")],
    teams: {},
    reads: "p > l1 l2 l3, s > l2 (72)",
    lines: ["x-as-a-service interaction int_s: mode collaboration -> x-as-a-service"],
  },
  "a lane that ends just short of what is under it reaches over it": {
    from: drawn(
      { l1: L1, l2: [220, 276, 829, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 399] },
    ),
    ops: [add("l4")],
    teams: { l2: [220, 276, 830, 96], l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, s > l2",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "widened team_l2 over team_s",
    ],
  },
});

test("two that a person drew over each other stay so, a new one stands clear of them", async () => {
  const over = drawn(
    { l1: L1, l2: [220, 276, 980, 96], s: [880, 426, 170, 150], s2: [1030, 426, 170, 150] },
    { s: ["x-as-a-service", 935, 399], s2: ["x-as-a-service", 1130, 399] },
  );
  const { text } = await TOPOLOGY.apply(over, [add("s3"), use("s3", "l2")]);
  const { s, s2, s3, l2 } = teamsAt(text);
  assert.deepEqual([s, s2], [teamsAt(over).s, teamsAt(over).s2]);
  assert.deepEqual(
    [s3, l2],
    [
      [1260, 426, 170, 150],
      [220, 276, 1210, 96],
    ],
  );
});
