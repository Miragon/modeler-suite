/**
 * The platforms for some lanes of a stack (src/engine/further-platforms.ts): each stands right
 * of the first one, under the ends of its lanes, which stand one below the other.
 */
import {
  add,
  batchTests,
  help,
  IDLE,
  move,
  ONE_OFF,
  refusalTests,
  remove,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, withNote } from "./lane-fixtures.js";

/** the lower two are served by a further platform as well */
const LOWER = drawn(
  { l1: L1, l2: [220, 276, 860, 96], l3: [220, 402, 860, 96], p: P, p2: [880, 552, 200, 110] },
  { p: SERVES, p2: ["x-as-a-service", 980, 525] },
);
/** the upper two */
const UPPER = drawn(
  { l1: [220, 150, 860, 96], l2: [220, 276, 860, 96], l3: L3, p: P, p2: [880, 426, 200, 110] },
  { p: SERVES, p2: ["x-as-a-service", 980, 399] },
);
/** the one that the first platform does not serve */
const APART = drawn(
  { l1: [220, 90, 860, 96], l2: L2, l3: L3, p: P, p2: [880, 240, 200, 110] },
  { p: SERVES, p2: ["x-as-a-service", 980, 213] },
);
const TWO_IDLE = drawn({ ...LANES, p: P, p2: [220, 716, 600, 110] }, { p: SERVES });
const FREE = drawn(LANES);

batchTests({
  "a new lane comes for the second of two that share the width, and the first stands right of that":
    {
      from: drawn(
        { l1: L1, l2: L2, p: [220, 426, 285, 110], p2: [535, 426, 285, 110] },
        { p: ["x-as-a-service", 362, 399], p2: ["x-as-a-service", 678, 399] },
      ),
      ops: [add("l3"), use("p2", "l3")],
      teams: {
        l1: [220, 150, 945, 96],
        l2: [220, 276, 945, 96],
        l3: [220, 402, 600, 96],
        p2: [535, 552, 285, 110],
        p: [880, 426, 285, 110],
      },
      reads: "p > l1 l2, p2 > l1 l2 l3",
      lines: [
        "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
        "team_p2 serves team_l3 through int_p2, the one triangle of its stack",
        "placed team_l3 below team_l2",
        "moved team_p2 down with the lanes",
        "moved team_p under team_l2",
        "widened team_l2 over team_p",
        "widened team_l1 over team_p",
        "re-seated int_p on team_l2 and team_p",
      ],
    },
  "the first of two that share the width gets one lane of the other": {
    from: drawn(
      { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 130] },
      { p2: ["x-as-a-service", 678, 525] },
    ),
    ops: [use("p", "l1")],
    teams: { l1: [220, 150, 945, 96], p: [880, 300, 285, 110] },
    reads: "p > l1, p2 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p under team_l1",
      "widened team_l1 over team_p",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a move puts a lane over those of two that share the width, and the second gets the first one of them":
    {
      from: drawn(
        {
          l1: L1,
          l2: [220, 336, 600, 96],
          l3: [880, 276, 600, 96],
          p: [220, 486, 285, 110],
          p2: [535, 486, 285, 110],
        },
        { p: ["x-as-a-service", 362, 459], p2: ["x-as-a-service", 678, 459] },
      ),
      ops: [move(["l3"], "above", "l1"), use("p2", "l1")],
      teams: {
        l1: [220, 276, 600, 96],
        l2: [220, 402, 945, 96],
        l3: [220, 150, 600, 96],
        p2: [535, 552, 285, 110],
        p: [880, 552, 285, 110],
      },
      reads: "p > l2, p2 > l1 l2 l3",
      lines: [
        "team_p2 serves team_l1 through int_p2, the one triangle of its stack",
        "team_p2 serves team_l3 too now, stacked over it",
        "moved team_l3 above team_l1",
        "moved team_l1 down with the lanes",
        "widened team_l2 over team_p",
        "moved team_p2 down with the lanes",
        "moved team_p under team_l2",
        "re-seated int_p on team_l2 and team_p",
        "moved int_p2 with team_l2 and team_p2",
      ],
    },
  "a lane that a move puts right above one is served by that too": {
    from: drawn(
      { l1: [220, 150, 1040, 96], l2: L2, l3: L3, p: P, p2: [880, 300, 380, 130] },
      { p: SERVES, p2: ["x-as-a-service", 1070, 273] },
    ),
    ops: [move(["l3"], "above", "p2")],
    teams: { l2: [220, 402, 600, 96], l3: [220, 276, 1040, 96], p2: [880, 426, 380, 130] },
    reads: "p > l1 l2 l3, p2 > l1 l3",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p2 serves team_l3 too now, stacked over it",
      "widened team_l3 over team_p2",
      "moved team_l2 down with the lanes",
      "moved team_p2 under team_l3",
    ],
  },
  "a new lane that a hint puts right above one goes on with those that it serves": {
    from: drawn(
      { l1: [220, 150, 1040, 96], l2: L2, p: [220, 426, 600, 110], p2: [880, 300, 380, 130] },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 1070, 273] },
    ),
    ops: [add("l9", { above: "team_p2" })],
    teams: {
      l2: [220, 402, 600, 96],
      l9: [220, 276, 1040, 96],
      p2: [880, 426, 380, 130],
      p: [220, 552, 600, 110],
    },
    reads: "p > l1 l2 l9, p2 > l1 l9",
    lines: [
      "re-seated int_p2 on team_l9, the lowest lane over team_p2 now",
      "team_p serves team_l9 too now, stacked over it",
      "team_p2 serves team_l9 too now, stacked over it",
      "widened team_l9 over team_p2",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l9",
      "moved int_p with team_l2 and team_p",
    ],
  },
  "one that only works with its lane does not take one more above it": {
    from: drawn(
      { l1: [220, 150, 1040, 96], l2: L2, p: [220, 426, 600, 110], p2: [880, 300, 380, 130] },
      { p: ["x-as-a-service", 520, 399], p2: ["collaboration", 1070, 273] },
    ),
    ops: [add("l9", { above: "team_p2" })],
    teams: { l9: [220, 402, 600, 96], p: [220, 552, 600, 110] },
    reads: "p > l1 l2 l9, l1 - p2",
    lines: [
      "re-seated int_p on team_l9, the lowest lane over team_p now",
      "team_p serves team_l9 too now, stacked over it",
      "placed team_l9 below team_l2",
      "moved team_p down with the lanes",
    ],
  },
  "a new one that works with a lane right above the ones of another stands beside that lane": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 860, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 200, 110],
      },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 399] },
    ),
    ops: [add("p3"), work("p3", "l1")],
    teams: { p3: [880, 133, 380, 130] },
    reads: "p > l1 l2, p2 > l2, l1 - p3",
    lines: [
      "collaboration interaction int_p3_l1: between team_p3 and team_l1",
      "placed team_p3 right of team_l1",
      "seated int_p3_l1 on team_l1 and team_p3",
    ],
  },
  "a hint puts one that works with a lane beside that": {
    from: THREE,
    ops: [add("p2", { rightOf: "team_l1" }), work("p2", "l1")],
    teams: { p2: [880, 133, 380, 130] },
    reads: "p > l1 l2 l3, l1 - p2",
    lines: [
      "collaboration interaction int_p2_l1: between team_p2 and team_l1",
      "placed team_p2 right of team_l1",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "a hint puts one that works with a lane left of that": {
    from: THREE,
    ops: [add("p2", { leftOf: "team_l1" }), work("p2", "l1")],
    teams: { p2: [-220, 133, 380, 130] },
    reads: "p > l1 l2 l3, l1 - p2",
    lines: [
      "collaboration interaction int_p2_l1: between team_p2 and team_l1",
      "placed team_p2 left of team_l1",
      "seated int_p2_l1 on team_p2 and team_l1",
    ],
  },
  "two platforms are to work with each other, the new one with a lane as well": {
    from: drawn({ l1: L1, p: [220, 300, 380, 130] }),
    ops: [add("p2"), work("p", "p2"), work("l1", "p2")],
    teams: { l1: [220, 668, 600, 96], p2: [220, 484, 380, 130] },
    reads: "l1 - p2, p - p2",
    lines: [
      "collaboration interaction int_p_p2: between team_p and team_p2",
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "placed team_p2 below team_p",
      "moved team_l1 below team_p2",
      "seated int_p_p2 on team_p and team_p2",
      "seated int_l1_p2 on team_p2 and team_l1",
    ],
  },
  "for the lowest lane": {
    from: THREE,
    ops: [add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "for the middle one": {
    from: THREE,
    ops: [add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "for the first, which works with it": {
    from: THREE,
    ops: [add("p2"), work("l1", "p2")],
    teams: {
      l1: [220, 150, 860, 96],
      p2: [880, 300, 200, 110],
    },
    reads: "p > l1 l2 l3, l1 - p2",
    lines: [
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_l1_p2 on team_l1 and team_p2",
    ],
  },
  "for the upper two": {
    from: THREE,
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2")],
    teams: {
      l1: [220, 150, 860, 96],
      l2: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "for all": {
    from: THREE,
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2"), use("p2", "l3")],
    teams: {
      l1: [220, 150, 860, 96],
      l2: [220, 276, 860, 96],
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p2 serves team_l1 and team_l2 through int_p2_l3, the one triangle of its stack",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "for two that were no neighbours": {
    from: THREE,
    ops: [add("p2"), use("p2", "l1"), use("p2", "l3")],
    teams: {
      l1: [220, 150, 860, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p2 serves team_l1 through int_p2_l3, the one triangle of its stack",
      "widened team_l3 over team_p2",
      "moved team_l2 down with the lanes",
      "placed team_p2 under team_l3",
      "widened team_l1 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "for the lane over the break": {
    from: ONE_OFF,
    ops: [add("p2"), use("p2", "l1")],
    teams: {
      l1: [220, 90, 860, 96],
      p2: [880, 240, 200, 110],
    },
    reads: "p > l2 l3, p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "beside one that serves nobody": {
    from: IDLE,
    ops: [add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "with a new lane": {
    from: THREE,
    ops: [add("l4"), add("p2"), use("p2", "l4"), use("p", "l4")],
    teams: {
      l4: [220, 528, 860, 96],
      p: [220, 678, 600, 110],
      p2: [880, 678, 200, 110],
    },
    reads: "p > l1 l2 l3 l4, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "widened team_l4 over team_p2",
      "moved team_p down with the lanes",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "one more lane below its own": {
    from: UPPER,
    ops: [use("p2", "l3")],
    teams: {
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p2 serves team_l3 through int_p2, the one triangle of its stack",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
    ],
  },
  "one more lane above its own": {
    from: LOWER,
    ops: [use("p2", "l1")],
    teams: {
      l1: [220, 150, 860, 96],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "team_p2 serves team_l1 through int_p2, the one triangle of its stack",
      "widened team_l1 over team_p2",
    ],
  },
  "a new lane that no op names": {
    from: LOWER,
    ops: [add("l4")],
    teams: {
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, p2 > l2 l3",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a new lane that a hint puts between its own": {
    from: UPPER,
    ops: [add("l4", { above: "team_l2" })],
    teams: {
      l1: [220, 276, 860, 96],
      l2: [220, 402, 860, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3 l4, p2 > l1 l2",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
  "a new lane for it over the break": {
    from: APART,
    ops: [add("l4"), use("p2", "l4")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 216, 860, 96],
      p: [220, 678, 600, 110],
      p2: [880, 366, 200, 110],
    },
    reads: "p > l2 l3, p2 > l1 l4",
    lines: [
      "re-seated int_p2 on team_l4, the lowest lane over team_p2 now",
      "team_p2 serves team_l4 through int_p2, the one triangle of its stack",
      "widened team_l4 over team_p2",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l4",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "the first comes to serve its lane too": {
    from: APART,
    ops: [use("p", "l1")],
    teams: {
      l2: [220, 216, 600, 96],
      l3: [220, 342, 600, 96],
      p: [220, 492, 600, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1",
    lines: [
      "team_p serves team_l1 through int_p, the one triangle of its stack",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "its lowest lane goes": {
    from: UPPER,
    ops: [remove("team_l2")],
    teams: {
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      p2: [880, 300, 200, 110],
    },
    reads: "p > l1 l3, p2 > l1",
    lines: [
      "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 under team_l1",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "its only lane goes": {
    from: APART,
    ops: [remove("team_l1")],
    teams: {},
    reads: "p > l2 l3",
    lines: [],
  },
  "it goes": {
    from: UPPER,
    ops: [remove("team_p2")],
    teams: {
      l1: [220, 150, 600, 96],
      l2: [220, 276, 600, 96],
    },
    reads: "p > l1 l2 l3",
    lines: [
      "narrowed team_l2, as team_p2 no longer stands under its end",
      "narrowed team_l1, as team_p2 no longer stands under its end",
    ],
  },
  "its lanes go up": {
    from: LOWER,
    ops: [move(["l2", "l3"], "above", "l1")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 860, 96],
      l3: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2 l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 above team_l1",
      "moved team_l3 above team_l1",
      "moved team_p2 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved int_p2 with team_l3 and team_p2",
    ],
  },
  "one that served nobody, as wide as the lanes": {
    from: TWO_IDLE,
    ops: [use("p2", "l3")],
    teams: {
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "one with a width of its own and a team beside it": {
    from: drawn(
      { ...LANES, p: P, p2: [220, 716, 380, 130], e: [660, 721, 120, 120] },
      { p: SERVES, e: ["facilitating", 630, 781] },
    ),
    ops: [use("p2", "l3")],
    teams: {
      e: [1320, 557, 120, 120],
      l3: [220, 402, 1040, 96],
      p2: [880, 552, 380, 130],
    },
    reads: "p > l1 l2 l3, p2 > l3, e ~ p2",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "moved team_e up with the lanes",
      "moved int_e with team_p2 and team_e",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "with a team on its other side": {
    from: drawn(
      { ...LANES, p: P, p2: [220, 716, 380, 130], e: [40, 721, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 781] },
    ),
    ops: [use("p2", "l3")],
    teams: {
      e: [1320, 557, 120, 120],
      l3: [220, 402, 1040, 96],
      p2: [880, 552, 380, 130],
    },
    reads: "p > l1 l2 l3, p2 > l3, e ~ p2",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "re-seated int_e on team_p2 and team_e",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "moved team_e right of team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "of new ones that with the most lanes is the first": {
    from: FREE,
    ops: [add("p2"), use("p2", "l2"), add("p"), use("p", "l1"), use("p", "l2"), use("p", "l3")],
    teams: {
      l2: [220, 276, 860, 96],
      p: [220, 552, 600, 110],
      p2: [880, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l1 and team_l2 through int_p_l3, the one triangle of its stack",
      "placed team_p under team_l3",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "two further ones": {
    from: THREE,
    ops: [add("p2"), add("p3"), use("p2", "l1"), use("p2", "l2"), use("p3", "l1")],
    teams: {
      l1: [220, 150, 1120, 96],
      l2: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
      p3: [1140, 300, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2, p3 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p3_l1: team_p3 provides to team_l1",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "placed team_p3 under team_l1",
      "widened team_l1 over team_p3",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p3_l1 on team_l1 and team_p3",
    ],
  },
  "two further ones for one lane": {
    from: THREE,
    ops: [add("p2"), add("p3"), use("p2", "l2"), use("p3", "l2")],
    teams: {
      l2: [220, 276, 1120, 96],
      p2: [880, 426, 200, 110],
      p3: [1140, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2, p3 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p3_l2: team_p3 provides to team_l2",
      "placed team_p2 under team_l2",
      "placed team_p3 under team_l2",
      "widened team_l2 over team_p3",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p3_l2 on team_l2 and team_p3",
    ],
  },
  "beside a subsystem under the end of the lane": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 525] },
    ),
    ops: [add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 402, 1090, 96],
      p2: [1110, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l3, s > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "past a team that works with the lowest lane": {
    from: drawn(
      { ...LANES, p: P, s: [880, 375, 170, 150] },
      { p: SERVES, s: ["collaboration", 850, 450] },
    ),
    ops: [add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 276, 1090, 96],
      p2: [1110, 426, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2, l3 - s",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "past an idle team": {
    from: drawn({ ...LANES, p: P, s: [880, 552, 170, 150] }, { p: SERVES }),
    ops: [add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
      s: [1140, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "moved team_s right, out of the way of team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "teams right of its lanes go with their ends": {
    from: SIDES,
    ops: [add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
      s: [1140, 249, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l2, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "moved team_s right with the end of team_l2",
      "re-seated int_s on team_l2 and team_s",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "one of two under all lanes gets one more": {
    from: drawn(
      { ...LANES, p: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
      { p: ["x-as-a-service", 355, 525], p2: ["x-as-a-service", 685, 525] },
    ),
    ops: [add("l4"), use("p", "l4")],
    teams: {
      l1: [220, 150, 930, 96],
      l2: [220, 276, 930, 96],
      l3: [220, 402, 930, 96],
      l4: [220, 528, 600, 96],
      p: [220, 678, 270, 110],
      p2: [880, 552, 270, 110],
    },
    reads: "p > l1 l2 l3 l4, p2 > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_p2",
      "re-seated int_p2 on team_l3 and team_p2",
    ],
  },
  "one that stood under all lanes and reaches the new one no more": {
    from: drawn(
      { l1: [220, 150, 860, 96], p: [220, 300, 600, 110], p2: [880, 300, 200, 110] },
      { p: ["x-as-a-service", 520, 273], p2: ["x-as-a-service", 980, 273] },
    ),
    ops: [add("l2"), use("p", "l2")],
    teams: {
      l2: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l2, p2 > l1",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 through int_p, the one triangle of its stack",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
    ],
  },
  "on hundredths": {
    from: drawn(
      {
        l1: [220.13, 150.47, 600.21, 96.33],
        l2: [220.13, 276.8, 600.21, 96.33],
        p: [220.13, 427.13, 600.21, 110.4],
      },
      { p: ["x-as-a-service", 520, 400] },
    ),
    ops: [add("p2"), use("p2", "l1")],
    teams: {
      l1: [220.13, 150.47, 859.87, 96.33],
      p2: [880, 300, 200, 110],
    },
    reads: "p > l1 l2, p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "lanes with a gap between them": {
    from: drawn({ l1: L1, l2: [220, 336, 600, 96], p: [220, 486, 600, 110] }),
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2")],
    teams: {
      l1: [220, 150, 860, 96],
      l2: [220, 276, 860, 96],
      p: [220, 426, 600, 110],
      p2: [880, 426, 200, 110],
    },
    reads: "p2 > l1 l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "widened team_l2 over team_p2",
      "moved team_p up with the lanes",
      "placed team_p2 under team_l2",
      "widened team_l1 over team_p2",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a lane goes below the first one": {
    from: LOWER,
    ops: [add("l4"), work("l4", "p")],
    teams: {
      l4: [220, 716, 600, 96],
    },
    reads: "p > l1 l2 l3, p2 > l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "a set has it serve the lane that it worked with": {
    from: drawn(
      { l1: [220, 150, 860, 96], l2: L2, l3: L3, p: P, p2: [880, 300, 200, 110] },
      { p: SERVES, w: ["collaboration", 980, 273] },
    ),
    ops: [{ op: "set", id: "int_w", set: { mode: "x-as-a-service" } }],
    teams: {},
    reads: "p > l1 l2 l3, p2 > l1",
    lines: [
      "x-as-a-service interaction int_w: mode collaboration -> x-as-a-service",
      "team_p2 serves team_l1 now",
    ],
  },
  "one over whose end a team stands is as short as another, and ends under that": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [220, 464, 830, 130], s: [880, 280, 170, 150] },
      { s: ["x-as-a-service", 965, 447] },
    ),
    ops: [use("p2", "l1")],
    teams: {
      l1: [220, 150, 860, 96],
      p2: [880, 300, 430, 130],
      s: [1140, 116, 170, 150],
    },
    reads: "p2 > l1 s",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "moved team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "moved team_s up with the lanes",
      "re-seated int_s on team_s and team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
});

refusalTests({
  "one drawn inside another stays there": {
    from: drawn({ ...LANES, p: P, p2: [230, 562, 140, 40] }, { p: SERVES }),
    ops: [add("l4"), use("p2", "l4")],
    message:
      "team_p would serve team_l4 too, as a platform serves every lane of the stack over it; connect team_p to team_l4 too",
  },
  crossing: {
    from: ONE_OFF,
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2")],
    message:
      "op 2 (connect): no place for team_p2 under team_l1 and team_l2: team_p serves team_l2 and not team_l1, so a gap parts them; connect team_p to team_l1 too, or leave this connect out",
  },
  "crossing, several": {
    from: drawn(
      { l1: [220, -36, 600, 96], l2: [220, 90, 600, 96], l3: L2, l4: L3, p: P },
      { p: SERVES },
    ),
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2"), use("p2", "l3")],
    message:
      "op 3 (connect): no place for team_p2 under team_l1, team_l2 and team_l3: team_p serves team_l3 and not team_l1 and team_l2, so a gap parts them; connect team_p to team_l1 and team_l2 too, or leave this connect out",
  },
  "crossing where nothing helps": {
    from: ONE_OFF,
    ops: [add("p2"), use("p2", "l1"), use("p2", "l2"), add("e"), help("e", "p2"), help("e", "l1")],
    message:
      "op 2 (connect): no place for team_p2 under team_l1 and team_l2: team_p serves team_l2 and not team_l1, so a gap parts them; leave this connect out",
  },
  "the first one gets a part of its lanes": {
    from: drawn(
      { l1: [220, 150, 860, 96], l2: [220, 276, 860, 96], l3: L3, p: P, p2: [880, 426, 200, 110] },
      { p2: ["x-as-a-service", 980, 399] },
    ),
    ops: [use("p", "l1")],
    message:
      "op 0 (connect): no place for team_p2 under team_l2 and team_l1: team_p serves team_l1 and not team_l2, so a gap parts them; connect team_p to team_l2 too, or leave this connect out",
  },
  "parted by a move that a connect gainsays": {
    from: UPPER,
    ops: [move(["l1"], "below", "l3"), use("p2", "l1")],
    message:
      "op 0 (move): no place for team_p2 under team_l2 and team_l1, which would not stand one right below the other; leave this move out",
  },
  "two that work with one": {
    from: THREE,
    ops: [add("p2"), work("l1", "p2"), work("l2", "p2")],
    message:
      "op 2 (connect): no place next to team_p2 for team_l2: team_l1 stands over it, and below it team_p would no longer serve team_l2; leave this connect out",
  },
  "one drawn into another team below the first": {
    from: drawn(
      { ...LANES, p: P, p2: [240, 760, 380, 110], p3: [220, 716, 600, 200] },
      { p: SERVES },
    ),
    ops: [use("p2", "l1")],
    message:
      "op 0 (connect): team_p2 and team_l1 do not face each other: team_l3 lies between them; leave this connect out",
  },
  "below it no lane goes": {
    from: UPPER,
    ops: [add("l4"), work("l4", "p2")],
    message:
      "op 1 (connect): no place next to team_p2 for team_l4: another lane stands over it, and below it none goes, as it stands right of team_p; leave this connect out",
  },
  "serves and works": {
    from: THREE,
    ops: [add("p2"), use("p2", "l1"), work("l2", "p2")],
    message:
      "op 2 (connect): no place next to team_p2 for team_l2: the lanes it serves stand over it, and below it team_p would no longer serve team_l2; leave this connect out",
  },
});

batchTests({
  "a new lane that works with one under the first goes over that": {
    from: TWO_IDLE,
    ops: [add("l4"), work("l4", "p2")],
    teams: {
      l4: [220, 782, 600, 96],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l2 l3, l4 - p2",
    lines: [
      "collaboration interaction int_l4_p2: between team_l4 and team_p2",
      "placed team_l4 in a stack of its own",
      "moved team_p2 down with the lanes",
      "seated int_l4_p2 on team_l4 and team_p2",
    ],
  },
  "and where a hint has it below the first": {
    from: TWO_IDLE,
    ops: [add("l4", { below: "team_p" }), work("l4", "p2")],
    teams: {
      l4: [220, 782, 600, 96],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l2 l3, l4 - p2",
    lines: [
      "collaboration interaction int_l4_p2: between team_l4 and team_p2",
      "placed team_l4 in a stack of its own",
      "moved team_p2 down with the lanes",
      "seated int_l4_p2 on team_l4 and team_p2",
    ],
  },
  "of two new lanes the second goes below it": {
    from: TWO_IDLE,
    ops: [add("l4"), add("l5"), work("l4", "p2"), work("l5", "p2")],
    teams: {
      l4: [220, 782, 600, 96],
      l5: [220, 1096, 600, 96],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l2 l3, l4 - p2, l5 - p2",
    lines: [
      "collaboration interaction int_l4_p2: between team_l4 and team_p2",
      "collaboration interaction int_l5_p2: between team_l5 and team_p2",
      "placed team_l4 in a stack of its own",
      "moved team_p2 down with the lanes",
      "placed team_l5 below team_p2",
      "seated int_l4_p2 on team_l4 and team_p2",
      "seated int_l5_p2 on team_p2 and team_l5",
    ],
  },
});

const OFF = drawn(
  { l1: [220, 90, 600, 96], l2: L2, l3: L3, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
  { p: ["x-as-a-service", 362, 525], p2: ["x-as-a-service", 677, 525] },
);
batchTests({
  "a lane goes below those of two platforms that share the width, and the second is to serve it, so the first does too":
    {
      from: OFF,
      ops: [move(["l1"], "below", "l3"), use("p2", "l1")],
      teams: {
        l1: [220, 342, 600, 96],
        l2: [220, 90, 600, 96],
        l3: [220, 216, 600, 96],
        p: [220, 492, 285, 110],
        p2: [535, 492, 285, 110],
      },
      reads: "p > l1 l2 l3, p2 > l1 l2 l3",
      lines: [
        "re-seated int_p on team_l1, the lowest lane over team_p now",
        "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
        "team_p2 serves team_l1 through int_p2, the one triangle of its stack",
        "team_p serves team_l1 too now, stacked over it",
        "moved team_l2 up with the lanes",
        "moved team_l3 up with the lanes",
        "moved team_l1 below team_l3",
        "moved team_p up with the lanes",
        "moved team_p2 up with the lanes",
      ],
    },
  "and above the lowest of them": {
    from: OFF,
    ops: [move(["l1"], "above", "l3"), use("p2", "l1")],
    teams: {
      l1: [220, 216, 600, 96],
      l2: [220, 90, 600, 96],
      l3: [220, 342, 600, 96],
      p2: [535, 492, 285, 110],
      p: [220, 492, 285, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "team_p2 serves team_l1 through int_p2, the one triangle of its stack",
      "team_p serves team_l1 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l1 above team_l3",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_p2 with team_l3 and team_p2",
    ],
  },
});

const FACING = drawn(
  {
    l1: [220, 150, 860, 96],
    l2: L2,
    p: [220, 426, 600, 110],
    p2: [880, 300, 200, 110],
    p3: [220, 590, 380, 130],
  },
  { l1_p2: ["collaboration", 980, 273] },
);
const THIRD = drawn(
  {
    l1: [220, 150, 860, 96],
    l2: L2,
    l3: L3,
    p: P,
    p2: [880, 300, 200, 110],
    p3: [220, 716, 380, 130],
  },
  { l1_p2: ["collaboration", 980, 273] },
);
batchTests({
  "a lane works with a further platform that it stands beside": {
    from: FACING,
    ops: [work("l2", "p2")],
    teams: {},
    reads: "l1 - p2, l2 - p2",
    lines: [
      "collaboration interaction int_l2_p2: between team_l2 and team_p2",
      "seated int_l2_p2 on team_l2 and team_p2",
    ],
  },
  "a lane that is extended over one platform stands apart from those that another one serves": {
    from: FACING,
    ops: [use("p3", "l2")],
    teams: {
      l1: [220, 150, 1300, 96],
      l2: [220, 336, 1040, 96],
      p: [220, 486, 600, 110],
      p2: [1320, 300, 200, 110],
      p3: [880, 486, 380, 130],
    },
    reads: "p3 > l2, l1 - p2",
    lines: [
      "x-as-a-service interaction int_p3_l2: team_p3 provides to team_l2",
      "widened team_l2 over team_p3",
      "moved team_p down with the lanes",
      "moved team_p3 under team_l2",
      "moved team_p2 right under team_l1",
      "widened team_l1 over team_p2",
      "re-seated int_l1_p2 on team_l1 and team_p2",
      "seated int_p3_l2 on team_l2 and team_p3",
    ],
  },
  "one that is extended over a subsystem does too": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        p: P,
        p2: [220, 716, 380, 130],
        s: [880, 300, 170, 150],
      },
      { s: ["x-as-a-service", 965, 273] },
    ),
    ops: [use("p2", "l2")],
    teams: {
      l1: [220, 150, 1270, 96],
      l2: [220, 336, 1040, 96],
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
      p2: [880, 486, 380, 130],
      s: [1320, 300, 170, 150],
    },
    reads: "p2 > l2, s > l1",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "widened team_l2 over team_p2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l1 and team_s",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "and the platform serves both then": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [220, 590, 380, 130],
        s: [880, 300, 170, 150],
      },
      { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [use("p2", "l2"), use("p2", "l1")],
    teams: {
      l1: [220, 150, 1270, 96],
      l2: [220, 276, 1040, 96],
      p2: [880, 426, 380, 130],
      s: [1320, 300, 170, 150],
    },
    reads: "p > l1 l2, p2 > l1 l2, s > l1",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "moved team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l1 and team_s",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
});

refusalTests({
  "a lane over a further platform makes no room for another that a platform serves": {
    from: THIRD,
    ops: [work("l3", "p2"), use("p3", "l3")],
    message:
      "op 0 (connect): no place next to team_p2 for team_l1: another lane stands over it, and below it none goes, as it stands right of the others; leave this connect out",
  },
});

batchTests({
  "a lane that goes below others is served by it no longer": {
    from: UPPER,
    ops: [move(["l1"], "below", "l3")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 860, 96],
      l3: [220, 276, 600, 96],
      p2: [880, 300, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p2 no longer serves team_l1, stacked over it before",
      "moved team_l2 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_l3 up with the lanes",
      "narrowed team_l1, as team_p2 no longer stands under its end",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
  "the lowest of its lanes goes below another": {
    from: UPPER,
    ops: [move(["l2"], "below", "l3")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      p2: [880, 300, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
      "team_p2 no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "narrowed team_l2, as team_p2 no longer stands under its end",
      "moved team_p2 under team_l1",
    ],
  },
  "both of its lanes go below another, and it goes along": {
    from: UPPER,
    ops: [move(["l1", "l2"], "below", "l3")],
    teams: {
      l1: [220, 276, 860, 96],
      l2: [220, 402, 860, 96],
      l3: [220, 150, 600, 96],
      p2: [880, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_l2 below team_l3",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
});

const LOWEST = drawn(
  { l1: L1, l2: [220, 276, 1040, 96], p: [220, 426, 600, 110], p2: [880, 426, 380, 130] },
  { p2: ["collaboration", 1070, 399] },
);
const NEXT = drawn({ ...LANES, p: P, p2: [220, 716, 380, 130] });
batchTests({
  "a new lane that provides to the lowest lane goes below it, left of the platform that this works with":
    {
      from: LOWEST,
      ops: [add("l3"), use("l3", "l2")],
      teams: {
        l3: [220, 402, 600, 96],
        p: [220, 552, 600, 110],
      },
      reads: "l2 - p2, l3 > l2",
      lines: [
        "x-as-a-service interaction int_l3_l2: team_l3 provides to team_l2",
        "placed team_l3 below team_l2",
        "moved team_p down with the lanes",
        "seated int_l3_l2 on team_l2 and team_l3",
      ],
    },
  "a move takes a lane over the platform that is to serve it": {
    from: NEXT,
    ops: [move(["l3"], "above", "p2"), use("p2", "l3")],
    teams: { l3: [220, 402, 1040, 96], p2: [880, 552, 380, 130] },
    reads: "p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
});

const PLATFORMS = drawn(
  { l1: L1, l2: [220, 276, 1040, 96], p: [220, 426, 600, 110], p2: [880, 426, 380, 130] },
  { p2: ["x-as-a-service", 1070, 399], p_p2: ["collaboration", 850, 481] },
);
batchTests({
  "a new lane goes above one over a further platform that works with the first": {
    from: PLATFORMS,
    ops: [add("l3")],
    teams: {
      l2: [220, 402, 1040, 96],
      l3: [220, 276, 600, 96],
      p: [220, 552, 600, 110],
      p2: [880, 552, 380, 130],
    },
    reads: "p2 > l2, p - p2",
    lines: [
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p2 with team_l2 and team_p2",
      "moved int_p_p2 with team_p and team_p2",
    ],
  },
});

/** two platforms share the width of the lanes that one of them serves */
const SHARED = drawn(
  { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
  { p2: ["x-as-a-service", 678, 525] },
);
batchTests({
  "a subsystem for a lane right above one that a further platform serves": {
    from: drawn(
      {
        l1: L2,
        l2: [220, 402, 1040, 96],
        p: [220, 552, 600, 110],
        p2: [880, 552, 380, 130],
        s: [880, 186, 170, 150],
      },
      { p2: ["x-as-a-service", 1070, 525] },
    ),
    ops: [use("s", "l1")],
    teams: {
      l1: [220, 276, 1270, 96],
      l2: [220, 462, 1040, 96],
      p: [220, 612, 600, 110],
      p2: [880, 612, 380, 130],
      s: [1320, 426, 170, 150],
    },
    reads: "p2 > l2, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "moved int_p2 with team_l2 and team_p2",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a lane goes, and two new ones come, one for the platform beside it": {
    from: SHARED,
    ops: [remove("team_l3"), add("l3"), add("l4"), work("l4", "l1"), use("p", "l4")],
    teams: {
      l1: [220, 402, 945, 96],
      l2: [220, 276, 945, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 588, 600, 96],
      p: [220, 738, 285, 110],
      p2: [880, 552, 285, 110],
    },
    reads: "p > l4, p2 > l1 l2, l1 - l4 (114)",
    lines: [
      "collaboration interaction int_l4_l1: between team_l4 and team_l1",
      "x-as-a-service interaction int_p_l4: team_p provides to team_l4",
      "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
      "placed team_l3 above team_l2",
      "widened team_l1 over team_p2",
      "placed team_l4 below team_l1",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l1",
      "widened team_l2 over team_p2",
      "seated int_l4_l1 on team_l1 and team_l4",
      "seated int_p_l4 on team_l4 and team_p",
    ],
  },
  "each of two idle ones gets a lane, the lower one the upper lane": {
    from: drawn({
      l1: L1,
      l2: [220, 336, 600, 96],
      p: [220, 486, 600, 110],
      p2: [220, 650, 380, 130],
    }),
    ops: [use("p2", "l1"), use("p", "l2")],
    teams: {
      l1: [220, 150, 1040, 96],
      p2: [880, 300, 380, 130],
    },
    reads: "p > l2, p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "moved team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "works with a lane below one that is extended over a subsystem": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [220, 590, 380, 130],
        s: [880, 300, 170, 150],
      },
      { s: ["x-as-a-service", 965, 273] },
    ),
    ops: [work("l2", "p2")],
    teams: {
      l1: [220, 150, 1270, 96],
      l2: [220, 276, 1040, 96],
      p2: [880, 426, 380, 130],
      s: [1320, 300, 170, 150],
    },
    reads: "l2 - p2, s > l1",
    lines: [
      "collaboration interaction int_l2_p2: between team_l2 and team_p2",
      "moved team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l1 and team_s",
      "seated int_l2_p2 on team_l2 and team_p2",
    ],
  },
  "two work with a lane, the one below the other and one that lies on the first": {
    from: drawn({
      l1: L1,
      p: [220, 300, 600, 110],
      p2: [880, 290, 380, 130],
      p3: [220, 464, 380, 130],
    }),
    ops: [work("l1", "p3"), work("l1", "p2")],
    teams: {
      l1: [220, 150, 1480, 96],
      p2: [1320, 300, 380, 130],
      p3: [880, 300, 380, 130],
    },
    reads: "l1 - p2, l1 - p3",
    lines: [
      "collaboration interaction int_l1_p3: between team_l1 and team_p3",
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "moved team_p3 under team_l1",
      "moved team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_l1_p3 on team_l1 and team_p3",
      "seated int_l1_p2 on team_l1 and team_p2",
    ],
  },
  "lanes over it go down with the teams under their ends": {
    from: drawn(
      { l1: [220, 150, 1090, 96], l2: L2, p: [880, 300, 200, 110], s: [1140, 300, 170, 150] },
      {
        l2: ["x-as-a-service", 520, 261],
        p: ["x-as-a-service", 980, 273],
        s: ["x-as-a-service", 1225, 273],
      },
    ),
    ops: [add("l3"), work("l1", "l3")],
    teams: {
      l1: [220, 276, 1090, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 600, 96],
      p: [880, 426, 200, 110],
      s: [1140, 426, 170, 150],
    },
    reads: "p > l1, l1 - l3, l2 > l1, s > l1",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "placed team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved team_l2 down with the lanes",
      "moved int_l2 with team_l1 and team_l2",
      "moved int_p with team_l1 and team_p",
      "moved int_s with team_l1 and team_s",
      "seated int_l1_l3 on team_l3 and team_l1",
    ],
  },
  "a new one on hundredths": {
    from: drawn({
      l1: [220.41, 149.58, 240, 96],
      l2: [220.41, 275.66, 240, 90],
      p: [220.41, 419.66, 240, 110],
    }),
    ops: [add("p2"), use("p2", "l1")],
    teams: {
      l1: [220.41, 149.58, 499.59, 96],
      p2: [520, 299, 200, 110],
    },
    reads: "p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "one further right serves the lane below as well": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 276, 830, 96],
        p: [1110, 300, 380, 130],
        s: [880, 426, 170, 150],
      },
      { p: ["x-as-a-service", 1300, 273], s: ["x-as-a-service", 965, 399] },
    ),
    ops: [use("p", "l2")],
    teams: {
      l2: [220, 276, 1270, 96],
      p: [1110, 426, 380, 130],
    },
    reads: "p > l1 l2, s > l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 through int_p, the one triangle of its stack",
      "moved team_p under team_l2",
      "widened team_l2 over team_p",
    ],
  },
  "a subsystem comes to the same lane, left of it": {
    from: drawn({
      l1: L1,
      l2: L2,
      p: [220, 426, 600, 110],
      p2: [220, 590, 380, 130],
      s: [880, 249, 170, 150],
    }),
    ops: [use("s", "l2"), use("p2", "l2")],
    teams: {
      l2: [220, 276, 1270, 96],
      p2: [1110, 426, 380, 130],
      s: [880, 426, 170, 150],
    },
    reads: "p2 > l2, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "moved team_s under team_l2",
      "moved team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "seated int_s_l2 on team_l2 and team_s",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a new one for the lane right above those of another": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 1040, 96],
        l3: [220, 402, 1040, 96],
        p: [220, 552, 600, 110],
        p2: [880, 552, 380, 130],
      },
      { p2: ["x-as-a-service", 1070, 525] },
    ),
    ops: [add("p3"), use("p3", "l1")],
    teams: {
      l1: [220, 150, 1300, 96],
      l2: [220, 336, 1040, 96],
      l3: [220, 462, 1040, 96],
      p: [220, 612, 600, 110],
      p2: [880, 612, 380, 130],
      p3: [1320, 300, 200, 110],
    },
    reads: "p2 > l2 l3, p3 > l1",
    lines: [
      "x-as-a-service interaction int_p3_l1: team_p3 provides to team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p down with the lanes",
      "placed team_p3 under team_l1",
      "widened team_l1 over team_p3",
      "moved int_p2 with team_l3 and team_p2",
      "seated int_p3_l1 on team_l1 and team_p3",
    ],
  },
  "one that stands right of all lanes comes under its own": {
    from: drawn({ l1: L1, p: [1060, 133, 380, 130], p2: [220, 300, 380, 130] }),
    ops: [use("p", "l1")],
    teams: {
      l1: [220, 150, 1040, 96],
      p: [880, 300, 380, 130],
    },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p under team_l1",
      "widened team_l1 over team_p",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "the lanes are not in the order of their ids": {
    from: drawn(
      { l1: L1, l3: [220, 276, 860, 96], l2: [220, 402, 860, 96], p: P, p2: [880, 552, 200, 110] },
      { p: SERVES, p2: ["x-as-a-service", 980, 525] },
    ),
    ops: [add("s"), use("s", "l2")],
    teams: {
      l2: [220, 402, 1090, 96],
      s: [1140, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l2 l3, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "one of two that share the width gets a new lane, and a team beside the others makes room": {
    from: drawn(
      {
        l1: [220, 150, 400, 96],
        l2: [220, 291, 400, 96],
        l3: [220, 432, 630, 96],
        l4: [220, 558, 400, 96],
        p: [220, 708, 200, 110],
        p2: [450, 708, 200, 110],
        e: [680, 150, 120, 237],
      },
      {
        e: ["facilitating", 650, 198],
        e2: ["facilitating", 650, 339],
        p2: ["x-as-a-service", 535, 681],
      },
    ),
    ops: [add("l5"), use("p", "l5")],
    teams: {
      e: [940, 150, 120, 237],
      l1: [220, 150, 660, 96],
      l2: [220, 291, 660, 96],
      l3: [220, 432, 660, 96],
      l4: [220, 558, 660, 96],
      l5: [220, 744, 400, 96],
      p: [220, 894, 200, 110],
      p2: [680, 708, 200, 110],
    },
    reads: "p > l5, p2 > l1 l2 l3 l4, e ~ l1, e ~ l2",
    lines: [
      "x-as-a-service interaction int_p_l5: team_p provides to team_l5",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l4",
      "widened team_l4 over team_p2",
      "widened team_l3 over team_p2",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_p2",
      "moved team_e right with the lanes",
      "re-seated int_e on team_l1 and team_e",
      "re-seated int_e2 on team_l2 and team_e",
      "re-seated int_p2 on team_l4 and team_p2",
      "seated int_p_l5 on team_l5 and team_p",
    ],
  },
  "each of two idle ones gets a lane, the upper one the lower lane": {
    from: drawn({
      l1: L1,
      l2: [220, 336, 600, 96],
      p: [220, 612, 600, 110],
      p2: [220, 776, 380, 130],
    }),
    ops: [use("p2", "l2"), use("p", "l1")],
    teams: {
      l1: [220, 336, 600, 96],
      l2: [220, 150, 1040, 96],
      p: [220, 486, 600, 110],
      p2: [880, 300, 380, 130],
    },
    reads: "p > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "widened team_l2 over team_p2",
      "moved team_l1 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 under team_l2",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "an idle one below gets no lane where a new one comes over it": {
    from: drawn(
      {
        l1: [220, 150, 1090, 96],
        l2: [220, 402, 600, 96],
        p: [880, 300, 200, 110],
        p2: [220, 736, 380, 130],
      },
      { p: ["x-as-a-service", 980, 273] },
    ),
    ops: [add("l3")],
    teams: {
      l3: [220, 528, 600, 96],
      p2: [220, 862, 380, 130],
    },
    reads: "p > l1",
    lines: ["placed team_l3 below team_l2", "moved team_p2 down with the lanes"],
  },
  "one of two that share the width gets one lane of the other, and a note goes along": {
    from: withNote(
      drawn(
        { l1: L1, l2: [220, 460, 600, 96], p: [220, 610, 285, 110], p2: [535, 610, 285, 130] },
        { p2: ["x-as-a-service", 678, 583] },
      ),
      [634, 646],
    ),
    ops: [use("p", "l1")],
    teams: {
      l1: [220, 336, 600, 96],
      l2: [220, 150, 945, 96],
      p: [220, 486, 285, 110],
      p2: [880, 300, 285, 130],
    },
    reads: "p > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "widened team_l2 over team_p2",
      "moved team_l1 down with the lanes",
      "moved team_p up with the lanes",
      "moved ann_n up with the lanes",
      "moved team_p2 under team_l2",
      "re-seated int_p2 on team_l2 and team_p2",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a lane that works with the one over it reaches over it as well, where another ends far before": {
    from: drawn(
      {
        l1: [220, 150, 89, 96],
        l2: [220, 382, 335, 119],
        l3: [202, 531, 161, 96],
        p: [220, 681, 105, 110],
        p2: [355, 681, 105, 110],
      },
      { p2: ["x-as-a-service", 400, 654] },
    ),
    ops: [work("l3", "l2")],
    teams: {
      l3: [202, 531, 258, 96],
    },
    reads: "p2 > l2 l3, l2 - l3",
    lines: [
      "collaboration interaction int_l3_l2: between team_l3 and team_l2",
      "widened team_l3 over team_p2",
      "seated int_l3_l2 on team_l2 and team_l3",
    ],
  },
  "one of two that share the width gets a new lane, and a subsystem under the end of another makes room":
    {
      from: drawn(
        {
          l1: [220, 150, 400, 96],
          l2: [220, 276, 630, 96],
          l3: [220, 402, 400, 96],
          p: [220, 552, 200, 110],
          p2: [450, 552, 200, 110],
          s: [680, 426, 170, 150],
        },
        { p2: ["x-as-a-service", 535, 525], s: ["x-as-a-service", 765, 399] },
      ),
      ops: [add("l4"), use("p", "l4")],
      teams: {
        l1: [220, 150, 660, 96],
        l2: [220, 276, 890, 96],
        l3: [220, 402, 660, 96],
        l4: [220, 588, 400, 96],
        p: [220, 738, 200, 110],
        p2: [680, 552, 200, 110],
        s: [940, 426, 170, 150],
      },
      reads: "p > l4, p2 > l1 l2 l3, s > l2",
      lines: [
        "x-as-a-service interaction int_p_l4: team_p provides to team_l4",
        "placed team_l4 below team_l3",
        "moved team_p down with the lanes",
        "moved team_p2 under team_l3",
        "widened team_l3 over team_p2",
        "moved team_s right under team_l2",
        "widened team_l2 over team_s",
        "widened team_l1 over team_p2",
        "re-seated int_p2 on team_l3 and team_p2",
        "re-seated int_s on team_l2 and team_s",
        "seated int_p_l4 on team_l4 and team_p",
      ],
    },
});

refusalTests({
  "one that serves its lane, though another lies below the lane, comes to work with it": {
    from: drawn(
      { l1: L1, l2: [220, 276, 1040, 96], p: [880, 426, 380, 130] },
      { a: ["x-as-a-service", 520, 771], p: ["x-as-a-service", 1070, 399] },
    ),
    ops: [work("l2", "p")],
    message:
      'op 0 (connect): team_l2 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"remove","ids":["int_p"]} before this connect: team_p no longer serves team_l2 then',
  },
  "an idle platform further below gets the lane over it, and the first one another": {
    from: drawn({
      l1: L1,
      l2: [220, 530, 600, 96],
      p: [220, 300, 600, 110],
      p2: [220, 680, 380, 130],
    }),
    ops: [use("p", "l2"), work("l1", "p")],
    message:
      "op 1 (connect): no place next to team_p for team_l1: another lane stands over it, and below it none goes, as it stands right of team_p2; leave this connect out",
  },
  "a lane between keeps the two apart, as it works with both": {
    from: drawn(
      { l1: [220, 150, 1040, 96], l2: L2, l3: L3, p: [880, 300, 380, 130] },
      {
        l2: ["x-as-a-service", 520, 261],
        l3: ["x-as-a-service", 520, 387],
        p: ["x-as-a-service", 1070, 273],
      },
    ),
    ops: [use("p", "l3")],
    message:
      "op 0 (connect): no place for team_p under team_l1 and team_l3, which would not stand one right below the other; leave this connect out",
  },
  "the first works with the lowest lane, another is to serve that and the uppermost": {
    from: drawn({ ...LANES, p: P, p2: [220, 716, 380, 130] }, { p: ["collaboration", 520, 525] }),
    ops: [use("p2", "l3"), use("p2", "l1")],
    message:
      "the lanes that this batch asks for would part int_p from team_l3 and team_p; remove int_p first",
  },
  "a lane below it has lanes over it that work with each other": {
    from: drawn(
      { l1: [220, 150, 860, 96], l2: L2, l3: L3, p: [880, 300, 200, 110] },
      { p: ["collaboration", 980, 273], l2: ["facilitating", 520, 387] },
    ),
    ops: [use("l1", "l2"), work("l3", "p")],
    message:
      "op 1 (connect): no place next to team_p for team_l3: another lane stands over it, and below it none goes, as it stands right of the others; leave this connect out",
  },
  "one that serves a subsystem is to serve a lane further right": {
    from: drawn(
      {
        s: [220, 588, 240, 96],
        l1: [760, 276, 240, 96],
        l2: [760, 462, 68, 96],
        p: [220, 738, 240, 110],
        p2: [760, 738, 105, 110],
      },
      { s: ["x-as-a-service", 340, 711] },
    ),
    ops: [use("p", "l1")],
    message:
      "the lanes that this batch asks for would part int_s from team_s and team_p; remove int_s first",
  },
  "a lane on two that share the width works with one that serves it": {
    from: drawn(
      {
        l1: [220, 150, 240, 96],
        l2: [220, 276, 161, 96],
        p: [220, 426, 105, 110],
        p2: [355, 426, 105, 110],
      },
      { p: ["x-as-a-service", 280, 399], p2: ["x-as-a-service", 400, 399] },
    ),
    ops: [work("p", "l1")],
    message:
      'op 0 (connect): team_l1 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"move","ids":["team_l1"],"below":"team_p"} before this connect: team_p no longer serves team_l1 then',
  },
  "a lane between works with one beside it that helps it": {
    from: drawn(
      { l1: [220, 150, 860, 96], l2: L2, l3: L3, l4: [220, 528, 600, 96], p: [880, 300, 200, 110] },
      { p: ["collaboration", 980, 273], l3: ["facilitating", 520, 387] },
    ),
    ops: [use("l1", "l2"), work("l4", "p")],
    message:
      "op 1 (connect): no place next to team_p for team_l4: another lane stands over it, and below it none goes, as it stands right of the others; leave this connect out",
  },
});

batchTests({
  "one of two that share the width gets a new lane, and a team beside one of the others goes with its end":
    {
      from: drawn(
        {
          l1: [220, 150, 400, 96],
          l2: [220, 291, 400, 96],
          l3: [220, 432, 630, 96],
          l4: [220, 558, 400, 96],
          p: [220, 708, 200, 110],
          p2: [450, 708, 200, 110],
          e: [680, 138, 120, 120],
        },
        { e: ["facilitating", 650, 198], p2: ["x-as-a-service", 535, 681] },
      ),
      ops: [add("l5"), use("p", "l5")],
      teams: {
        e: [940, 138, 120, 120],
        l1: [220, 150, 660, 96],
        l2: [220, 291, 660, 96],
        l3: [220, 432, 660, 96],
        l4: [220, 558, 660, 96],
        l5: [220, 744, 400, 96],
        p: [220, 894, 200, 110],
        p2: [680, 708, 200, 110],
      },
      reads: "p > l5, p2 > l1 l2 l3 l4, e ~ l1",
      lines: [
        "x-as-a-service interaction int_p_l5: team_p provides to team_l5",
        "placed team_l5 below team_l4",
        "moved team_p down with the lanes",
        "moved team_p2 under team_l4",
        "widened team_l4 over team_p2",
        "widened team_l3 over team_p2",
        "widened team_l2 over team_p2",
        "widened team_l1 over team_p2",
        "moved team_e right with the end of team_l1",
        "re-seated int_e on team_l1 and team_e",
        "re-seated int_p2 on team_l4 and team_p2",
        "seated int_p_l5 on team_l5 and team_p",
      ],
    },
});

batchTests({
  "three new ones for two of the lanes": {
    from: drawn(LANES),
    ops: [
      add("p"),
      add("p2"),
      add("p3"),
      use("p", "l1"),
      use("p", "l2"),
      use("p2", "l1"),
      use("p2", "l2"),
      use("p3", "l1"),
      use("p3", "l2"),
    ],
    teams: {
      l1: [220, 336, 1080, 96],
      l2: [220, 462, 1080, 96],
      l3: [220, 150, 600, 96],
      p: [220, 612, 380, 110],
      p2: [660, 612, 380, 110],
      p3: [1100, 612, 200, 110],
    },
    reads: "p > l1 l2, p2 > l1 l2, p3 > l1 l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p3_l2: team_p3 provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "team_p3 serves team_l1 through int_p3_l2, the one triangle of its stack",
      "moved team_l3 up with the lanes",
      "widened team_l1 over team_p3",
      "widened team_l2 over team_p3",
      "placed team_p under team_l2",
      "placed team_p2 under team_l2",
      "placed team_p3 under team_l2",
      "team_p serves team_l1 and team_l2 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "team_p2 serves team_l1 and team_l2 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "team_p3 serves team_l1 and team_l2 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l2 on team_l2 and team_p",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p3_l2 on team_l2 and team_p3",
    ],
  },
  "an idle one further below gets a lane that a move takes above another": {
    from: drawn({ ...LANES, p: P, p2: [220, 716, 600, 110] }),
    ops: [move(["l1"], "above", "l3"), use("p2", "l1")],
    teams: {
      l1: [220, 276, 860, 96],
      l2: [220, 150, 600, 96],
      p2: [880, 426, 200, 110],
    },
    reads: "p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "moved team_l2 up with the lanes",
      "widened team_l1 over team_p2",
      "moved team_p2 under team_l1",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "an idle one further below gets a lane, and a move takes another over it": {
    from: drawn({ ...LANES, p: P, p2: [220, 716, 600, 110] }, { p: SERVES }),
    ops: [move(["l1"], "above", "p2"), use("p2", "l2")],
    teams: { l1: [220, 276, 860, 96], l2: [220, 150, 860, 96], p2: [880, 426, 200, 110] },
    reads: "p > l1 l2 l3, p2 > l1 l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p2 serves team_l1 now",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_p2",
      "moved team_p2 under team_l1",
      "seated int_p2_l2 on team_l1 and team_p2",
    ],
  },
  "one of two that share the width goes": {
    from: drawn(
      { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
      { p: ["x-as-a-service", 362, 525], p2: ["x-as-a-service", 678, 525] },
    ),
    ops: [remove("team_p2")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [],
  },
});

refusalTests({
  "of two that share the width the second serves the lane": {
    from: drawn(
      { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
      { p2: ["x-as-a-service", 678, 525] },
    ),
    ops: [
      add("l4", { above: "team_l1" }),
      add("p3"),
      use("p3", "l4"),
      use("p3", "l1"),
      remove("int_p2"),
      use("p2", "l1"),
    ],
    message:
      "op 3 (connect): no place for team_p3 under team_l4 and team_l1: team_p2 serves team_l1 and not team_l4, so a gap parts them; connect team_p2 to team_l4 too, or leave this connect out",
  },
});

batchTests({
  "a grouping of two teams stands where the lane is to reach over it": {
    from: drawn({ ...LANES, p: P, e: [890, 602, 60, 60], s9: [850, 522, 230, 205] }, { p: SERVES }),
    ops: [add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 402, 1120, 96],
      p2: [1140, 552, 200, 110],
    },
    reads: "p > l1 l2 l3, p2 > l3, e in s9",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
});

batchTests({
  "lanes that work with each other start at different places": {
    from: drawn(
      { l1: [211, 150, 600, 96], l2: [220, 276, 711, 96], p: [220, 426, 600, 110] },
      { l1: ["facilitating", 516, 261], p: ["x-as-a-service", 520, 399] },
    ),
    ops: [add("p2"), use("p2", "l1")],
    teams: {
      l1: [211, 150, 971, 96],
      p2: [982, 300, 200, 110],
    },
    reads: "p > l1 l2, p2 > l1, l1 ~ l2",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
});

refusalTests({
  "lanes that serve others leave it no place under those": {
    from: drawn(
      {
        l1: [220, 402, 1040, 96],
        l2: [220, 150, 600, 96],
        l3: [220, 276, 1040, 96],
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
        p2: [880, 552, 380, 130],
      },
      { p2: ["x-as-a-service", 1070, 525] },
    ),
    ops: [use("l2", "l3"), use("l4", "l1")],
    message:
      "no place for team_p2 under team_l3 and team_l1, which would not stand one right below the other; a person places it in the Team Topology modeler",
  },
});

batchTests({
  "one that a subsystem keeps further out stays there where it gets the lane below too": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: L2,
        l3: L3,
        p: P,
        p2: [1110, 300, 380, 130],
        s: [880, 300, 170, 150],
      },
      { p2: ["x-as-a-service", 1300, 273], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [use("p2", "l3")],
    teams: {
      l1: [220, 150, 1500, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 276, 1270, 96],
      p2: [1110, 426, 380, 130],
      s: [1550, 300, 170, 150],
    },
    reads: "p2 > l1 l3, s > l1",
    lines: [
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p2 serves team_l3 through int_p2, the one triangle of its stack",
      "widened team_l3 over team_p2",
      "moved team_l2 down with the lanes",
      "moved team_p2 under team_l3",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l1 and team_s",
    ],
  },
});

/** a further platform for the lower of two lanes */
const FURTHER = drawn(
  { l1: L1, l2: [220, 276, 860, 96], p: [220, 426, 600, 110], p2: [880, 426, 200, 110] },
  { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 399] },
);
batchTests({
  "a team for the lane right over that of a further platform: the two lanes change places": {
    from: FURTHER,
    ops: [add("s"), use("s", "l1")],
    teams: {
      l1: [220, 276, 830, 96],
      l2: [220, 150, 1090, 96],
      p2: [1110, 300, 200, 110],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2, p2 > l2, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "widened team_l2 over team_p2",
      "moved team_p2 right under team_l2",
      "widened team_l1 over team_s",
      "placed team_s under team_l1",
      "re-seated int_p2 on team_l2 and team_p2",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and so where both are new": {
    from: drawn({ l1: L1, l2: L2, p: [220, 426, 600, 110] }, { p: ["x-as-a-service", 520, 399] }),
    ops: [add("p2"), use("p2", "l2"), add("s"), use("s", "l1")],
    teams: {
      l1: [220, 276, 830, 96],
      l2: [220, 150, 1090, 96],
      p2: [1110, 300, 200, 110],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2, p2 > l2, s > l1",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "widened team_l2 over team_p2",
      "widened team_l1 over team_s",
      "placed team_s under team_l1",
      "placed team_p2 under team_l2",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and so where a further platform comes for the lower one": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [220, 590, 380, 130],
        s: [880, 300, 170, 150],
      },
      { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [use("p2", "l2")],
    teams: {
      l1: [220, 276, 830, 96],
      l2: [220, 150, 1270, 96],
      p2: [1110, 300, 380, 130],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2, p2 > l2, s > l1",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "widened team_l2 over team_p2",
      "moved team_l1 down with the lanes",
      "moved team_s down with the lanes",
      "moved team_p2 under team_l2",
      "moved int_s with team_l1 and team_s",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "but for one that works with another lane, which has to be the lowest": {
    from: drawn(
      { ...LANES, l3: [220, 402, 860, 96], p: P, p2: [880, 552, 200, 110] },
      { l: ["collaboration", 520, 387], p: SERVES, p2: ["x-as-a-service", 980, 525] },
    ),
    ops: [add("s"), use("s", "l2"), work("s", "l1")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 276, 830, 96],
      l3: [220, 150, 1090, 96],
      p2: [1110, 300, 200, 110],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l3, l1 - s, l2 - l3, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "re-seated int_l on team_l3 and team_l2",
      "widened team_l3 over team_p2",
      "moved team_p2 right under team_l3",
      "moved team_l1 down with the lanes",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "re-seated int_p2 on team_l3 and team_p2",
      "seated int_s_l2 on team_l2 and team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one that only works with a lane has none change places with that": {
    from: drawn(
      { l1: [220, 150, 830, 96], l2: L2, l3: L3, p: [220, 552, 830, 110], s: [880, 300, 170, 198] },
      { p: SERVES, s: ["x-as-a-service", 965, 273], s2: ["x-as-a-service", 965, 525] },
    ),
    ops: [add("p2"), work("p2", "l2")],
    teams: {
      l1: [220, 150, 1090, 96],
      l2: [220, 276, 860, 96],
      p: [220, 552, 1090, 110],
      p2: [880, 426, 200, 110],
      s: [1140, 300, 170, 198],
    },
    reads: "p > l1 l2 l3 s, l2 - p2, s > l1",
    lines: [
      "collaboration interaction int_p2_l2: between team_p2 and team_l2",
      "placed team_p2 under team_l2",
      "widened team_l2 over team_p2",
      "moved team_s right under team_l1",
      "widened team_l1 over team_s",
      "widened team_p under team_s",
      "re-seated int_s on team_l1 and team_s",
      "re-seated int_s2 on team_s and team_p",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "nor does a lane that only another further platform stands under": {
    from: drawn(
      {
        l1: [220, 150, 1090, 96],
        l2: [220, 276, 1350, 96],
        l3: L3,
        p: P,
        p2: [1110, 426, 200, 110],
        p3: [1370, 426, 200, 110],
      },
      { p: SERVES, p2: ["x-as-a-service", 1210, 399], p3: ["x-as-a-service", 1470, 399] },
    ),
    ops: [add("e"), help("e", "l1")],
    teams: { e: [40, 138, 120, 120] },
    reads: "p > l1 l2 l3, p2 > l1 l2, p3 > l2, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_e left of team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "nor where the subsystem works with the lane over it": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        l3: [220, 402, 860, 96],
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
        p2: [880, 552, 200, 110],
        s: [880, 123, 170, 150],
        e: [40, 276, 120, 222],
      },
      {
        p: ["x-as-a-service", 520, 651],
        p2: ["x-as-a-service", 980, 525],
        s: ["collaboration", 850, 198],
        e: ["facilitating", 190, 324],
        e2: ["facilitating", 190, 450],
      },
    ),
    ops: [use("s", "l2")],
    teams: {
      e: [40, 150, 120, 222],
      l1: [220, 402, 600, 96],
      l2: [220, 276, 830, 96],
      l3: [220, 150, 1090, 96],
      p2: [1110, 300, 200, 110],
      s: [880, 426, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, p2 > l3, e ~ l2, e ~ l3, l1 - s, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "widened team_l3 over team_p2",
      "moved team_p2 right under team_l3",
      "moved team_l1 down with the lanes",
      "moved team_s under team_l2",
      "widened team_l2 over team_s",
      "moved team_e up with the lanes",
      "team_e also stands beside team_p2, which it does not work with",
      "re-seated int_e2 on team_e and team_l3",
      "re-seated int_p2 on team_l3 and team_p2",
      "re-seated int_s on team_l1 and team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
});

refusalTests({
  "a second further platform for the lane right over that of the first": {
    from: FURTHER,
    ops: [add("p3"), use("p3", "l1")],
    message:
      "team_p2 would serve team_l1 too, as a platform serves every lane of the stack over it; connect team_p2 to team_l1 too",
  },
});
