/**
 * The order that a batch leaves the lanes in where more than one thing asks for it (src/engine/
 * stack-order.ts, batch-stacks.ts, lane-neighbours.ts): several operations on one stack, lanes
 * that interactions hold together, and which of several stacks a new lane belongs to.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { InteractionMode } from "@miragon/team-topologies-schema-model";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batchTests,
  help,
  IDLE,
  move,
  ONE_OFF,
  remove,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES } from "./lane-fixtures.js";

/** two areas of one stack, 60 apart */
const AREAS = drawn(
  { l1: L1, l2: L2, l3: [220, 432, 600, 96], p: [220, 582, 600, 110] },
  { p: ["x-as-a-service", 520, 555] },
);
const pair = (y: number): readonly [InteractionMode, number, number] => ["collaboration", 400, y];
/** the first two lanes work together */
const HELD = drawn({ ...LANES, p: P }, { p: SERVES, w: pair(261) });
/** the first of them above the break */
const HELD_OVER = drawn(
  { l1: [220, 90, 600, 96], l2: LANES.l2, l3: LANES.l3, p: P },
  { p: SERVES, w: ["collaboration", 400, 231, [112, 120]] },
);
/** four lanes without a platform, the first two or the last two work together */
const FOUR = { ...LANES, l4: [220, 528, 600, 96] } as const;
const HELD_FOUR = drawn(FOUR, { w: pair(261) });
const HELD_LAST = drawn(FOUR, { w: pair(513) });
/** two stacks, each over its own platform */
const GROUPS = drawn(
  {
    l1: L1,
    l2: L2,
    p1: [220, 426, 600, 110],
    l3: [220, 656, 600, 96],
    l4: [220, 782, 600, 96],
    p2: [220, 932, 600, 110],
  },
  { p1: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 905] },
);

batchTests({
  "a lane that goes right over a platform leaves a pair of the others together": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 600, 96],
        l3: [220, 402, 830, 96],
        p: [220, 552, 600, 110],
        s: [880, 552, 170, 150],
      },
      {
        l3_l2: ["x-as-a-service", 520, 387],
        p_s: ["collaboration", 850, 607],
        s_l3: ["x-as-a-service", 965, 525],
      },
    ),
    ops: [move(["l1"], "above", "p")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 830, 96],
      s: [880, 426, 170, 150],
    },
    reads: "l3 > l2, p - s, s > l3",
    lines: [
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_s up with the lanes",
      "moved team_l1 above team_p",
      "team_l1 stands below team_l3, as team_l2 and team_l3 work together",
      "moved int_l3_l2 with team_l2 and team_l3",
      "re-seated int_p_s on team_p and team_s",
      "moved int_s_l3 with team_l3 and team_s",
    ],
  },
  "a lane that a move puts above the further platform under its end stays": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        l2: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        p2: [880, 300, 380, 130],
      },
      { l2_l1: ["x-as-a-service", 520, 261], p2_l1: ["x-as-a-service", 1070, 273] },
    ),
    ops: [move(["l1"], "above", "p2")],
    teams: {},
    reads: "p2 > l1, l2 > l1",
    lines: [],
  },
  "a lane that a move puts above a further platform stays over the one that works with the first": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 380, 130],
      },
      { l2_p: ["collaboration", 520, 399], p2_l2: ["x-as-a-service", 1070, 399] },
    ),
    ops: [move(["l1"], "above", "p2")],
    teams: { l1: [220, 150, 1040, 96] },
    reads: "p2 > l1 l2, l2 - p",
    lines: ["team_p2 serves team_l1 too now, stacked over it", "widened team_l1 over team_p2"],
  },
  "one that a move puts below a further platform leaves the stack": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 380, 130],
      },
      { l2_p: ["collaboration", 520, 399], p2_l2: ["x-as-a-service", 1070, 399] },
    ),
    ops: [move(["l1"], "below", "p2")],
    teams: { l1: [770, 610, 600, 96] },
    reads: "p2 > l2, l2 - p",
    lines: ["moved team_l1 below team_p2"],
  },
  "a new lane goes above one with a team under its end that works with the platform": {
    from: drawn(
      {
        l2: [220, 150, 830, 96],
        l1: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        s: [880, 300, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 399],
        i: ["collaboration", 850, 438],
        s: ["x-as-a-service", 965, 273],
      },
    ),
    ops: [add("l9")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 276, 830, 96],
      l9: [220, 150, 600, 96],
      p: [220, 552, 600, 110],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2 l9, p - s, s > l2",
    lines: [
      "team_p serves team_l9 too now, stacked over it",
      "placed team_l9 above team_l2",
      "moved team_l2 down with the lanes",
      "moved team_s down with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_i with team_p and team_s",
      "moved int_p with team_l1 and team_p",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "a lane that is served by one of the next area stands with that, the wide gap over it": {
    from: AREAS,
    ops: [add("l4"), use("l3", "l4")],
    teams: { l3: [220, 558, 600, 96], l4: [220, 432, 600, 96], p: [220, 708, 600, 110] },
    reads: "p > l1 l2 l3 l4, l3 > l4",
    lines: [
      "x-as-a-service interaction int_l3_l4: team_l3 provides to team_l4",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l3_l4 on team_l4 and team_l3",
    ],
  },
  "a hint above the second of two that work together puts a lane above both": {
    from: HELD,
    ops: [add("l4", { above: "team_l2" })],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, l1 - l2",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_w with team_l1 and team_l2",
    ],
  },
  "a hint below the first of them puts it below both": {
    from: HELD,
    ops: [add("l4", { below: "team_l1" })],
    teams: { l3: [220, 528, 600, 96], l4: [220, 402, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l1 - l2",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a new lane goes below one that an earlier operation moved": {
    from: THREE,
    ops: [move(["l1"], "below", "l3"), add("l4", { below: "team_l1" })],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "placed team_l4 below team_l1",
      "moved team_p down with the lanes",
    ],
  },
  "a lane goes below one that an earlier operation added": {
    from: THREE,
    ops: [add("l4"), move(["l1"], "below", "l4")],
    teams: {
      l1: [220, 528, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      l4: [220, 402, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "placed team_l4 below team_l3",
      "moved team_l1 below team_l4",
      "moved team_p down with the lanes",
    ],
  },
  "several new lanes go where one move puts them": {
    from: THREE,
    ops: [add("l4"), add("l5"), move(["l4", "l5"], "above", "l2")],
    teams: {
      l2: [220, 528, 600, 96],
      l3: [220, 654, 600, 96],
      l4: [220, 276, 600, 96],
      l5: [220, 402, 600, 96],
      p: [220, 804, 600, 110],
    },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l4 below team_l1",
      "placed team_l5 below team_l4",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a new lane and one that stands there go together": {
    from: THREE,
    ops: [add("l4"), move(["l4", "l3"], "above", "l1")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 276, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l3",
      "moved team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
    ],
  },
  "a lane that is moved to those the platform serves is served too, though the batch names others":
    {
      from: ONE_OFF,
      ops: [add("l4"), use("p", "l4"), move(["l1"], "below", "l3")],
      teams: {
        l1: [220, 342, 600, 96],
        l2: [220, 90, 600, 96],
        l3: [220, 216, 600, 96],
        l4: [220, 468, 600, 96],
        p: [220, 618, 600, 110],
      },
      reads: "p > l1 l2 l3 l4",
      lines: [
        "re-seated int_p on team_l4, the lowest lane over team_p now",
        "team_p serves team_l4 through int_p, the one triangle of its stack",
        "team_p serves team_l1 too now, stacked over it",
        "moved team_l2 up with the lanes",
        "moved team_l3 up with the lanes",
        "moved team_l1 below team_l3",
        "placed team_l4 below team_l1",
        "moved team_p down with the lanes",
      ],
    },
  "the triangle sits on a lane that was moved below the one a connect names": {
    from: IDLE,
    ops: [use("p", "l1"), move(["l2"], "below", "l1")],
    teams: {
      l1: [220, 336, 600, 96],
      l2: [220, 462, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l1 l2",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "team_p serves team_l2 now",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_l2 below team_l1",
      "moved team_p down with the lanes",
      "team_p serves team_l1 and team_l2 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l1 on team_l2 and team_p",
    ],
  },
  "a connect that finds a team's interaction with a lane says nothing of the platform's": {
    from: drawn(
      { ...LANES, p: P, s: [880, 249, 170, 150] },
      { p: SERVES, s: ["collaboration", 850, 324] },
    ),
    ops: [add("l4"), { ...work("s", "l2"), ifAbsent: true }],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l2 - s",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "int_s already connects team_l2 and team_s; connect added none (ifAbsent)",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "three lanes that work together stay next to each other on both sides of the break": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 402, 600, 96], l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
      { a: pair(261), b: pair(387) },
    ),
    ops: [use("p", "l3")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 588, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 738, 600, 110],
    },
    reads: "p > l3, l1 - l2, l2 - l3 (114)",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "re-seated int_b on team_l2 and team_l3, as high as the gap between them needs",
      "moved team_l4 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "team_p serves team_l3 only; team_l4, team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "moved int_a with team_l1 and team_l2",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a move of the lower stack's lane leaves a new one without a word there": {
    from: GROUPS,
    ops: [move(["l2"], "above", "l1"), add("l5")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 150, 600, 96],
      l5: [220, 908, 600, 96],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2, p2 > l3 l4 l5",
    lines: [
      "re-seated int_p1 on team_l1, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l5, the lowest lane over team_p2 now",
      "team_p2 serves team_l5 too now, stacked over it",
      "moved team_l2 above team_l1",
      "moved team_l1 down with the lanes",
      "placed team_l5 below team_l4",
      "moved team_p2 down with the lanes",
    ],
  },
  "a new lane goes to the stack of the one it is to work with": {
    from: GROUPS,
    ops: [add("l5"), work("l5", "l1")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 276, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4, l1 - l5",
    lines: [
      "collaboration interaction int_l5_l1: between team_l5 and team_l1",
      "team_p1 serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p1 with team_l2 and team_p1",
      "moved int_p2 with team_l4 and team_p2",
      "seated int_l5_l1 on team_l1 and team_l5",
    ],
  },
  "and to the one of the lane it is to share a new team with": {
    from: GROUPS,
    ops: [add("l5"), add("e"), help("e", "l1"), help("e", "l5")],
    teams: {
      e: [40, 150, 120, 222],
      l2: [220, 402, 600, 96],
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 276, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4, e ~ l1, e ~ l5",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_l5: between team_e and team_l5",
      "team_p1 serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "placed team_e left of team_l1 and team_l5",
      "moved int_p1 with team_l2 and team_p1",
      "moved int_p2 with team_l4 and team_p2",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_e_l5 on team_e and team_l5",
    ],
  },
  "a lane next to one that leaves the stack leaves it too": {
    from: THREE,
    ops: [move(["l1"], "rightOf", "l3"), move(["l2"], "below", "l1")],
    teams: { l1: [880, 402, 600, 96], l2: [880, 552, 600, 96] },
    reads: "p > l3",
    lines: [
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l1 right of team_l3",
      "moved team_l2 below team_l1",
    ],
  },
  "a new platform for one of the lanes that have none": {
    from: drawn({ l1: L1, l2: L2 }),
    ops: [add("p"), add("l3"), use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "placed team_l3 below team_l2",
      "placed team_p under team_l3",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a platform goes and a lane comes": {
    from: THREE,
    ops: [remove("team_p"), add("l4")],
    teams: { l4: [220, 528, 600, 96] },
    reads: "",
    lines: ["placed team_l4 below team_l3"],
  },
  "a lane for the lower stack, then one for the upper": {
    from: GROUPS,
    ops: [add("l5"), use("p2", "l5"), add("l6"), use("p1", "l6")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 1034, 600, 96],
      l6: [220, 402, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1184, 600, 110],
    },
    reads: "p1 > l1 l2 l6, p2 > l3 l4 l5",
    lines: [
      "re-seated int_p1 on team_l6, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l5, the lowest lane over team_p2 now",
      "team_p1 serves team_l6 through int_p1, the one triangle of its stack",
      "team_p2 serves team_l5 through int_p2, the one triangle of its stack",
      "placed team_l6 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "placed team_l5 below team_l4",
    ],
  },
  "a new lane right above a platform that serves nobody goes on with the lanes": {
    from: IDLE,
    ops: [add("l4", { above: "team_p" })],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "",
    lines: ["placed team_l4 below team_l3", "moved team_p down with the lanes"],
  },
  "a lane whose service a batch ends goes above the break, also where a move puts it among those that are served":
    {
      from: THREE,
      ops: [remove("int_p"), move(["l3"], "below", "l1"), use("p", "l1"), use("p", "l2")],
      teams: {
        l1: [220, 336, 600, 96],
        l2: [220, 462, 600, 96],
        l3: [220, 150, 600, 96],
        p: [220, 612, 600, 110],
      },
      reads: "p > l1 l2",
      lines: [
        "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
        "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
        "team_p no longer serves team_l3, stacked over it before",
        "moved team_l3 above team_l1, over a gap, as no platform serves it there",
        "moved team_l1 down with the lanes",
        "moved team_l2 down with the lanes",
        "moved team_p down with the lanes",
        "seated int_p_l2 on team_l2 and team_p",
      ],
    },
  "one that a connect names stands where the move puts it, the other above the break": {
    from: THREE,
    ops: [remove("int_p"), move(["l1", "l2"], "below", "l3"), use("p", "l2"), use("p", "l3")],
    teams: { l2: [220, 462, 600, 96], l3: [220, 336, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l3 through int_p_l2, the one triangle of its stack",
      "team_p no longer serves team_l1, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_l2 below team_l3",
      "moved team_p down with the lanes",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "several stand above the break in their order": {
    from: THREE,
    ops: [remove("int_p"), move(["l1", "l2"], "above", "p"), use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a move next to a lane that no platform serves either puts it there": {
    from: ONE_OFF,
    ops: [remove("int_p"), move(["l3"], "above", "l1"), use("p", "l2")],
    teams: { l1: [220, 216, 600, 96], l2: [220, 402, 600, 96], l3: [220, 90, 600, 96] },
    reads: "p > l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "above a platform that the lowest lane works with from now on": {
    from: THREE,
    ops: [{ op: "set", id: "int_p", set: { mode: "collaboration" } }, move(["l1"], "above", "p")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "l3 - p (78)",
    lines: [
      "collaboration interaction int_p: mode x-as-a-service -> collaboration",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "moved team_l2 up with the lanes",
      "moved team_l1 above team_p",
    ],
  },
  "a hint between two lanes that work together over the break puts a new one below both, where the platform serves it":
    {
      from: HELD_OVER,
      ops: [add("l4", { above: "team_l2" })],
      teams: { l3: [220, 528, 600, 96], l4: [220, 402, 600, 96], p: [220, 678, 600, 110] },
      reads: "p > l2 l3 l4, l1 - l2 (120)",
      lines: [
        "team_p serves team_l4 too now, stacked over it",
        "placed team_l4 below team_l2",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "moved int_p with team_l3 and team_p",
      ],
    },
  "and one below the upper of them above both, where it serves none": {
    from: HELD_OVER,
    ops: [add("l4", { below: "team_l1" })],
    teams: {
      l1: [220, 216, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 90, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l2 l3, l1 - l2 (120)",
    lines: [
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_w with team_l1 and team_l2",
    ],
  },
  "a move between two that work together, by where the lane stands already, says why it stays": {
    from: HELD,
    ops: [move(["l3"], "below", "l1")],
    teams: {},
    reads: "p > l1 l2 l3, l1 - l2",
    lines: ["team_l3 stands below team_l2, as team_l1 and team_l2 work together"],
  },
  "several that a move puts there go past them in their order": {
    from: HELD_FOUR,
    ops: [move(["l3", "l4"], "above", "l2")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 276, 600, 96],
    },
    reads: "l1 - l2",
    lines: [
      "moved team_l3 above team_l2",
      "moved team_l4 above team_l2",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "team_l3 stands above team_l1, as team_l1 and team_l2 work together",
      "team_l4 stands above team_l1, as team_l1 and team_l2 work together",
      "moved int_w with team_l1 and team_l2",
    ],
  },
  "and below them": {
    from: HELD_LAST,
    ops: [move(["l1", "l2"], "below", "l3")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 276, 600, 96],
    },
    reads: "l3 - l4",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_l2 below team_l3",
      "team_l1 stands below team_l4, as team_l3 and team_l4 work together",
      "moved int_w with team_l3 and team_l4",
    ],
  },
  "a move goes past two that a connect has work together": {
    from: THREE,
    ops: [move(["l3"], "above", "l2"), work("l1", "l2")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 402, 600, 96], l3: [220, 150, 600, 96] },
    reads: "p > l1 l2 l3, l1 - l2",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 above team_l2",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "team_l3 stands above team_l1, as team_l1 and team_l2 work together",
      "seated int_l1_l2 on team_l1 and team_l2",
    ],
  },
  "the lower stack closes up under one that grew, though its first lane goes away": {
    from: GROUPS,
    ops: [add("l5"), use("l5", "l2"), move(["l3"], "rightOf", "l1")],
    teams: {
      l3: [880, 150, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 402, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l4, l5 > l2",
    lines: [
      "x-as-a-service interaction int_l5_l2: team_l5 provides to team_l2",
      "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
      "team_p1 serves team_l5 too now, stacked over it",
      "team_p2 no longer serves team_l3, stacked over it before",
      "placed team_l5 below team_l2",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
      "seated int_l5_l2 on team_l2 and team_l5",
      "moved team_l3 right of team_l1",
    ],
  },
  "a lane whose team runs on the platform goes over the one below it": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 830, 110], s: [880, 249, 170, 150] },
      { p: ["x-as-a-service", 965, 413] },
    ),
    ops: [use("s", "l2")],
    teams: {
      l1: [220, 306, 600, 96],
      l2: [220, 150, 830, 96],
      p: [220, 456, 830, 110],
      s: [880, 300, 170, 102],
    },
    reads: "p > s, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "re-seated int_p on team_s and team_p",
      "widened team_l2 over team_s",
      "moved team_l1 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s under team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
});

test("a lane stands in one stack: the second platform that is to serve it does not", async () => {
  const ops = [add("l5"), use("p1", "l5"), use("p2", "l5")];
  assert.equal(
    (await TOPOLOGY.refusal(GROUPS, ops)).message,
    "op 2 (connect): team_p2 and team_l5 do not face each other: team_l3 lies between them; leave this connect out",
  );
});

test("a lane whose service a batch ends for one of two platforms does not go among those that it serves", async () => {
  const from = drawn(
    { ...LANES, p1: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
    { p1: ["x-as-a-service", 355, 525], p2: ["x-as-a-service", 685, 525] },
  );
  const ops = [remove("int_p1"), move(["l3"], "above", "l1"), use("p1", "l1"), use("p1", "l2")];
  assert.equal(
    (await TOPOLOGY.refusal(from, ops)).message,
    "op 3 (connect): no place for team_p2 under team_l3, team_l1 and team_l2: team_p1 serves team_l1 and team_l2 and not " +
      "team_l3, so a gap parts them; connect team_p1 to team_l3 too, or leave this connect out",
  );
});

// a `set` to x-as-a-service names its lane as a connect does
const WORKING = drawn({ ...LANES, p: P }, { p: ["collaboration", 520, 525] });
const toService = { op: "set", id: "int_p", set: { mode: "x-as-a-service" } };
const TO_SERVICE = "x-as-a-service interaction int_p: mode collaboration -> x-as-a-service";

batchTests({
  "a platform that worked with the lowest lane is set to serve it: the others stand above the break":
    {
      from: WORKING,
      ops: [toService],
      teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
      reads: "p > l3",
      lines: [
        TO_SERVICE,
        "team_p serves team_l3 now",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
        "moved int_p with team_l3 and team_p",
      ],
    },
  "and a connect names one more": {
    from: WORKING,
    ops: [toService, use("p", "l2")],
    teams: { l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l2 l3",
    lines: [
      TO_SERVICE,
      "team_p serves team_l2 through int_p, the one triangle of its stack",
      "team_p serves team_l3 now",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "team_p serves team_l2 and team_l3 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a mode that is set back changes nothing of the lanes": {
    from: WORKING,
    ops: [toService, { op: "set", id: "int_p", set: { mode: "collaboration" } }],
    teams: {},
    reads: "l3 - p",
    lines: [TO_SERVICE, "collaboration interaction int_p: mode x-as-a-service -> collaboration"],
  },
  "and one that is set back serves whom it served": {
    from: THREE,
    ops: [{ op: "set", id: "int_p", set: { mode: "collaboration" } }, toService],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: ["collaboration interaction int_p: mode x-as-a-service -> collaboration", TO_SERVICE],
  },
  "one beside the triangle that the platform has there stays, and the lanes with it": {
    from: drawn(
      { ...LANES, p: P },
      { a: ["x-as-a-service", 640, 525], p: ["collaboration", 400, 525] },
    ),
    ops: [toService],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [TO_SERVICE],
  },
  "and so are they where another team helps one of them": {
    from: drawn(
      { ...LANES, p: P, e: [40, 138, 120, 120] },
      { p: ["collaboration", 520, 525], e: ["facilitating", 190, 198] },
    ),
    ops: [toService],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l3, e ~ l1",
    lines: [
      TO_SERVICE,
      "team_p serves team_l3 now",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "moved int_p with team_l3 and team_p",
    ],
  },
});

batchTests({
  "one in a grouping that a team on the platform is to work with stays over the others": {
    from: drawn(
      {
        l9: [208, 138, 854, 246],
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: [220, 432, 600, 96],
        p: [220, 582, 830, 110],
        s: [880, 426, 170, 102],
      },
      {
        p: ["x-as-a-service", 520, 555],
        s: ["x-as-a-service", 965, 399],
        s2: ["x-as-a-service", 965, 555],
      },
    ),
    ops: [remove("int_s"), work("s", "l2")],
    teams: { l2: [220, 276, 600, 96], l9: [208, 138, 624, 246], s: [880, 273, 170, 102] },
    reads: "p > l3 l9 s, l2 - s, l1 in l9, l2 in l9",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "re-seated int_s2 on team_s and team_p, as high as the gap between them needs",
      "narrowed team_l2, as team_s no longer stands under its end",
      "moved team_s right of team_l2",
      "resized team_l9 to the lanes in it",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a new one goes into the grouping over one that a new team on the platform works with": {
    from: drawn(
      { l9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 426, 600, 110] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [add("l3"), use("p", "l3"), add("s"), use("p", "s"), work("s", "l2")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      l9: [200, 130, 640, 388],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, l2 - s, l1 in l9, l2 in l9, l3 in l9",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "widened team_p under team_s",
      "resized team_l9 to the lanes in it",
      "placed team_s right of team_l2",
      "team_l9 is drawn around team_l3 too now",
      "moved int_p with team_l2 and team_p",
      "seated int_p_s on team_s and team_p",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
});
