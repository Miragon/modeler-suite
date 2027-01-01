/**
 * What a batch leaves as a person drew it on lanes (src/engine/lane-pairs.ts, stack-drawing.ts,
 * stack-rows.ts, lane-batch.ts): gaps, edges with decimals, interactions, triangles and notes.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { MODE_SIZE, parsed } from "./engine-team-topology-fixtures.js";
import {
  add,
  batch,
  batchTests,
  help,
  move,
  refusalTests,
  remove,
  retype,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, withNote } from "./lane-fixtures.js";

batchTests({
  "one on another lane ends on the platform, though a person moved that a little": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 459, 830, 110], s: [880, 300, 170, 100] },
      {
        s: ["x-as-a-service", 965, 273],
        p: ["x-as-a-service", 635, 350, [88, 232]],
        p_s: ["x-as-a-service", 965, 429.5, [88, 83]],
      },
    ),
    ops: [add("l2")],
    teams: { l2: [220, 306, 600, 96], p: [220, 456, 830, 110] },
    reads: "p > l1 l2 s, s > l1",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_p_s on team_s and team_p, as high as the gap between them needs",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p up with the lanes",
    ],
  },
  "the triangle of a platform gets lower on a new lane, as no team lies between the two there": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 454, 830, 110], s: [880, 300, 170, 100] },
      {
        p_l1: ["x-as-a-service", 635, 350, [88, 232]],
        p_s: ["x-as-a-service", 965, 427],
        s_l1: ["x-as-a-service", 965, 273],
      },
    ),
    ops: [add("l2")],
    teams: { l2: [220, 306, 600, 96], p: [220, 456, 830, 110], s: [880, 300, 170, 102] },
    reads: "p > l1 l2 s, s > l1",
    lines: [
      "re-seated int_p_l1 on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "resized team_s to the room over team_p",
      "re-seated int_p_s on team_s and team_p",
    ],
  },
  "one of a platform that goes under the end of its lane goes along, whatever the gap between them was":
    {
      from: drawn(
        {
          l1: [220, 60, 600, 96],
          l2: [220, 246, 600, 96],
          l3: [220, 372, 600, 96],
          p: [220, 528, 285, 110],
          p2: [535, 528, 285, 110],
        },
        { p: ["x-as-a-service", 362, 498], p2: ["x-as-a-service", 678, 498] },
      ),
      ops: [use("p2", "l1")],
      teams: {
        l2: [220, 186, 945, 96],
        l3: [220, 312, 945, 96],
        p2: [535, 468, 285, 110],
        p: [880, 462, 285, 110],
      },
      reads: "p > l2 l3, p2 > l1 l2 l3",
      lines: [
        "team_p2 serves team_l1 through int_p2, the one triangle of its stack",
        "widened team_l2 over team_p",
        "widened team_l3 over team_p",
        "moved team_p2 up with the lanes",
        "moved team_p under team_l3",
        "re-seated int_p on team_l3 and team_p",
        "moved int_p2 with team_l3 and team_p2",
      ],
    },
  "a team over the end of a platform that comes to work with a lane takes its triangle along": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        p: [220, 426, 1060, 110],
        s: [1110, 249, 170, 150],
        s2: [880, 123, 170, 150],
      },
      {
        p: ["x-as-a-service", 520, 399],
        s: ["x-as-a-service", 1195, 413],
        s2: ["collaboration", 850, 198],
      },
    ),
    ops: [work("l2", "s")],
    teams: { s: [880, 274, 170, 100] },
    reads: "p > l1 l2 s, l1 - s2, l2 - s",
    lines: [
      "collaboration interaction int_l2_s: between team_l2 and team_s",
      "re-seated int_s on team_s and team_p",
      "moved team_s right of team_l2",
      "seated int_l2_s on team_l2 and team_s",
    ],
  },
  "the triangle of a platform reaches a lane that has a team between the two now": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: [220, 306, 600, 96],
        p: [220, 456, 830, 110],
        s: [880, 300, 170, 102],
      },
      {
        p: ["x-as-a-service", 520, 429],
        i: ["x-as-a-service", 965, 429],
        s: ["x-as-a-service", 965, 273],
      },
    ),
    ops: [remove("team_l2")],
    teams: { p: [220, 454, 830, 110], s: [880, 300, 170, 100] },
    reads: "p > l1 s, s > l1",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "resized team_s to the room over team_p",
      "re-seated int_i on team_s and team_p",
    ],
  },
  "and so where that lane is moved below the others": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: L2,
        l3: L3,
        p: [220, 552, 830, 110],
        s: [880, 300, 170, 198],
      },
      { p: SERVES, i: ["x-as-a-service", 965, 525], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [move(["l1"], "below", "l3")],
    teams: {
      l1: [220, 402, 830, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      p: [220, 706, 830, 110],
      s: [880, 552, 170, 100],
    },
    reads: "p > l1 l2 l3 s, s > l1",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "resized team_s to the room over team_p",
      "moved team_p down with the lanes",
      "re-seated int_i on team_s and team_p",
      "moved int_s with team_l1 and team_s",
    ],
  },
  "a move to where a lane stands leaves the wider gap over it": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 432, 600, 96], p: [220, 582, 600, 110] },
      { p: ["x-as-a-service", 520, 555] },
    ),
    ops: [move(["l3"], "below", "l2")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [],
  },
  "a new lane by one that works with it, away from the next area": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 432, 600, 96], p: [220, 582, 600, 110] },
      { p: ["x-as-a-service", 520, 555] },
    ),
    ops: [add("l4"), work("l4", "l2")],
    teams: { l3: [220, 558, 600, 96], l4: [220, 402, 600, 96], p: [220, 708, 600, 110] },
    reads: "p > l1 l2 l3 l4, l2 - l4",
    lines: [
      "collaboration interaction int_l4_l2: between team_l4 and team_l2",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l4_l2 on team_l2 and team_l4",
    ],
  },
  "gaps between lanes that no platform serves": {
    from: drawn(
      {
        l1: [220, 0, 600, 96],
        l2: [220, 196, 600, 96],
        l3: [220, 392, 600, 96],
        p: [220, 542, 600, 110],
      },
      { p: ["x-as-a-service", 520, 515] },
    ),
    ops: [add("l4")],
    teams: { l4: [220, 518, 600, 96], p: [220, 668, 600, 110] },
    reads: "p > l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "two areas above the break, where a third lane joins them": {
    from: drawn(
      {
        l1: [220, 0, 600, 96],
        l2: [220, 156, 600, 96],
        l3: [220, 342, 600, 96],
        l4: [220, 468, 600, 96],
        p: [220, 618, 600, 110],
      },
      { p: ["x-as-a-service", 520, 591] },
    ),
    ops: [remove("int_p"), use("p", "l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l4",
    lines: [
      "x-as-a-service interaction int_p_l4: team_p provides to team_l4",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "seated int_p_l4 on team_l4 and team_p",
    ],
  },
  "a break as wide as it was drawn under a lane that works over it": {
    from: drawn(
      { l1: [220, 80, 600, 96], l2: L2, l3: L3, p: P },
      { p: SERVES, w: ["collaboration", 400, 226, [112, 124]] },
    ),
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l2 l3 l4, l1 - l2 (124)",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a new lane takes the decimals of the others": {
    from: drawn(
      {
        l1: [-400.5, 150, 599.5, 96],
        l2: [-400.5, 276, 599.5, 96],
        p: [-400.5, 426, 599.5, 110],
      },
      { p: ["x-as-a-service", -100, 399] },
    ),
    ops: [add("l3")],
    teams: { l3: [-400.5, 402, 599.5, 96], p: [-400.5, 552, 599.5, 110] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
    ],
  },
  "a lane further left with others on one line": {
    from: drawn({ l1: [190, 150, 630, 96], l2: L2, l3: L3, p: P }, { p: SERVES }),
    ops: [add("l4")],
    teams: { l4: [190, 528, 630, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "an interaction over a gap with decimals is as high as whole numbers": {
    from: drawn({
      l1: L1,
      l2: [220, 326.5, 600, 96],
      l3: [220, 452.5, 600, 96],
      p: [220, 602.5, 600, 110],
    }),
    ops: [work("l1", "l2")],
    teams: {},
    reads: "l1 - l2 (105)",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "seated int_l1_l2 on team_l1 and team_l2",
    ],
  },
  "an interaction with a lane that goes elsewhere is as high as its kind": {
    from: drawn({ l1: [220, 180, 600, 96], l2: [220, 306, 600, 96], l3: [220, 432, 600, 96] }),
    ops: [add("l4", { rightOf: "team_l1" }), work("l4", "l1")],
    teams: { l4: [880, 180, 240, 96] },
    reads: "l1 - l4",
    lines: [
      "collaboration interaction int_l4_l1: between team_l4 and team_l1",
      "placed team_l4 right of team_l1",
      "seated int_l4_l1 on team_l1 and team_l4",
    ],
  },
  "a lane goes below the team under the end of the lowest": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 525] },
    ),
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, s > l3",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a platform goes over a note that lies under the lanes": {
    from: withNote(drawn({ l1: L1, l2: L2 }), [300, 440]),
    ops: [add("p"), use("p", "l2")],
    teams: { l2: [220, 336, 600, 96], p: [220, 486, 600, 110] },
    reads: "p > l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "moved team_l2 down with the lanes",
      "placed team_p under team_l2",
      "team_p serves team_l2 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "moved ann_n down, off its overlap with team_p",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "a team whose lanes went stays beside the one that came up, at its own height": {
    from: drawn(
      { ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110], e: [40, 276, 120, 222] },
      {
        p: ["x-as-a-service", 520, 651],
        e1: ["facilitating", 190, 324],
        e2: ["facilitating", 190, 450],
      },
    ),
    ops: [remove("team_l2", "team_l3")],
    teams: {
      e: [40, 276, 120, 120],
      l4: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l4",
    lines: [
      "moved team_l4 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to its own height, as it works with no lane beside it",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "a team beside its lane that a person put there": {
    from: drawn({ ...LANES, p: P, e: [30, 160, 130, 80] }, { p: SERVES }),
    ops: [help("e", "l1")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "a team that worked with nobody serves a lane, as high as it was": {
    from: drawn({ ...LANES, p: P, s: [1200, 276, 170, 150] }, { p: SERVES }),
    ops: [use("s", "l1")],
    teams: { l1: [220, 150, 830, 96], s: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "two teams beside the lanes that work with each other": {
    from: drawn(
      { ...LANES, p: P, s: [880, 249, 170, 150], e: [1110, 249, 120, 150] },
      { p: SERVES, s: ["collaboration", 850, 324], w: ["facilitating", 1080, 324] },
    ),
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
      s: [880, 375, 170, 150],
      e: [1110, 375, 120, 150],
    },
    reads: "p > l1 l2 l3 l4, e ~ s, l2 - s",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved team_e down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
      "moved int_w with team_s and team_e",
    ],
  },
  "a new team above the one beside the next lane is as low as it may be": {
    from: drawn({ ...LANES, p: P }, { p: SERVES }),
    ops: [add("s"), work("s", "l2"), add("s2"), work("s2", "l1")],
    teams: { s: [880, 274, 170, 100], s2: [880, 148, 170, 100] },
    reads: "p > l1 l2 l3, l1 - s2, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "collaboration interaction int_s2_l1: between team_s2 and team_l1",
      "placed team_s right of team_l2",
      "placed team_s2 right of team_l1",
      "seated int_s_l2 on team_l2 and team_s",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "a hint above a lane it helps": {
    from: THREE,
    ops: [add("e", { above: "team_l1" }), help("e", "l1")],
    teams: { e: [460, -104, 120, 200] },
    reads: "p > l1 l2 l3, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_e above team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "a team level with its lane, but out of reach": {
    from: drawn(
      { ...LANES, p: P, s: [1050, 249, 170, 150], s2: [880, 249, 100, 150] },
      { p: SERVES },
    ),
    ops: [work("s", "l2")],
    teams: { s: [880, 249, 170, 150], s2: [1110, 249, 100, 150] },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "moved team_s right of team_l2",
      "moved team_s2 right, out of the way of team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a team that gets a lane more goes down with its own": {
    from: drawn(
      { ...LANES, p: P, e: [40, 284, 120, 80] },
      { p: SERVES, e: ["facilitating", 190, 324] },
    ),
    ops: [add("l4", { above: "team_l1" }), help("e", "l3")],
    teams: {
      e: [40, 402, 120, 222],
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, e ~ l2, e ~ l3",
    lines: [
      "facilitating interaction int_e_l3: between team_e and team_l3",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_e to the teams it works with",
      "re-seated int_e on team_e and team_l2",
      "moved int_p with team_l3 and team_p",
      "seated int_e_l3 on team_e and team_l3",
    ],
  },
  "one that serves the next keeps the height of its triangle where they come closer": {
    from: drawn(
      { l1: L1, l2: [220, 306, 600, 96], l3: [220, 462, 600, 96] },
      { s: ["x-as-a-service", 520, 432] },
    ),
    ops: [work("l1", "l3")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 600, 96], l3: [220, 276, 600, 96] },
    reads: "l1 - l3, l3 > l2",
    lines: [
      "collaboration interaction int_l1_l3: between team_l1 and team_l3",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "re-seated int_s on team_l2 and team_l3",
      "seated int_l1_l3 on team_l3 and team_l1",
    ],
  },
  "a triangle on the wrong side turns with the team that goes to the other side": {
    from: drawn(
      { l1: L1, e2: [40, 295, 120, 120], e: [40, 138, 120, 120] },
      { e: ["facilitating", 100, 277] },
    ),
    ops: [work("l1", "e2")],
    teams: {
      e: [-140, 138, 120, 120],
      e2: [40, 138, 120, 120],
    },
    reads: "e ~ e2, e2 - l1",
    lines: [
      "collaboration interaction int_l1_e2: between team_l1 and team_e2",
      "re-seated int_e on team_e and team_e2",
      "moved team_e2 left of team_l1",
      "moved team_e left of team_e2",
      "seated int_l1_e2 on team_e2 and team_l1",
    ],
  },
  "two lanes of two stacks work with each other as they stand": {
    from: drawn({
      l4: [220.49, 275.73, 600, 96],
      l3: [880.49, 275.68, 489, 96],
      l6: [880.49, 401.76, 600, 96],
      l8: [880.49, 527.79, 547, 96],
    }),
    ops: [work("l3", "l4")],
    teams: {},
    reads: "l3 - l4",
    lines: [
      "collaboration interaction int_l3_l4: between team_l3 and team_l4",
      "seated int_l3_l4 on team_l4 and team_l3",
    ],
  },
});

refusalTests({
  "a pair is changed by its interaction": {
    from: drawn({ l1: L1, e: [40, 138, 120, 120] }, { e: ["facilitating", 190, 198] }),
    ops: [use("e", "l1")],
    message:
      'op 0 (connect): int_e already connects team_l1 and team_e; send instead {"op":"set","id":"int_e","set":{"mode":"x-as-a-service"}}',
  },
  "a team between two others parts none of them": {
    from: drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        s: [880, 249, 170, 150],
        s2: [1110, 300, 170, 150],
      },
      {
        a: ["collaboration", 850, 324],
        b: ["x-as-a-service", 1195, 273],
        c: ["facilitating", 1080, 350],
      },
    ),
    ops: [work("s2", "p", "facilitating")],
    message:
      "the lanes that this batch asks for would part int_c from team_s and team_s2; remove int_c first",
  },
  "a new one for an enabling team as wide as a lane, on which another runs": {
    from: drawn(
      { l1: [220, 276, 600, 96], e: [220, 150, 830, 96], s: [880, 300, 170, 150] },
      { i1: ["collaboration", 850, 336], i2: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("s2"), work("e", "s2")],
    message:
      "the lanes that this batch asks for would part int_i2 from team_e and team_s; remove int_i2 first",
  },
  "the one below a platform works with the lane over that and serves the next": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        s: [435, 590, 170, 150],
      },
      { i2: ["collaboration", 520, 563] },
    ),
    ops: [work("l2", "s"), use("s", "l1")],
    message:
      "the lanes that this batch asks for would part int_i2 from team_p and team_s; remove int_i2 first",
  },
  "a new platform for a lane between others that becomes an enabling team": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 336, 600, 96],
        l3: [220, 462, 600, 96],
        l4: [220, 588, 600, 76],
        p: [220, 718, 600, 130],
        s: [880, 435, 170, 150],
      },
      { p: ["x-as-a-service", 520, 691], s: ["collaboration", 850, 510] },
    ),
    ops: [add("p9"), use("p9", "l3"), retype("l3", "enabling")],
    message:
      "op 1 (connect): team_p9 and team_l3 do not face each other: team_p lies between them; leave this connect out",
  },
});

test("the triangle of a platform gets lower on a new lane in the place of the one it sat on", async () => {
  const from = drawn(
    { l1: [220, 150, 830, 96], p: [220, 454, 830, 110], s: [880, 300, 170, 100] },
    {
      p: ["x-as-a-service", 635, 350, [88, 232]],
      p_s: ["x-as-a-service", 965, 427],
      s: ["x-as-a-service", 965, 273],
    },
  );
  for (const id of ["l1", "l2"]) {
    const ops = [remove("team_l1", "team_s"), add(id), use("p", id)];
    const [triangle] = parsed((await batch(from, ops)).text).interactions;
    assert.deepEqual(triangle, {
      ...triangle,
      position: { x: 476, y: 234 },
      size: MODE_SIZE["x-as-a-service"],
    });
  }
});
