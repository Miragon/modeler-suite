/**
 * The teams under the end of a lane in a batch (src/engine/lane-unders.ts): each stands past
 * the end of the other lanes and gives way to what a lane below it needs there; the lane ends
 * over the last of them, or with the others again.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batchTests,
  move,
  refusalTests,
  remove,
  retype,
  set,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, teamsAt } from "./lane-fixtures.js";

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
  "a team between a lane and the platform comes closer to that before it gets too low": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 459, 830, 110], s: [880, 300, 170, 100] },
      { s: ["x-as-a-service", 965, 273], p_s: ["x-as-a-service", 965, 429.5, [88, 83]] },
    ),
    ops: [add("l2")],
    teams: { l2: [220, 306, 600, 96], p: [220, 456, 830, 110] },
    reads: "p > s, s > l1",
    lines: [
      "re-seated int_p_s on team_s and team_p, as high as the gap between them needs",
      "placed team_l2 below team_l1",
      "moved team_p up with the lanes",
    ],
  },
  "a team beside the lane comes back with its end though the platform under that stays": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 380, 130],
        s: [1320, 249, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 399],
        p2: ["x-as-a-service", 1070, 399],
        s: ["collaboration", 1290, 324],
      },
    ),
    ops: [remove("int_p2")],
    teams: { l2: [220, 276, 600, 96], s: [880, 249, 170, 150] },
    reads: "p > l1 l2, l2 - s",
    lines: [
      "team_p2 no longer serves team_l2, stacked over it before",
      "narrowed team_l2, as team_p2 no longer stands under its end",
      "moved team_s left with the end of team_l2",
      "re-seated int_s on team_l2 and team_s",
    ],
  },
  "a lane keeps its end for a team beside it that works with what is still under that": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        l2: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        p2: [880, 300, 380, 130],
        s: [1320, 150, 170, 280],
      },
      {
        l1_s: ["collaboration", 1290, 198],
        p2_l1: ["x-as-a-service", 1070, 273],
        p2_s: ["collaboration", 1290, 365],
      },
    ),
    ops: [remove("int_p2_l1")],
    teams: {},
    reads: "l1 - s, p2 - s",
    lines: ["team_p2 no longer serves team_l1, stacked over it before"],
  },
  "a lane keeps its end for a further platform beside that": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 276, 830, 96],
        p: [220, 426, 600, 110],
        p2: [1110, 300, 380, 130],
        s: [880, 426, 170, 150],
      },
      {
        l1_p2: ["collaboration", 1300, 273],
        l2_p2: ["collaboration", 1080, 336],
        s_l2: ["x-as-a-service", 965, 399],
      },
    ),
    ops: [remove("team_s")],
    teams: {},
    reads: "l1 - p2, l2 - p2",
    lines: [],
  },
  "one comes before a further platform with a subsystem over its end, which keeps that": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [880, 300, 610, 130],
        s: [1320, 123, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 399],
        p2_l1: ["x-as-a-service", 1070, 273],
        p2_s: ["x-as-a-service", 1405, 287],
      },
    ),
    ops: [add("s2"), use("s2", "l2")],
    teams: {
      l1: [220, 150, 1270, 96],
      l2: [220, 276, 830, 96],
      p2: [1110, 300, 610, 130],
      s2: [880, 426, 170, 150],
      s: [1550, 123, 170, 150],
    },
    reads: "p > l1 l2, p2 > l1 s, s2 > l2",
    lines: [
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "moved team_p2 right under team_l1",
      "widened team_l1 over team_p2",
      "moved team_s right with the lanes",
      "re-seated int_p2_l1 on team_l1 and team_p2",
      "moved int_p2_s with team_s and team_p2",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "one whose service is connected anew leaves the end of its lane where a person drew it": {
    from: drawn(
      { l1: [220, 150, 1000, 96], l2: L2, s: [880, 300, 170, 150] },
      { s: ["x-as-a-service", 965, 273] },
    ),
    ops: [remove("int_s"), use("s", "l1")],
    teams: {},
    reads: "s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one that works with the lane below too stands right at the end of that, the one there moves right":
    {
      from: drawn(
        { l1: L1, l2: [220, 276, 830, 96], l3: L3, p: P, s: [880, 426, 170, 102] },
        { p: SERVES, s: ["x-as-a-service", 965, 399] },
      ),
      ops: [add("s2"), use("s2", "l2"), work("s2", "l3")],
      teams: { l2: [220, 276, 1060, 96], s2: [880, 426, 170, 150], s: [1110, 426, 170, 102] },
      reads: "p > l1 l2 l3, l3 - s2, s > l2, s2 > l2",
      lines: [
        "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
        "collaboration interaction int_s2_l3: between team_s2 and team_l3",
        "placed team_s2 under team_l2",
        "moved team_s right under team_l2",
        "widened team_l2 over team_s",
        "re-seated int_s on team_l2 and team_s",
        "seated int_s2_l2 on team_l2 and team_s2",
        "seated int_s2_l3 on team_l3 and team_s2",
      ],
    },
  "one that works with the lane below too goes left with the end of that": {
    from: drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: [220, 276, 830, 96],
        s: [880, 426, 170, 150],
        s2: [1110, 300, 170, 150],
      },
      {
        a: ["x-as-a-service", 965, 399],
        b: ["x-as-a-service", 1195, 273],
        c: ["collaboration", 1080, 336],
      },
    ),
    ops: [remove("team_s")],
    teams: { l1: [220, 150, 830, 96], l2: [220, 276, 600, 96], s2: [880, 300, 170, 150] },
    reads: "l2 - s2, s2 > l1",
    lines: [
      "narrowed team_l2, as team_s no longer stands under its end",
      "moved team_s2 left under team_l1",
      "narrowed team_l1 to the end of team_s2",
      "re-seated int_b on team_l1 and team_s2",
      "re-seated int_c on team_l2 and team_s2",
    ],
  },
  "a new one for two lanes, whose upper one has another under it that reaches down to the platform":
    {
      from: drawn(
        {
          l2: [220, 306, 600, 96],
          l1: [220, 150, 830, 96],
          p: [220, 456, 830, 110],
          s2: [880, 300, 170, 102],
        },
        { i2: ["x-as-a-service", 965, 429], i3: ["x-as-a-service", 965, 273] },
      ),
      ops: [add("s3"), work("l1", "s3"), use("s3", "l2")],
      teams: {
        l1: [220, 276, 830, 96],
        l2: [220, 150, 1060, 96],
        p: [220, 580, 830, 110],
        s2: [880, 426, 170, 100],
        s3: [1110, 300, 170, 150],
      },
      reads: "p > s2, l1 - s3, s2 > l1, s3 > l2",
      lines: [
        "collaboration interaction int_l1_s3: between team_l1 and team_s3",
        "x-as-a-service interaction int_s3_l2: team_s3 provides to team_l2",
        "widened team_l2 over team_s3",
        "moved team_l1 down with the lanes",
        "resized team_s2 to the room over team_p",
        "moved team_p down with the lanes",
        "placed team_s3 under team_l2",
        "re-seated int_i2 on team_s2 and team_p",
        "moved int_i3 with team_l1 and team_s2",
        "seated int_l1_s3 on team_l1 and team_s3",
        "seated int_s3_l2 on team_l2 and team_s3",
      ],
    },
  "a further platform with a team over its end does not grow past the one before that": {
    from: drawn(
      {
        l1: [220, 150, 860, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [880, 300, 660, 110],
        s: [1140, 123, 170, 150],
        s2: [1370, 123, 170, 150],
      },
      {
        a: ["x-as-a-service", 980, 273],
        b: ["x-as-a-service", 520, 399],
        c: ["collaboration", 1110, 198],
        d: ["x-as-a-service", 1455, 287],
      },
    ),
    ops: [remove("team_l2")],
    teams: { p: [220, 300, 600, 110] },
    reads: "p > l1, p2 > l1 s2, l1 - s",
    lines: [
      "re-seated int_b on team_l1, the lowest lane over team_p now",
      "moved team_p up with the lanes",
    ],
  },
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
  "the lane ends as the others do once the one that collaborates stands beside it": {
    from: TWO,
    ops: [set("int_s", "collaboration"), remove("team_s2")],
    teams: {
      l2: [220, 276, 600, 96],
      s: [880, 249, 170, 150],
    },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "narrowed team_l2, as team_s no longer stands under its end",
      "moved team_s right of team_l2",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "it stays below the lane where others stand on both sides of that": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        p: [220, 300, 600, 110],
        s: [880, 300, 170, 150],
        s2: [1110, 123, 170, 150],
        e: [40, 138, 120, 120],
      },
      {
        s: ["x-as-a-service", 965, 273],
        w: ["collaboration", 1080, 198],
        e: ["facilitating", 190, 198],
      },
    ),
    ops: [set("int_s", "collaboration")],
    teams: {},
    reads: "e ~ l1, l1 - s (78), l1 - s2",
    lines: ["collaboration interaction int_s: mode x-as-a-service -> collaboration"],
  },
  "a platform made another team that worked as a row stays below its lane": {
    from: drawn({ l1: L1, l2: L2, p: [220, 426, 600, 110] }, { p: ["x-as-a-service", 520, 399] }),
    ops: [retype("p", "enabling"), set("int_p", "facilitating")],
    teams: {},
    reads: "l2 ~ p (78)",
    lines: [
      "team team_p: platform -> enabling",
      "facilitating interaction int_p: mode x-as-a-service -> facilitating",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
    ],
  },
  "one between the lowest lane and the platform that was a lane is as low as that": {
    from: drawn(
      {
        l1: [220, 150, 600, 106],
        l2: [220, 306, 600, 96],
        l3: [220, 432, 600, 96],
        e: [220, 588, 600, 96],
        p: [220, 738, 600, 110],
      },
      { p: ["x-as-a-service", 520, 711], e: ["x-as-a-service", 520, 554] },
    ),
    ops: [move(["l1"], "above", "l3")],
    teams: {
      e: [220, 568, 600, 96],
      l1: [220, 276, 600, 106],
      l2: [220, 150, 600, 96],
      l3: [220, 412, 600, 96],
      p: [220, 718, 600, 110],
    },
    reads: "p > e, e > l3",
    lines: [
      "moved team_l2 up with the lanes",
      "moved team_l1 above team_l3",
      "moved team_l3 up with the lanes",
      "moved team_e up with the lanes",
      "moved team_p up with the lanes",
      "moved int_e with team_l3 and team_e",
      "moved int_p with team_e and team_p",
    ],
  },
  "a lane between the team and its platform goes, and the team reaches down to that": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 402, 830, 96], s: [880, 552, 170, 100], p: [220, 706, 830, 110] },
      { s: ["x-as-a-service", 965, 525], p: ["x-as-a-service", 965, 679] },
    ),
    ops: [use("p", "l1")],
    teams: {
      l1: [220, 462, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 830, 96],
      p: [220, 612, 830, 110],
      s: [880, 426, 170, 132],
    },
    reads: "p > l1 s, s > l3",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "resized team_s to the room over team_p",
      "moved team_l1 down with the lanes",
      "moved team_p up with the lanes",
      "team_p serves team_l1 only; team_l2 and team_l3 stand above the gap, connect them too if the platform serves them",
      "re-seated int_p on team_s and team_p",
      "moved int_s with team_l3 and team_s",
      "seated int_p_l1 on team_l1 and team_p",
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

refusalTests({
  "a platform that works with the lane is too far below for that with a team between them": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: [220, 306, 600, 96],
        s: [880, 300, 170, 102],
        p: [220, 456, 830, 110],
      },
      { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 965, 429] },
    ),
    ops: [work("p", "l1")],
    message:
      "op 0 (connect): team_p and team_l1 do not face each other: their gap is wider than the interaction; leave this connect out",
  },
  "a platform that ends before a team under a lane does not reach it": {
    from: drawn(
      { l1: [220, 150, 1450, 96], e: [1550, 300, 120, 200], p: [220, 554, 830, 110] },
      { e: ["x-as-a-service", 1610, 273] },
    ),
    ops: [work("p", "e")],
    message: "op 0 (connect): team_p and team_e do not face each other; leave this connect out",
  },
  "one beside a lane, on an enabling team as wide as a platform, serves the lane": {
    from: drawn(
      { l1: [220, 150, 600, 96], e: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { i3: ["x-as-a-service", 965, 287] },
    ),
    ops: [use("s", "l1")],
    message:
      "op 0 (connect): no room for team_s between team_l1, which it serves, and team_e, on which it runs; leave this connect out",
  },
  "a new one between its lane and a second platform that works with nobody else": {
    from: drawn({ l1: L1 }),
    ops: [add("p"), add("p2"), add("s"), use("p2", "s"), use("p", "l1"), use("s", "l1")],
    message: "op 3 (connect): team_p2 and team_s do not face each other; leave this connect out",
  },
  "a platform becomes a subsystem while the one on it goes up to another lane": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l3: [220, 432, 600, 96],
        p: [220, 582, 830, 110],
        s: [880, 426, 170, 102],
      },
      {
        i1: ["x-as-a-service", 520, 555],
        i2: ["x-as-a-service", 965, 555],
        i3: ["x-as-a-service", 965, 399],
      },
    ),
    ops: [retype("p", "complicated-subsystem"), work("l1", "s")],
    message:
      "the lanes that this batch asks for would part int_i2 from team_s and team_p; remove int_i2 first",
  },
  "a new one under the last lane works with the first too, which reaches further out": {
    from: drawn(
      {
        l3: [220, 462, 600, 96],
        l1: [220, 150, 780, 96],
        l2: [220, 276, 600, 96],
        p: [220, 612, 600, 110],
      },
      { i5: ["x-as-a-service", 520, 585] },
    ),
    ops: [add("s"), use("s", "l3"), work("l1", "s")],
    message: "op 2 (connect): team_l1 and team_s do not face each other; leave this connect out",
  },
});

batchTests({
  "a lane keeps its width where another one stands left of the platform and reaches under them": {
    from: drawn(
      { l1: L1, l2: [219, 276, 601, 96], p: [220, 426, 600, 110], l3: [-20, 451, 240, 96] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [set("int_p", "collaboration")],
    teams: {},
    reads: "l2 - p (78)",
    lines: [
      "collaboration interaction int_p: mode x-as-a-service -> collaboration",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
    ],
  },
});
