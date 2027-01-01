/**
 * The teams at the lanes in a batch (src/engine/lane-sides.ts): one beside them goes with
 * those it works with, grows over one more and gets lower where one went; a new one stands
 * on the drawing guide's grid, a new service under an extension of its lane.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batch,
  batchTests,
  help,
  move,
  refusalTests,
  remove,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** a subsystem beside the second lane, with room for more beside it */
const SIDES_OF = { ...LANES, p: P, s: [880, 249, 170, 150] } as const;
const WORKS = { p: SERVES, s: ["collaboration", 850, 324] } as const;
/** a subsystem serves the second lane from under its extension */
const EXTENDED = drawn(
  { l1: L1, l2: [220, 276, 830, 96], l3: L3, p: P, s: [880, 426, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 399] },
);
/** an enabling team beside the lowest lane, not much taller than it */
const LOWEST = drawn(
  { ...LANES, p: P, e: [40, 390, 120, 120] },
  { p: SERVES, e: ["facilitating", 190, 450] },
);
/** one beside the second of two lanes and their platform, one beside the first lane and the platform, and two that work with nobody */
const PLATFORM_TOO = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], e: [40, 276, 120, 260] },
  {
    p: ["x-as-a-service", 520, 399],
    e2: ["facilitating", 190, 324],
    ep: ["facilitating", 190, 481],
  },
);
const ACROSS = drawn(
  { ...LANES, p: P, e: [40, 150, 120, 512] },
  { p: SERVES, e1: ["facilitating", 190, 198], ep: ["facilitating", 190, 607] },
);
const PAST = drawn(
  {
    l1: L1,
    l2: [220, 276, 830, 96],
    l3: L3,
    p: P,
    s: [880, 426, 170, 150],
    s2: [1120, 260, 170, 130],
  },
  { p: SERVES, s: ["x-as-a-service", 965, 399] },
);
/** a subsystem beside the first lane and one beside the third, the second between them */
const APART = drawn(
  { ...LANES, p: P, s1: [880, 123, 170, 150], s3: [880, 375, 170, 150] },
  { p: SERVES, s1: ["collaboration", 850, 198], s3: ["collaboration", 850, 450] },
);
/** an enabling team beside the first lane, and the third one's both sides taken */
const TAKEN = drawn(
  {
    ...LANES,
    p: P,
    e1: [40, 138, 120, 120],
    e2: [880, 276, 120, 222],
    s: [-10, 402, 170, 100],
  },
  {
    p: SERVES,
    e1: ["facilitating", 190, 198],
    e2: ["facilitating", 850, 324],
    e3: ["facilitating", 850, 450],
    s: ["collaboration", 190, 450],
  },
);
const BESIDE = drawn({ ...LANES, p: P, e: [40, 138, 120, 120] }, { p: SERVES });

batchTests({
  "a new team stands left of a lane that works with a further platform beside it": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        l2: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        p2: [880, 300, 380, 130],
      },
      {
        l1_l2: ["collaboration", 520, 261],
        l1_p2: ["collaboration", 1070, 273],
        l2_p2: ["collaboration", 850, 336],
      },
    ),
    ops: [add("s"), work("s", "l2")],
    teams: { s: [-10, 249, 170, 150] },
    reads: "l1 - l2, l1 - p2, l2 - p2, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s left of team_l2",
      "seated int_s_l2 on team_s and team_l2",
    ],
  },
  "a further platform stays where a subsystem beside it comes to serve the lane over both": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 380, 130],
        s: [1320, 416, 170, 150],
      },
      { p2_l2: ["collaboration", 1070, 399], p2_s: ["collaboration", 1290, 491] },
    ),
    ops: [use("s", "l2")],
    teams: { l2: [220, 276, 1270, 96], s: [1320, 426, 170, 150] },
    reads: "l2 - p2, p2 - s, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "moved team_s under team_l2",
      "widened team_l2 over team_p2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a platform that works with a further one alone goes along with that": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        l3: [220, 402, 860, 96],
        p: P,
        p2: [880, 552, 200, 110],
        p3: [1140, 542, 380, 130],
      },
      {
        p: ["x-as-a-service", 520, 525],
        p2: ["x-as-a-service", 980, 525],
        i: ["collaboration", 1110, 607],
      },
    ),
    ops: [remove("team_l2")],
    teams: {
      l3: [220, 276, 860, 96],
      p2: [880, 426, 200, 110],
      p3: [1140, 416, 380, 130],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3, p2 > l3, p2 - p3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p3 up with the lanes",
      "moved int_i with team_p2 and team_p3",
      "moved int_p with team_l3 and team_p",
      "moved int_p2 with team_l3 and team_p2",
    ],
  },
  "a team beside its lane works with a lane on its other side too, and stays": {
    from: drawn({ ...SIDES_OF, l4: [1110, 276, 600, 96] }, WORKS),
    ops: [work("s", "l4")],
    teams: {},
    reads: "p > l1 l2 l3, l2 - s, l4 - s",
    lines: [
      "collaboration interaction int_s_l4: between team_s and team_l4",
      "seated int_s_l4 on team_s and team_l4",
    ],
  },
  "one that goes down with its lane reaches the lane on its other side there": {
    from: drawn({ ...SIDES_OF, l4: [1110, 402, 600, 96] }, WORKS),
    ops: [add("l5", { below: "team_l1" }), work("s", "l4")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l5: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 l5, l2 - s, l4 - s",
    lines: [
      "collaboration interaction int_s_l4: between team_s and team_l4",
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
      "seated int_s_l4 on team_s and team_l4",
    ],
  },
  "a team works with a lane above it too, and stays": {
    from: drawn({ ...SIDES_OF, l4: [880, 123, 600, 96] }, WORKS),
    ops: [work("s", "l4")],
    teams: {},
    reads: "p > l1 l2 l3, l2 - s, l4 - s",
    lines: [
      "collaboration interaction int_s_l4: between team_s and team_l4",
      "seated int_s_l4 on team_l4 and team_s",
    ],
  },
  "one that spans three lanes and works with two stays where it works with the one between": {
    from: drawn(
      { ...LANES, p: P, e: [40, 160, 120, 330] },
      { p: SERVES, e1: ["facilitating", 190, 203], e3: ["facilitating", 190, 446] },
    ),
    ops: [help("e", "l2")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, e ~ l3",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "one that only just reaches a lane is drawn beside it": {
    from: drawn(
      { ...LANES, p: P, e: [40, 150, 120, 130] },
      { p: SERVES, e: ["facilitating", 190, 198] },
    ),
    ops: [help("e", "l2")],
    teams: {
      e: [40, 150, 120, 222],
    },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "resized team_e to the teams it works with",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "a subsystem below the lane that it serves": {
    from: THREE,
    ops: [add("s", { below: "team_l2" }), use("s", "l2")],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "an enabling team grows over one lane more": {
    from: SIDES,
    ops: [help("e", "l3")],
    teams: { e: [40, 150, 120, 348] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, e ~ l3, l2 - s",
    lines: [
      "facilitating interaction int_e_l3: between team_e and team_l3",
      "resized team_e to the teams it works with",
      "seated int_e_l3 on team_e and team_l3",
    ],
  },
  "one beside a single lane gets as high as the two": {
    from: LOWEST,
    ops: [help("e", "l2")],
    teams: { e: [40, 276, 120, 222] },
    reads: "p > l1 l2 l3, e ~ l2, e ~ l3",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "resized team_e to the teams it works with",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "it goes along with the lanes, a new one between them makes it higher": {
    from: SIDES,
    ops: [add("l4", { below: "team_l1" })],
    teams: {
      e: [40, 150, 120, 348],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "resized team_e to the teams it works with",
      "team_e also stands beside team_l4, which it does not work with",
      "re-seated int_e2 on team_e and team_l2",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "above them it goes down with them": {
    from: SIDES,
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      e: [40, 276, 120, 222],
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_e down with the lanes",
      "moved team_s down with the lanes",
      "moved int_e1 with team_e and team_l1",
      "moved int_e2 with team_e and team_l2",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "one of its lanes gone it gets lower": {
    from: SIDES,
    ops: [remove("team_l2")],
    teams: { e: [40, 138, 120, 120], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, e ~ l1",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to the teams it works with",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a new lane with the id of one of them that went takes no team along": {
    from: SIDES,
    ops: [remove("team_l2"), add("l2")],
    teams: { e: [40, 138, 120, 120], l2: [220, 402, 600, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3, e ~ l1",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "moved team_l3 up with the lanes",
      "placed team_l2 below team_l3",
      "resized team_e to the teams it works with",
    ],
  },
  "a new lane with the id of a team that stood beside lanes joins the stack": {
    from: SIDES,
    ops: [remove("team_e"), { op: "add", kind: "stream-aligned", name: "E", id: "team_e" }],
    teams: { e: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > e l1 l2 l3, l2 - s",
    lines: [
      "re-seated int_p on team_e, the lowest lane over team_p now",
      "team_p serves team_e too now, stacked over it",
      "placed team_e below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a new subsystem with the id of the lane that had the triangle stands beside another": {
    from: THREE,
    ops: [
      remove("team_l3"),
      { op: "add", kind: "complicated-subsystem", name: "S", id: "team_l3" },
      work("l3", "l2"),
    ],
    teams: { l3: [880, 249, 170, 150], p: [220, 426, 600, 110] },
    reads: "p > l1 l2, l2 - l3",
    lines: [
      "collaboration interaction int_l3_l2: between team_l3 and team_l2",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "placed team_l3 right of team_l2",
      "seated int_l3_l2 on team_l2 and team_l3",
    ],
  },
  "a lane between its two gone it is as high as those need": {
    from: drawn(
      { ...LANES, p: P, e: [40, 140, 120, 368] },
      { p: SERVES, e1: ["facilitating", 190, 198], e3: ["facilitating", 190, 450] },
    ),
    ops: [remove("team_l2")],
    teams: { e: [40, 150, 120, 222], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, e ~ l1, e ~ l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to the teams it works with",
      "re-seated int_e3 on team_e and team_l3",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "where its work with a lane ends alone it keeps its height": {
    from: SIDES,
    ops: [remove("int_e2")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1, l2 - s",
    lines: ["team_e also stands beside team_l2, which it does not work with"],
  },
  "one whose lanes all went goes level with the nearest lane": {
    from: drawn(
      { l1: L1, l2: L2, l3: L3, p: P, e: [40, 390, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 450] },
    ),
    ops: [remove("team_l3")],
    teams: { e: [40, 264, 120, 120], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "moved team_e up with the lanes",
    ],
  },
  "it goes further out where another team stands there": {
    from: drawn(
      { l1: L1, l2: L2, l3: L3, p: P, e1: [40, 264, 120, 120], e2: [40, 390, 120, 120] },
      { p: SERVES, e1: ["facilitating", 190, 324], e2: ["facilitating", 190, 450] },
    ),
    ops: [remove("team_l3")],
    teams: { e2: [-140, 264, 120, 120], p: [220, 426, 600, 110] },
    reads: "p > l1 l2, e1 ~ l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "moved team_e2 up with the lanes",
    ],
  },
  "one that works with nobody any longer finds its lanes again": {
    from: SIDES,
    ops: [remove("int_s"), work("s", "l3")],
    teams: { s: [880, 375, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l3 - s",
    lines: [
      "collaboration interaction int_s_l3: between team_s and team_l3",
      "moved team_s right of team_l3",
      "seated int_s_l3 on team_l3 and team_s",
    ],
  },
  "one that stands beside its lane already stays there": {
    from: SIDES,
    ops: [remove("int_s"), work("s", "l2")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a new enabling team stands left of its lanes and spans them": {
    from: THREE,
    ops: [add("e"), help("e", "l1"), help("e", "l2")],
    teams: { e: [40, 150, 120, 222] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e left of team_l1 and team_l2",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "for one lane it is as low as it may be": {
    from: THREE,
    ops: [add("e"), help("e", "l2")],
    teams: { e: [40, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ l2",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e left of team_l2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "a second one stands on the other side, where the first one is in its way": {
    from: SIDES,
    ops: [remove("team_s"), add("e2"), help("e2", "l2"), help("e2", "l3")],
    teams: { e2: [880, 276, 120, 222] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, e2 ~ l2, e2 ~ l3",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "facilitating interaction int_e2_l3: between team_e2 and team_l3",
      "placed team_e2 right of team_l2 and team_l3",
      "seated int_e2_l2 on team_l2 and team_e2",
      "seated int_e2_l3 on team_l3 and team_e2",
    ],
  },
  "a new subsystem stands right of its lane": {
    from: THREE,
    ops: [add("s"), work("s", "l2")],
    teams: { s: [880, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s right of team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "one that would crowd another is as low as it may be": {
    from: SIDES,
    ops: [add("s2"), work("s2", "l1")],
    teams: { s2: [880, 148, 170, 100] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l1 - s2, l2 - s",
    lines: [
      "collaboration interaction int_s2_l1: between team_s2 and team_l1",
      "placed team_s2 right of team_l1",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "two new ones beside neighbouring lanes are both": {
    from: THREE,
    ops: [add("s1"), add("s2"), work("s1", "l1"), work("s2", "l2")],
    teams: { s1: [880, 148, 170, 100], s2: [880, 274, 170, 100] },
    reads: "p > l1 l2 l3, l1 - s1, l2 - s2",
    lines: [
      "collaboration interaction int_s1_l1: between team_s1 and team_l1",
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "placed team_s1 right of team_l1",
      "placed team_s2 right of team_l2",
      "seated int_s1_l1 on team_l1 and team_s1",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "a hint puts it on the side it names": {
    from: THREE,
    ops: [add("s", { leftOf: "team_l2" }), work("s", "l2")],
    teams: { s: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s left of team_l2",
      "seated int_s_l2 on team_s and team_l2",
    ],
  },
  "a team for the platform stands beside that": {
    from: THREE,
    ops: [add("e"), help("e", "p")],
    teams: { e: [40, 547, 120, 120] },
    reads: "p > l1 l2 l3, e ~ p",
    lines: [
      "facilitating interaction int_e_p: between team_e and team_p",
      "placed team_e left of team_p",
      "seated int_e_p on team_e and team_p",
    ],
  },
  "a new subsystem that serves a lane stands under its extension": {
    from: THREE,
    ops: [add("s"), use("s", "l2")],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a second one beside the first, the lane grows on": {
    from: EXTENDED,
    ops: [add("s2"), use("s2", "l2")],
    teams: { l2: [220, 276, 1060, 96], s2: [1110, 426, 170, 150] },
    reads: "p > l1 l2 l3, s > l2, s2 > l2",
    lines: [
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "under the lowest lane it stands beside the platform": {
    from: THREE,
    ops: [add("s"), use("s", "l3")],
    teams: { l3: [220, 402, 830, 96], s: [880, 552, 170, 150] },
    reads: "p > l1 l2 l3, s > l3",
    lines: [
      "x-as-a-service interaction int_s_l3: team_s provides to team_l3",
      "placed team_s under team_l3",
      "widened team_l3 over team_s",
      "seated int_s_l3 on team_l3 and team_s",
    ],
  },
  "a team beside the lane that grows gives way": {
    from: SIDES,
    ops: [add("s2"), use("s2", "l2")],
    teams: { l2: [220, 276, 830, 96], s: [1110, 249, 170, 150], s2: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l2 - s, s2 > l2",
    lines: [
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "moved team_s right with the end of team_l2",
      "re-seated int_s on team_l2 and team_s",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "what stands under an extension goes with its lane": {
    from: EXTENDED,
    ops: [remove("team_l1"), add("l4", { above: "team_l2" }), add("l5", { above: "team_l2" })],
    teams: {
      l2: [220, 528, 830, 96],
      l3: [220, 654, 600, 96],
      l4: [220, 276, 600, 96],
      l5: [220, 402, 600, 96],
      p: [220, 804, 600, 110],
      s: [880, 678, 170, 150],
    },
    reads: "p > l2 l3 l4 l5, s > l2",
    lines: [
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "moved team_l2 down with the lanes",
      "moved team_s down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "a lane ends with the others again where the team under its end leaves": {
    from: EXTENDED,
    ops: [remove("team_s")],
    teams: { l2: L2 },
    reads: "p > l1 l2 l3",
    lines: ["narrowed team_l2, as team_s no longer stands under its end"],
  },
  "a team beside a lane that no longer uses the platform goes up with it": {
    from: SIDES,
    ops: [remove("int_p"), use("p", "l1"), use("p", "l3")],
    teams: {
      e: [40, 150, 120, 282],
      l1: [220, 336, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
      s: [880, 123, 170, 150],
    },
    reads: "p > l1 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l1 through int_p_l3, the one triangle of its stack",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l2 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s up with the lanes",
      "resized team_e to the teams it works with",
      "re-seated int_e1 on team_e and team_l1",
      "re-seated int_e2 on team_e and team_l2",
      "moved int_s with team_l2 and team_s",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a new lane for an enabling team above the break takes its place above it": {
    from: drawn(
      { l1: [220, 90, 600, 96], l2: L2, l3: L3, p: P, e: [40, 78, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 138] },
    ),
    ops: [add("l4", { below: "team_l1" }), help("e", "l4")],
    teams: {
      e: [40, 90, 120, 222],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 216, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l2 l3, e ~ l1, e ~ l4",
    lines: [
      "facilitating interaction int_e_l4: between team_e and team_l4",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_e to the teams it works with",
      "moved int_p with team_l3 and team_p",
      "seated int_e_l4 on team_e and team_l4",
    ],
  },
  "a team that stands in the lanes' way and works with none goes further out": {
    from: drawn({ ...LANES, p: P, e: [700, 690, 120, 120] }, { p: SERVES }),
    ops: [add("l4"), add("l5")],
    teams: {
      e: [700, 942, 120, 120],
      l4: [220, 528, 600, 96],
      l5: [220, 654, 600, 96],
      p: [220, 804, 600, 110],
    },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l4 below team_l3",
      "placed team_l5 below team_l4",
      "moved team_e down with the lanes",
      "moved team_p down with the lanes",
    ],
  },
  "a lane between a lane and the platform gone it is as high as those need": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], e: [40, 150, 120, 386] },
      {
        p: ["x-as-a-service", 520, 399],
        e1: ["facilitating", 190, 198],
        ep: ["facilitating", 190, 481],
      },
    ),
    ops: [remove("team_l2")],
    teams: { e: [40, 150, 120, 260], p: [220, 300, 600, 110] },
    reads: "p > l1, e ~ l1, e ~ p",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "resized team_e to the teams it works with",
      "re-seated int_ep on team_e and team_p",
    ],
  },
  "a subsystem whose second lane went has its own height again": {
    from: drawn(
      { ...LANES, p: P, s: [880, 150, 170, 222] },
      { p: SERVES, s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    ops: [remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 600, 110], s: [880, 123, 170, 150] },
    reads: "p > l1 l3, l1 - s",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_s to the teams it works with",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "one whose work all ended stays where it stands, at its own height": {
    from: drawn(
      { ...LANES, p: P, e: [40, 150, 120, 282] },
      { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    ops: [remove("team_l2"), remove("int_e1")],
    teams: {
      e: [40, 150, 120, 120],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to its own height, as it works with no lane beside it",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "without any lane left the teams stay": {
    from: SIDES,
    ops: [remove("team_l1", "team_l2", "team_l3")],
    teams: {},
    reads: "",
    lines: [],
  },
  "it goes up with its two lanes that change places": {
    from: drawn(
      { ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110], e: [40, 276, 120, 222] },
      {
        p: ["x-as-a-service", 520, 651],
        e2: ["facilitating", 190, 324],
        e3: ["facilitating", 190, 450],
      },
    ),
    ops: [move(["l1"], "below", "l4"), move(["l2"], "below", "l3")],
    teams: {
      e: [40, 150, 120, 222],
      l1: [220, 528, 600, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 402, 600, 96],
    },
    reads: "p > l1 l2 l3 l4, e ~ l2, e ~ l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l1 below team_l4",
      "moved team_e up with the lanes",
      "re-seated int_e3 on team_e and team_l3",
    ],
  },
  "a lane that comes between it and the platform is named": {
    from: PLATFORM_TOO,
    ops: [move(["l1"], "below", "l2")],
    teams: { e: [40, 150, 120, 386], l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "p > l1 l2, e ~ l2, e ~ p",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l1 below team_l2",
      "resized team_e to the teams it works with",
      "team_e also stands beside team_l1, which it does not work with",
      "moved int_e2 with team_e and team_l2",
    ],
  },
  "so is the platform once it works with that no longer": {
    from: PLATFORM_TOO,
    ops: [remove("int_ep")],
    teams: {},
    reads: "p > l1 l2, e ~ l2",
    lines: ["team_e also stands beside team_p, which it does not work with"],
  },
  "one that it stood beside for nothing before is not": {
    from: ACROSS,
    ops: [help("e", "l2")],
    teams: {},
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, e ~ p",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "nor is a team under the end of its lane": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }),
    ops: [add("e"), help("e", "l1"), help("e", "p"), add("s"), use("s", "l1")],
    teams: { e: [40, 150, 120, 260], l1: [220, 150, 830, 96], s: [880, 300, 170, 150] },
    reads: "e ~ l1, e ~ p, s > l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_p: between team_e and team_p",
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "placed team_e left of team_l1 and team_p",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_e_p on team_e and team_p",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one that stands beside its lane already keeps that place before a new one": {
    from: BESIDE,
    ops: [add("e2"), help("e2", "l1"), help("e", "l1")],
    teams: { e2: [880, 138, 120, 120] },
    reads: "p > l1 l2 l3, e ~ l1, e2 ~ l1",
    lines: [
      "facilitating interaction int_e2_l1: between team_e2 and team_l1",
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_e2 right of team_l1",
      "seated int_e2_l1 on team_l1 and team_e2",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "not where the lane is to end": {
    from: drawn({ ...LANES, p: P, s: [880, 150, 170, 222] }, { p: SERVES }),
    ops: [add("s2"), use("s2", "l1"), work("s", "l1"), work("s", "l2")],
    teams: { l1: [220, 150, 830, 96], s: [-10, 150, 170, 222], s2: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3, l1 - s, l2 - s, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "moved team_s left of team_l1 and team_l2",
      "seated int_s2_l1 on team_l1 and team_s2",
      "seated int_s_l1 on team_s and team_l1",
      "seated int_s_l2 on team_s and team_l2",
    ],
  },
  "nor does it make way for a new one": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s: [880, 426, 170, 150],
        s2: [1110, 249, 170, 150],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 399] },
    ),
    ops: [add("s3"), work("s3", "l2"), work("s2", "l2")],
    teams: { s3: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s2, l2 - s3, s > l2",
    lines: [
      "collaboration interaction int_s3_l2: between team_s3 and team_l2",
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "placed team_s3 left of team_l2",
      "seated int_s3_l2 on team_s3 and team_l2",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "a new one for two lanes stands clear of the end of both": {
    from: THREE,
    ops: [add("s"), work("s", "l1"), work("s", "l2"), add("s2"), use("s2", "l1")],
    teams: { l1: [220, 150, 830, 96], s: [-10, 150, 170, 222], s2: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3, l1 - s, l2 - s, s2 > l1",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "placed team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "placed team_s left of team_l1 and team_l2",
      "seated int_s_l1 on team_s and team_l1",
      "seated int_s_l2 on team_s and team_l2",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "one whose lane went stands beside the one that it is to work with": {
    from: drawn(
      { ...LANES, p: P, e: [40, 138, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 198] },
    ),
    ops: [remove("team_l1"), help("e", "l3")],
    teams: { e: [40, 390, 120, 120] },
    reads: "p > l2 l3, e ~ l3",
    lines: [
      "facilitating interaction int_e_l3: between team_e and team_l3",
      "moved team_e left of team_l3",
      "seated int_e_l3 on team_e and team_l3",
    ],
  },
  "one whose work with one of its lanes ended gets its own height beside the other, which moves": {
    from: drawn(
      { ...LANES, s: [880, 150, 170, 222] },
      { s1: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    ops: [remove("int_s1"), help("l3", "l1")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      s: [880, 375, 170, 150],
    },
    reads: "l1 ~ l3, l2 - s",
    lines: [
      "facilitating interaction int_l3_l1: between team_l3 and team_l1",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "resized team_s to the teams it works with",
      "re-seated int_s2 on team_l2 and team_s",
      "seated int_l3_l1 on team_l1 and team_l3",
    ],
  },
  "one whose work goes on with the platform alone goes to the side of its type": {
    from: drawn(
      { ...LANES, p: P, e: [880, 264, 120, 120] },
      { p: SERVES, e: ["facilitating", 850, 324] },
    ),
    ops: [remove("int_e"), help("e", "p")],
    teams: {
      e: [40, 547, 120, 120],
    },
    reads: "p > l1 l2 l3, e ~ p",
    lines: [
      "facilitating interaction int_e_p: between team_e and team_p",
      "moved team_e left of team_p",
      "seated int_e_p on team_e and team_p",
    ],
  },
  "one whose work ended goes with the first of its lanes": {
    from: SIDES,
    ops: [
      remove("int_e1", "int_e2"),
      add("l4", { above: "team_l1" }),
      add("l5", { below: "team_l1" }),
    ],
    teams: {
      e: [40, 276, 120, 120],
      l1: [220, 276, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 654, 600, 96],
      l4: [220, 150, 600, 96],
      l5: [220, 402, 600, 96],
      p: [220, 804, 600, 110],
      s: [880, 501, 170, 150],
    },
    reads: "p > l1 l2 l3 l4 l5, l2 - s",
    lines: [
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "placed team_l5 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_e to its own height, as it works with no lane beside it",
      "moved team_s down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "one that a person drew higher keeps its height beside one more": {
    from: drawn({ l1: L1, l2: L2, e: [40, 100, 120, 322] }, { e1: ["facilitating", 190, 198] }),
    ops: [help("e", "l2")],
    teams: {},
    reads: "e ~ l1, e ~ l2",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "one that goes along with its lane comes beside another": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], e: [40, 276, 120, 260] },
      { p: ["x-as-a-service", 520, 399], e2: ["facilitating", 190, 324] },
    ),
    ops: [move(["l1"], "below", "l2")],
    teams: { e: [40, 150, 120, 260], l1: [220, 276, 600, 96], l2: [220, 150, 600, 96] },
    reads: "p > l1 l2, e ~ l2",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l1 below team_l2",
      "moved team_e up with the lanes",
      "team_e also stands beside team_l1, which it does not work with",
      "moved int_e2 with team_e and team_l2",
    ],
  },
  "not beside one that leaves the lanes": {
    from: drawn(
      { ...LANES, p: P, e: [40, 390, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 450] },
    ),
    ops: [move(["l2"], "rightOf", "l1")],
    teams: {
      e: [40, 264, 120, 120],
      l2: [880, 150, 600, 96],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3, e ~ l3",
    lines: [
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_e up with the lanes",
      "moved int_e with team_e and team_l3",
      "moved int_p with team_l3 and team_p",
      "moved team_l2 right of team_l1",
    ],
  },
  "a subsystem that stands beside its lanes keeps that place too": {
    from: drawn({ ...LANES, p: P, s: [880, 150, 170, 222] }, { p: SERVES }),
    ops: [add("s2"), work("s2", "l2"), work("s", "l1"), work("s", "l2")],
    teams: { s2: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l1 - s, l2 - s, l2 - s2",
    lines: [
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s2 left of team_l2",
      "seated int_s2_l2 on team_s2 and team_l2",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "an enabling team left of a lane with a subsystem under its end does": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 830, 96],
        l3: L3,
        p: P,
        s: [880, 426, 170, 150],
        e: [40, 264, 120, 120],
      },
      { p: SERVES, s: ["x-as-a-service", 965, 399] },
    ),
    ops: [add("e2"), help("e2", "l2"), help("e", "l2")],
    teams: { e2: [1110, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ l2, e2 ~ l2, s > l2",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e2 right of team_l2",
      "seated int_e2_l2 on team_l2 and team_e2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "one past the end of its lane does where a person put it": {
    from: PAST,
    ops: [work("s2", "l2"), add("s3"), work("s3", "l2")],
    teams: { s3: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s2, l2 - s3, s > l2",
    lines: [
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "collaboration interaction int_s3_l2: between team_s3 and team_l2",
      "placed team_s3 left of team_l2",
      "seated int_s2_l2 on team_l2 and team_s2",
      "seated int_s3_l2 on team_s3 and team_l2",
    ],
  },
  "a new team near the origin is placed all the same": {
    from: drawn(
      { l1: [180, 90, 600, 96], p: [180, 240, 600, 110] },
      { p: ["x-as-a-service", 480, 213] },
    ),
    ops: [add("e"), help("e", "l1")],
    teams: { e: [0, 78, 120, 120] },
    reads: "p > l1, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_e left of team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "one that the lane is to end over goes with its end": {
    from: drawn({ ...LANES, p: P, s: [880, 123, 170, 150] }, { p: SERVES }),
    ops: [add("s2"), use("s2", "l1"), work("s", "l1")],
    teams: { l1: [220, 150, 830, 96], s: [1110, 123, 170, 150], s2: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3, l1 - s, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "placed team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "moved team_s right with the end of team_l1",
      "seated int_s2_l1 on team_l1 and team_s2",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one that lies on its lane goes beside it": {
    from: drawn({ ...LANES, p: P, s: [800, 123, 170, 150] }, { p: SERVES }),
    ops: [work("s", "l1")],
    teams: {
      l2: [220, 336, 600, 96],
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
      s: [880, 123, 170, 150],
    },
    reads: "p > l2 l3, l1 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s right of team_l1",
      "moved int_p with team_l3 and team_p",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "beside the platform alone, once the only lane is gone, they are as high as that needs": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], e: [40, 150, 120, 260], s: [880, 150, 170, 260] },
      {
        e1: ["facilitating", 190, 198],
        ep: ["facilitating", 190, 355],
        s1: ["collaboration", 850, 198],
        sp: ["collaboration", 850, 355],
      },
    ),
    ops: [remove("team_l1")],
    teams: { e: [40, 295, 120, 120], s: [880, 280, 170, 150] },
    reads: "e ~ p, p - s",
    lines: [
      "resized team_e to the teams it works with",
      "resized team_s to the teams it works with",
    ],
  },
  "a lane that another stack serves is in the way of a team": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        p1: [220, 426, 600, 110],
        s: [880, 249, 170, 150],
        l3: [880, 450, 600, 96],
        l4: [880, 576, 600, 96],
        p2: [880, 726, 600, 110],
      },
      {
        p1: ["x-as-a-service", 520, 399],
        s: ["collaboration", 850, 324],
        p2: ["x-as-a-service", 1180, 699],
      },
    ),
    ops: [add("l5", { above: "team_l1" })],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l5: [220, 150, 600, 96],
      p1: [220, 552, 600, 110],
      s: [-10, 375, 170, 150],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4, l2 - s",
    lines: [
      "re-seated int_s on team_s and team_l2",
      "team_p1 serves team_l5 too now, stacked over it",
      "placed team_l5 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_s left of team_l2",
      "moved int_p1 with team_l2 and team_p1",
    ],
  },
  "a team that worked with a platform goes to its other side where the first one stands": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [220, 464, 380, 130], e: [40, 469, 120, 120] },
      { e: ["facilitating", 190, 529] },
    ),
    ops: [use("p2", "l1")],
    teams: {
      e: [1320, 305, 120, 120],
      l1: [220, 150, 1040, 96],
      p2: [880, 300, 380, 130],
    },
    reads: "p2 > l1, e ~ p2",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "re-seated int_e on team_p2 and team_e",
      "moved team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "moved team_e right of team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "one beside the first of two lanes stays there with a platform under it": {
    from: drawn(
      { l1: L1, l2: [220, 336, 600, 96], p: [220, 486, 600, 110], s: [880, 186, 170, 150] },
      { s: ["collaboration", 850, 216], p: ["x-as-a-service", 520, 459] },
    ),
    ops: [use("p", "s")],
    teams: {
      p: [220, 486, 830, 110],
    },
    reads: "p > l2 s, l1 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
});

test("a platform within the one that a team works with is not named", async () => {
  const nested = drawn({ l1: L1, l2: L2, p: [220, 426, 600, 110], p2: [240, 440, 140, 40] });
  const { report } = await TOPOLOGY.apply(nested, [add("e"), help("e", "l2"), help("e", "p")]);
  assert.deepEqual(report.format, [
    "placed team_e left of team_l2 and team_p",
    "seated int_e_l2 on team_e and team_l2",
    "seated int_e_p on team_e and team_p",
  ]);
});

// teams that come to stand where another one does
batchTests({
  "two that a lane stood between are as low as they may be once it went": {
    from: APART,
    ops: [remove("team_l2")],
    teams: {
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s1: [880, 148, 170, 100],
      s3: [880, 274, 170, 100],
    },
    reads: "p > l1 l3, l1 - s1, l3 - s3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_s3 to the teams it works with",
      "resized team_s1 to the teams it works with",
      "moved int_p with team_l3 and team_p",
      "re-seated int_s3 on team_l3 and team_s3",
    ],
  },
  "so are they once their lanes stand together": {
    from: APART,
    ops: [use("l3", "l1")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      s1: [880, 148, 170, 100],
      s3: [880, 274, 170, 100],
    },
    reads: "p > l1 l2 l3, l1 - s1, l3 - s3, l3 > l1",
    lines: [
      "x-as-a-service interaction int_l3_l1: team_l3 provides to team_l1",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "resized team_s3 to the teams it works with",
      "resized team_s1 to the teams it works with",
      "re-seated int_s3 on team_l3 and team_s3",
      "seated int_l3_l1 on team_l1 and team_l3",
    ],
  },
  "one that a new lane comes beside stays for that": {
    from: BESIDE,
    ops: [add("l4", { above: "team_l1" }), help("e", "l4")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, e ~ l4",
    lines: [
      "facilitating interaction int_e_l4: between team_e and team_l4",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_e_l4 on team_e and team_l4",
    ],
  },
  "one makes room for a new one that has to span its lane": {
    from: TAKEN,
    ops: [add("e4"), help("e4", "l1"), help("e4", "l2")],
    teams: { e1: [880, 138, 120, 120], e4: [40, 150, 120, 222] },
    reads: "p > l1 l2 l3, e1 ~ l1, e2 ~ l2, e2 ~ l3, e4 ~ l1, e4 ~ l2, l3 - s",
    lines: [
      "facilitating interaction int_e4_l1: between team_e4 and team_l1",
      "facilitating interaction int_e4_l2: between team_e4 and team_l2",
      "re-seated int_e1 on team_l1 and team_e1",
      "moved team_e1 right of team_l1, out of the way of team_e4",
      "placed team_e4 left of team_l1 and team_l2",
      "seated int_e4_l1 on team_e4 and team_l1",
      "seated int_e4_l2 on team_e4 and team_l2",
    ],
  },
  "one beside the lanes around another leaves the side where that gets longer": {
    from: drawn(
      { ...LANES, p: P, s: [880, 150, 170, 348] },
      { p: SERVES, s1: ["collaboration", 850, 198], s3: ["collaboration", 850, 450] },
    ),
    ops: [add("s2"), use("s2", "l2")],
    teams: { l2: [220, 276, 1060, 96], s: [-10, 150, 170, 348], s2: [1110, 426, 170, 150] },
    reads: "p > l1 l2 l3, l1 - s, l3 - s, s2 > l2",
    lines: [
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "re-seated int_s1 on team_s and team_l1",
      "re-seated int_s3 on team_s and team_l3",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "moved team_s left of team_l1 and team_l3",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "one that works with nobody makes room too": {
    from: drawn(
      { ...LANES, p: P, e1: [40, 138, 120, 120], s: [880, 123, 170, 150] },
      { p: SERVES, e1: ["facilitating", 190, 198] },
    ),
    ops: [add("e2"), help("e2", "l1")],
    teams: { e2: [880, 138, 120, 120], s: [1110, 123, 170, 150] },
    reads: "p > l1 l2 l3, e1 ~ l1, e2 ~ l1",
    lines: [
      "facilitating interaction int_e2_l1: between team_e2 and team_l1",
      "placed team_e2 right of team_l1",
      "moved team_s right, out of the way of team_e2",
      "seated int_e2_l1 on team_l1 and team_e2",
    ],
  },
  "one whose work with the lanes ended goes on next to one that takes its place": {
    from: drawn(
      { ...LANES, p: P, e: [40, 276, 120, 222], s: [880, 402, 170, 96] },
      {
        p: SERVES,
        e: ["facilitating", 190, 324],
        e2: ["facilitating", 190, 450],
        s: ["collaboration", 850, 450],
      },
    ),
    ops: [remove("int_s"), add("e3"), help("e3", "l3"), help("e3", "p")],
    teams: { e3: [880, 402, 120, 260], s: [1060, 402, 170, 96] },
    reads: "p > l1 l2 l3, e ~ l2, e ~ l3, e3 ~ l3, e3 ~ p",
    lines: [
      "facilitating interaction int_e3_l3: between team_e3 and team_l3",
      "facilitating interaction int_e3_p: between team_e3 and team_p",
      "placed team_e3 right of team_l3 and team_p",
      "moved team_s right with the lanes",
      "seated int_e3_l3 on team_l3 and team_e3",
      "seated int_e3_p on team_p and team_e3",
    ],
  },
  "one drawn beside two lanes makes room for the end of the one it does not work with": {
    from: drawn(
      { ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110], s: [880, 402, 170, 222] },
      { p: ["x-as-a-service", 520, 651], s: ["collaboration", 850, 576] },
    ),
    ops: [add("l5"), add("s2"), use("s2", "l3")],
    teams: {
      l3: [220, 402, 1060, 96],
      l5: [220, 654, 600, 96],
      p: [220, 804, 600, 110],
      s: [880, 526, 170, 100],
      s2: [1110, 552, 170, 150],
    },
    reads: "p > l1 l2 l3 l4 l5, l4 - s, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "resized team_s to the teams it works with",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "one that is to work with the next lane too leaves the side where its own gets longer": {
    from: drawn(
      { ...LANES, p: P, s: [880, 249, 170, 150] },
      { p: SERVES, s: ["collaboration", 850, 324] },
    ),
    ops: [work("s", "l3"), add("s2"), use("s2", "l2")],
    teams: { l2: [220, 276, 830, 96], s: [-10, 276, 170, 222], s2: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s, l3 - s, s2 > l2",
    lines: [
      "collaboration interaction int_s_l3: between team_s and team_l3",
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "re-seated int_s on team_s and team_l2",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "moved team_s left of team_l2 and team_l3",
      "seated int_s_l3 on team_s and team_l3",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "one left of two lanes stays where one of them gets longer on the right": {
    from: drawn(
      { l1: L1, l2: L2, l3: [210, 402, 610, 96], p: P, e: [40, 276, 120, 222] },
      { p: SERVES, e: ["facilitating", 190, 324], e2: ["facilitating", 185, 450] },
    ),
    ops: [add("s"), use("s", "l2")],
    teams: { l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l2, e ~ l3, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "one that gets lower leaves its place to the one below it, which goes up with the platform": {
    from: drawn(
      {
        ...LANES,
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
        e: [40, 276, 120, 348],
        e2: [40, 673, 120, 120],
      },
      {
        p: ["x-as-a-service", 520, 651],
        e: ["facilitating", 190, 324],
        e0: ["facilitating", 190, 450],
        e1: ["facilitating", 190, 576],
        e2: ["facilitating", 190, 733],
      },
    ),
    ops: [remove("team_l4")],
    teams: { e: [40, 276, 120, 222], e2: [40, 547, 120, 120], p: [220, 552, 600, 110] },
    reads: "p > l1 l2 l3, e ~ l2, e ~ l3, e2 ~ p",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "moved team_e2 up with the lanes",
      "resized team_e to the teams it works with",
      "moved int_e2 with team_e2 and team_p",
    ],
  },
  "a platform beside the lanes makes no room, a team that works with nobody does": {
    from: drawn(
      { ...LANES, p: P, e: [40, 264, 120, 120], p2: [880, 259, 380, 130] },
      { p: SERVES },
    ),
    ops: [add("s"), work("s", "l2")],
    teams: { e: [-190, 264, 120, 120], s: [-10, 249, 170, 150] },
    reads: "p > l1 l2 l3, l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s left of team_l2",
      "moved team_e left, out of the way of team_s",
      "seated int_s_l2 on team_s and team_l2",
    ],
  },
  "a new one stands where it reaches all its lanes, not 84 from one that starts further in": {
    from: drawn({ l1: L1, l2: [196, 276, 624, 96], l3: L3, p: P }, { p: SERVES }),
    ops: [add("e"), help("e", "l1"), help("e", "l2")],
    teams: { e: [880, 150, 120, 222] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e right of team_l1 and team_l2",
      "seated int_e_l1 on team_l1 and team_e",
      "seated int_e_l2 on team_l2 and team_e",
    ],
  },
});

test("one that finds no room is refused with what is in the way, or that its lanes stand apart", async () => {
  const cases: readonly [string, Ops, string][] = [
    // a lane that works with a team on each side, and a team that no connect of the batch named
    [
      drawn(
        {
          l1: [220, 150, 400, 96],
          l2: [220, 276, 400, 96],
          e: [680, 150, 120, 222],
          e2: [40, 264, 120, 120],
        },
        {
          e: ["facilitating", 650, 198],
          e1: ["facilitating", 650, 324],
          e2: ["facilitating", 190, 324],
        },
      ),
      [add("s"), use("s", "l1")],
      "no room for team_e beside team_l1 and team_l2 on either side: team_e2 is in the way",
    ],
    // a platform that a person drew another one around
    [
      drawn({ ...LANES, p: P, p2: [200, 542, 640, 130], s: [1200, 552, 170, 150] }, { p: SERVES }),
      [remove("team_s"), add("e"), help("e", "p")],
      'op 2 (connect): no room for team_e beside team_p on either side: team_p2 is in the way; send instead {"op":"move","ids":["team_e"],"below":"team_p"}, then this connect again',
    ],
    // a platform that a person drew inside another one
    [
      drawn({ ...LANES, p: P, p2: [230, 562, 140, 40] }, { p: SERVES }),
      [add("e"), help("e", "l3"), help("e", "p2")],
      "op 1 (connect): no room for team_e beside team_l3 and team_p2 on either side: no place beside one of them reaches them all; leave one of these connects out",
    ],
    // a narrow platform, which only the left side reaches
    [
      drawn(
        { ...LANES, e: [40, 150, 120, 222], p: [220, 552, 380, 110], s: [880, 123, 170, 150] },
        {
          p: SERVES,
          e: ["facilitating", 190, 198],
          e2: ["facilitating", 190, 324],
          s: ["collaboration", 850, 198],
        },
      ),
      [add("e2"), help("e2", "l1"), help("e2", "p")],
      "op 1 (connect): no room for team_e2 beside team_l1 and team_p on either side: team_e and team_s are in the way; leave one of these connects out",
    ],
    // one that works with nobody goes out of the way, which does not help here
    [
      drawn(
        {
          ...LANES,
          l4: [220, 528, 600, 96],
          p: [220, 678, 600, 110],
          s: [880, 276, 170, 222],
          e: [40, 264, 120, 120],
          e2: [40, 402, 120, 222],
        },
        {
          p: ["x-as-a-service", 520, 651],
          s: ["collaboration", 850, 324],
          s2: ["collaboration", 850, 450],
          e2: ["facilitating", 190, 450],
          e3: ["facilitating", 190, 576],
        },
      ),
      [add("s2"), work("s2", "l2"), work("s2", "l3")],
      "op 1 (connect): no room for team_s2 beside team_l2 and team_l3 on either side: team_s and team_e2 are in the way; leave one of these connects out",
    ],
  ];
  for (const [from, ops, message] of cases)
    assert.equal(await TOPOLOGY.refusal(from, ops).then((r) => r.message, String), message);
});

test("the teams of more lanes that go than a sweep of the placement pass looks at find room beside the one that stays", async () => {
  const ids = Array.from({ length: 60 }, (_, i) => i);
  const from = drawn(
    Object.fromEntries(
      ids.flatMap((i) => [
        [`l${i}`, [220, 150 + 126 * i, 600, 96]],
        [`e${i}`, [40, 150 + 126 * i, 120, 96]],
      ]),
    ),
    Object.fromEntries(ids.map((i) => [`h${i}`, ["facilitating", 190, 198 + 126 * i]])),
  );
  const { teams } = await batch(from, [remove(...ids.slice(1).map((i) => `team_l${i}`))]);
  // they stand in a row left of it
  assert.deepEqual(
    [teams.e1, teams.e59],
    [
      [-140, 150, 120, 96],
      [-10580, 150, 120, 96],
    ],
  );
});

refusalTests({
  "a team beside a lane level with one that gets longer has no room there": {
    from: drawn(
      { l1: L1, l2: [880, 146, 510, 96], l3: [880, 416, 600, 110], e: [1450, 134, 120, 120] },
      { e: ["facilitating", 1420, 194] },
    ),
    ops: [add("s"), use("s", "l1")],
    message: "no room for team_e beside team_l2 on either side: team_l1 is in the way",
  },
});

/** a team that runs on the platform right of the lowest lane */
const RUNNING = drawn(
  { l1: L1, l2: L2, p: [220, 426, 830, 110], s: [880, 249, 170, 150] },
  { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 413] },
);
batchTests({
  "a new platform right of one that runs on the first": {
    from: RUNNING,
    ops: [add("p2", { rightOf: "team_s" }), work("p2", "s")],
    teams: { p2: [1110, 259, 380, 130] },
    reads: "p > l1 l2 s, p2 - s",
    lines: [
      "collaboration interaction int_p2_s: between team_p2 and team_s",
      "placed team_p2 right of team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
});

refusalTests({
  "a new platform that works with one on the first is to go beside that": {
    from: RUNNING,
    ops: [add("p2"), work("p2", "s")],
    message:
      'op 1 (connect): team_p2 and team_s do not face each other; send instead {"op":"move","ids":["team_p2"],"rightOf":"team_s"}, then this connect again',
  },
});

batchTests({
  "a team that loses its interaction makes room beside the platform where the lanes go too": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], e: [40, 295, 120, 120] },
      { p: ["x-as-a-service", 520, 273], e: ["facilitating", 190, 355] },
    ),
    ops: [remove("team_l1", "int_e"), add("e2"), work("e2", "p")],
    teams: { e: [-140, 295, 120, 120], e2: [40, 295, 120, 120] },
    reads: "e2 - p",
    lines: [
      "collaboration interaction int_e2_p: between team_e2 and team_p",
      "placed team_e2 left of team_p",
      "moved team_e left with the lanes",
      "seated int_e2_p on team_e2 and team_p",
    ],
  },
});
