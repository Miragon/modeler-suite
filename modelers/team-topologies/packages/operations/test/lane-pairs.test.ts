/**
 * What a batch leaves as a person drew it on lanes (src/engine/lane-pairs.ts, stack-drawing.ts,
 * stack-rows.ts, lane-batch.ts): gaps, edges with decimals, interactions, triangles and notes.
 */
import { add, batchTests, help, move, remove, THREE, use, work } from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, withNote } from "./lane-fixtures.js";

batchTests({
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
      "resized team_e to its own height, as it works with no team",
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
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
      "re-seated int_w on team_s and team_e",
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
    teams: { s: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "moved team_s left of team_l2",
      "seated int_s_l2 on team_s and team_l2",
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
});
