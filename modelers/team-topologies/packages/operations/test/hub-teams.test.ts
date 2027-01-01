/**
 * The teams at the lanes that work with more than one (src/engine/hub-teams.ts): one place has all
 * of that, and the lanes stand in the order that it needs.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, move, refusalTests, remove, set, use, work } from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** a subsystem that works with a lane, and one that serves a lane */
const WORKING = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], s: [880, 249, 170, 150] },
  { s: ["collaboration", 850, 324] },
);
const SERVING = drawn(
  { l1: [220, 150, 830, 96], l2: L2, p: [220, 426, 600, 110], s: [880, 300, 170, 150] },
  { s: ["x-as-a-service", 965, 273] },
);
/** and one over three lanes */
const SERVING_LAST = drawn(
  { l1: [220, 150, 830, 96], l2: L2, l3: LANES.l3, p: P, s: [880, 300, 170, 150] },
  { s: ["x-as-a-service", 965, 273] },
);
/** one under the end of the lane that it serves, right of the next one, that it works with */
const BETWEEN = drawn(
  { l1: [220, 150, 830, 96], l2: L2, p: [220, 426, 600, 110], s: [880, 300, 170, 150] },
  { s: ["x-as-a-service", 965, 273], w: ["collaboration", 850, 336] },
);
/** one that serves a lane and runs on the platform */
const REACHING = drawn(
  {
    l1: [220, 150, 830, 96],
    l2: [220, 306, 600, 96],
    p: [220, 456, 830, 110],
    s: [880, 300, 170, 102],
  },
  { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 965, 429] },
);
/** two platforms beside each other under all lanes */
const SHARED = drawn(
  { l1: L1, p1: [220, 300, 285, 110], p2: [535, 300, 285, 110] },
  { p1: ["x-as-a-service", 362, 273], p2: ["x-as-a-service", 677, 273] },
);
const SERVED = drawn({ ...LANES, p: P, s: [880, 249, 170, 150] }, { p: SERVES });
batchTests({
  "one in the column of the lanes that is to work with the lane right over it stays there": {
    from: drawn(
      { l1: L1, e: [220, 276, 600, 96], p: [220, 426, 600, 110] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [work("l1", "e")],
    teams: {},
    reads: "p > e, e - l1",
    lines: [
      "collaboration interaction int_l1_e: between team_l1 and team_e",
      "seated int_l1_e on team_l1 and team_e",
    ],
  },
  "one down to a platform in decimals keeps its gap to that": {
    from: drawn(
      { l1: [220, 150, 830, 96], l2: L2, p: [220, 456.75, 830, 110], s: [880, 300, 170, 102.5] },
      { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 965, 429.75] },
    ),
    ops: [add("l3")],
    teams: { l3: [220, 402, 600, 96], p: [220, 552, 830, 110], s: [880, 300, 170, 197.75] },
    reads: "p > s, s > l1",
    lines: [
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_s to the room over team_p",
      "re-seated int_p on team_s and team_p",
    ],
  },
  "one under the end of its lane that is to work with that instead goes beside it, over its platform":
    {
      from: drawn(
        {
          l1: [220, 150, 830, 96],
          l2: L2,
          l3: L3,
          p: [220, 552, 830, 110],
          s: [880, 300, 170, 198],
        },
        { p: SERVES, a: ["x-as-a-service", 965, 525], b: ["x-as-a-service", 965, 273] },
      ),
      ops: [remove("int_b"), work("l1", "s")],
      teams: {
        l1: [220, 402, 600, 96],
        l2: [220, 150, 600, 96],
        l3: [220, 276, 600, 96],
        s: [880, 375, 170, 150],
      },
      reads: "p > l1 l2 l3 s, l1 - s",
      lines: [
        "collaboration interaction int_l1_s: between team_l1 and team_s",
        "re-seated int_p on team_l1, the lowest lane over team_p now",
        "re-seated int_a on team_s and team_p",
        "moved team_l2 up with the lanes",
        "moved team_l3 up with the lanes",
        "narrowed team_l1, as team_s no longer stands under its end",
        "moved team_s right of team_l1",
        "seated int_l1_s on team_l1 and team_s",
      ],
    },
  "one that works with a lane serves the other one": {
    from: WORKING,
    ops: [use("s", "l1")],
    teams: {
      l1: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "l2 - s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "re-seated int_s on team_l2 and team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and the lane that it works with goes below the one that it is to serve": {
    from: WORKING,
    ops: [remove("int_s"), work("s", "l1"), use("s", "l2")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "l1 - s, s > l2",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "widened team_l2 over team_s",
      "moved team_l1 down with the lanes",
      "moved team_s under team_l2",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "one that serves a lane works with the next one": {
    from: SERVING,
    ops: [work("s", "l2")],
    teams: {},
    reads: "l2 - s, s > l1",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "one that serves a lane runs on the platform": {
    from: SERVING,
    ops: [use("p", "s")],
    teams: {
      l2: [220, 306, 600, 96],
      p: [220, 456, 830, 110],
      s: [880, 300, 170, 102],
    },
    reads: "p > s, s > l1",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "moved team_l2 down with the lanes",
      "widened team_p under team_s",
      "resized team_s to the room over team_p",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "it is as high as the two lanes below the one that it serves": {
    from: SERVED,
    ops: [use("s", "l1"), use("p", "s")],
    teams: {
      l1: [220, 150, 830, 96],
      p: [220, 552, 830, 110],
      s: [880, 300, 170, 198],
    },
    reads: "p > l1 l2 l3 s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "widened team_p under team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "over a platform that serves the only lane, which goes down for it": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], s: [880, 123, 170, 150] },
      { p: ["x-as-a-service", 520, 273] },
    ),
    ops: [use("s", "l1"), use("p", "s")],
    teams: {
      l1: [220, 150, 830, 96],
      p: [220, 454, 830, 110],
      s: [880, 300, 170, 100],
    },
    reads: "p > l1 s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "re-seated int_p on team_l1 and team_p, as high as the gap between them needs",
      "widened team_p under team_s",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one that works with a lane runs on the platform": {
    from: WORKING,
    ops: [use("p", "s")],
    teams: {
      p: [220, 426, 830, 110],
    },
    reads: "p > s, l2 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "the lane that it works with goes lowest over the platform": {
    from: SERVED,
    ops: [work("s", "l1"), use("p", "s")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, l1 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_s right of team_l1",
      "widened team_p under team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "over lanes that the platform serves it stays with its own, and the triangle reaches up to it": {
    from: drawn(
      { l1: L1, l2: [220, 336, 600, 96], p: [220, 486, 600, 110], s: [880, 123, 170, 150] },
      { p: ["x-as-a-service", 520, 459], s: ["collaboration", 850, 198] },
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
  "a new one has both at once": {
    from: SERVED,
    ops: [add("s2"), use("s2", "l1"), work("s2", "l3")],
    teams: {
      l1: [220, 150, 830, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      s: [1110, 249, 170, 150],
      s2: [880, 300, 170, 150],
    },
    reads: "p > l1 l2 l3, l3 - s2, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "collaboration interaction int_s2_l3: between team_s2 and team_l3",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "placed team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "moved team_s right, out of the way of team_s2",
      "seated int_s2_l1 on team_l1 and team_s2",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "no lane comes between the two": {
    from: BETWEEN,
    ops: [add("l3", { below: "team_l1" })],
    teams: {
      l3: [220, 402, 600, 96],
      p: [220, 552, 600, 110],
    },
    reads: "l2 - s, s > l1",
    lines: ["placed team_l3 below team_l2", "moved team_p down with the lanes"],
  },
  "it grows with the lanes below the one that it serves": {
    from: REACHING,
    ops: [add("l3")],
    teams: {
      l3: [220, 432, 600, 96],
      p: [220, 582, 830, 110],
      s: [880, 300, 170, 228],
    },
    reads: "p > s, s > l1",
    lines: [
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_s to the room over team_p",
      "re-seated int_p on team_s and team_p",
    ],
  },
  "it goes with its lanes": {
    from: BETWEEN,
    ops: [add("l3", { above: "team_l1" })],
    teams: {
      l1: [220, 276, 830, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 552, 600, 110],
      s: [880, 426, 170, 150],
    },
    reads: "l2 - s, s > l1",
    lines: [
      "placed team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_s down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_s with team_l1 and team_s",
      "moved int_w with team_l2 and team_s",
    ],
  },
  "it goes back beside its lane once it serves none": {
    from: BETWEEN,
    ops: [remove("int_s")],
    teams: {
      l1: [220, 150, 600, 96],
    },
    reads: "l2 - s",
    lines: ["narrowed team_l1, as team_s no longer stands under its end"],
  },
  "and stays under its lane once it works with none": {
    from: BETWEEN,
    ops: [remove("int_w")],
    teams: {},
    reads: "s > l1",
    lines: [],
  },
  "one that serves a lane works with the platform": {
    from: SERVING_LAST,
    ops: [work("s", "p")],
    teams: {
      l1: [220, 402, 830, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      s: [880, 552, 170, 150],
    },
    reads: "p - s, s > l1",
    lines: [
      "collaboration interaction int_s_p: between team_s and team_p",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_s down with the lanes",
      "moved int_s with team_l1 and team_s",
      "seated int_s_p on team_p and team_s",
    ],
  },
  "one that no longer serves its lane but works with it grows over the other one too": {
    from: BETWEEN,
    ops: [set("int_s", "collaboration")],
    teams: {
      l1: [220, 150, 600, 96],
      s: [880, 150, 170, 222],
    },
    reads: "l1 - s, l2 - s",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "narrowed team_l1, as team_s no longer stands under its end",
      "resized team_s to the teams it works with",
      "re-seated int_w on team_l2 and team_s",
      "seated int_s on team_l1 and team_s",
    ],
  },
  "and stands over the platform still": {
    from: REACHING,
    ops: [set("int_s", "collaboration")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 150, 600, 96],
      p: [220, 426, 830, 110],
      s: [880, 273, 170, 102],
    },
    reads: "p > s, l1 - s",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "re-seated int_p on team_s and team_p",
      "moved team_l2 up with the lanes",
      "narrowed team_l1, as team_s no longer stands under its end",
      "moved team_p up with the lanes",
      "moved team_s right of team_l1",
      "seated int_s on team_l1 and team_s",
    ],
  },
  "a mode that is set back leaves it there": {
    from: REACHING,
    ops: [set("int_s", "collaboration"), set("int_s", "x-as-a-service")],
    teams: {},
    reads: "p > s, s > l1",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "x-as-a-service interaction int_s: mode collaboration -> x-as-a-service",
      "seated int_s on team_l1 and team_s",
    ],
  },
  "a team that helps a lane goes to its other side to run on a platform": {
    from: drawn(
      { l1: L1, e: [40, 138, 120, 120], p: [220, 300, 600, 110], p2: [220, 464, 380, 130] },
      { e: ["facilitating", 190, 198] },
    ),
    ops: [use("p2", "e")],
    teams: {
      e: [880, 138, 120, 120],
      p2: [220, 464, 780, 130],
    },
    reads: "p2 > e, e ~ l1",
    lines: [
      "x-as-a-service interaction int_p2_e: team_p2 provides to team_e",
      "re-seated int_e on team_l1 and team_e",
      "moved team_e right of team_l1",
      "widened team_p2 under team_e",
      "seated int_p2_e on team_e and team_p2",
    ],
  },
  "one under the end of a lane, beside a platform, works with that where it stands": {
    from: drawn(
      { l1: [220, 150, 830, 96], l2: L2, p: [220, 426, 600, 110], s: [880, 300, 170, 150] },
      { s: ["x-as-a-service", 965, 273] },
    ),
    ops: [work("s", "p")],
    teams: {},
    reads: "p - s, s > l1",
    lines: [
      "collaboration interaction int_s_p: between team_s and team_p",
      "seated int_s_p on team_p and team_s",
    ],
  },
  "one beside a lane gets a platform under it and a new lane that is not its own": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], s: [880, 249, 170, 150] },
      { s: ["collaboration", 850, 324] },
    ),
    ops: [add("l3"), use("p", "s")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > s, l2 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "widened team_p under team_s",
      "moved team_s right of team_l2",
      "moved int_s with team_l2 and team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one beside two lanes goes under the end of a third, which goes over them": {
    from: drawn(
      { ...LANES, s: [880, 150, 170, 222] },
      { s: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    ops: [use("s", "l3")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "l1 - s, l2 - s, s > l3",
    lines: [
      "x-as-a-service interaction int_s_l3: team_s provides to team_l3",
      "widened team_l3 over team_s",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_s under team_l3",
      "re-seated int_s on team_l1 and team_s",
      "re-seated int_s2 on team_l2 and team_s",
      "seated int_s_l3 on team_l3 and team_s",
    ],
  },
  "the lanes of one beside two of three go right over its platform": {
    from: drawn(
      { ...LANES, p: P, s: [880, 150, 170, 222] },
      { s: ["collaboration", 850, 198], s2: ["collaboration", 850, 324] },
    ),
    ops: [use("p", "s")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 552, 830, 110],
      s: [880, 276, 170, 222],
    },
    reads: "p > s, l1 - s, l2 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_s right of team_l1 and team_l2",
      "widened team_p under team_s",
      "moved int_s with team_l1 and team_s",
      "moved int_s2 with team_l2 and team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "the platform that a new one runs on goes under its lane before one that works with nobody": {
    from: drawn({ l1: L1 }),
    ops: [add("l2"), add("p"), add("p2"), add("s"), use("p2", "s"), use("s", "l1")],
    teams: {
      l1: [220, 150, 830, 96],
      l2: [220, 306, 600, 96],
      p2: [220, 456, 830, 110],
      p: [220, 620, 380, 130],
      s: [880, 300, 170, 102],
    },
    reads: "p2 > s, s > l1",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_l2 below team_l1",
      "widened team_p2 under team_s",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "placed team_p below the stream-aligned teams, further down where it was free",
      "seated int_p2_s on team_s and team_p2",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a hint under the lane that it serves holds, and it stands beside the next one": {
    from: drawn({ l1: L1, l2: L2 }),
    ops: [add("s", { below: "team_l1" }), use("s", "l1"), work("s", "l2")],
    teams: {
      l1: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "l2 - s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "so does one over the platform that it runs on": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }),
    ops: [add("s", { above: "team_p" }), use("p", "s"), work("s", "l1")],
    teams: {
      p: [220, 300, 830, 110],
      s: [880, 123, 170, 150],
    },
    reads: "p > s, l1 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "placed team_s right of team_l1",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and one right of a lane that it works with": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }),
    ops: [add("s", { rightOf: "team_l1" }), use("p", "s"), work("s", "l1")],
    teams: {
      p: [220, 300, 830, 110],
      s: [880, 123, 170, 150],
    },
    reads: "p > s, l1 - s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "placed team_s right of team_l1",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "an enabling team goes under a lane that serves the one over it": {
    from: drawn(
      {
        e: [40, 276, 120, 446],
        l2: [220, 276, 600, 96],
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
      },
      { i2: ["x-as-a-service", 520, 417, [88, 114]], i4: ["x-as-a-service", 520, 585] },
    ),
    ops: [use("e", "l3")],
    teams: {
      e: [880, 612, 120, 446],
      l3: [220, 462, 780, 96],
    },
    reads: "p > l3, e > l3, l3 > l2 (114)",
    lines: [
      "x-as-a-service interaction int_e_l3: team_e provides to team_l3",
      "moved team_e under team_l3",
      "widened team_l3 over team_e",
      "seated int_e_l3 on team_l3 and team_e",
    ],
  },
  "one on a further platform goes up to a lane of the first": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 600, 96],
        p: [220, 426, 600, 110],
        p2: [220, 590, 830, 130],
        s: [880, 406, 170, 150],
      },
      { i1: ["x-as-a-service", 965, 573] },
    ),
    ops: [work("l1", "s")],
    teams: {
      s: [880, 123, 170, 150],
    },
    reads: "p2 > s, l1 - s",
    lines: [
      "collaboration interaction int_l1_s: between team_l1 and team_s",
      "re-seated int_i1 on team_s and team_p2, as high as the gap between them needs",
      "moved team_s right of team_l1",
      "seated int_l1_s on team_l1 and team_s",
    ],
  },
  "one of two platforms that share the width goes down for a team over it": {
    from: SHARED,
    ops: [add("s"), use("s", "l1"), use("p1", "s")],
    teams: {
      l1: [220, 150, 830, 96],
      p1: [220, 454, 830, 110],
      s: [880, 300, 170, 100],
    },
    reads: "p1 > l1 s, p2 > l1, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "x-as-a-service interaction int_p1_s: team_p1 provides to team_s",
      "re-seated int_p1 on team_l1 and team_p1, as high as the gap between them needs",
      "widened team_p1 under team_s",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_p1_s on team_s and team_p1",
    ],
  },
  "so does the other one": {
    from: SHARED,
    ops: [add("s"), use("s", "l1"), use("p2", "s")],
    teams: {
      l1: [220, 150, 830, 96],
      p2: [535, 454, 515, 110],
      s: [880, 300, 170, 100],
    },
    reads: "p1 > l1, p2 > l1 s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "re-seated int_p2 on team_l1 and team_p2, as high as the gap between them needs",
      "widened team_p2 under team_s",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
});

refusalTests({
  "a hint that has it elsewhere wins": {
    from: WORKING,
    ops: [add("s2", { rightOf: "team_l2" }), use("s2", "l1"), work("s2", "l2")],
    message:
      "op 2 (connect): team_s2 and team_l2 do not face each other: team_s lies between them; leave this connect out",
  },
  "a hint that names another place is kept, and one of the two connects left out": {
    from: drawn({ l1: [220, 150, 1040, 96], l3: L3, p: P }),
    ops: [add("s", { rightOf: "team_l1" }), use("p", "s"), use("s", "l3")],
    message: "op 1 (connect): team_p and team_s do not face each other; leave this connect out",
  },
  "under the end of one lane it serves no other": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        l2: [220, 306, 600, 96],
        p: [220, 456, 830, 110],
        s: [880, 300, 170, 102],
      },
      { s: ["x-as-a-service", 965, 273], p: ["x-as-a-service", 965, 429] },
    ),
    ops: [use("s", "l2")],
    message:
      "op 0 (connect): an x-as-a-service needs its provider below the team it serves, and team_s and team_l2 sit side by side; leave this connect out",
  },
  "a platform far above it is none that it can run on": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 336, 830, 96],
        p: [1110, 300, 380, 130],
        s: [880, 486, 170, 150],
      },
      { p: ["x-as-a-service", 1300, 273], s: ["x-as-a-service", 965, 459] },
    ),
    ops: [use("p", "s")],
    message:
      "op 0 (connect): no room for team_s between team_l2, which it serves, and team_p, on which it runs; leave this connect out",
  },
  "one in a grouping does not leave it for a lane outside": {
    from: drawn(
      { s0: [180, 110, 920, 180], l1: L1, s: [880, 123, 170, 150], l2: [220, 350, 600, 96] },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [use("s", "l2")],
    message: "op 0 (connect): team_s and team_l2 do not face each other; leave this connect out",
  },
  "one that works with the platform serves the lane over it anew": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { i4: ["x-as-a-service", 965, 273], i5: ["collaboration", 850, 355] },
    ),
    ops: [remove("int_i4"), use("s", "l1")],
    message: "op 1 (connect): team_s and team_l1 do not face each other; leave this connect out",
  },
  "a new one over the lane it works with, for the lane below that": {
    from: drawn({ l1: [220, 150, 600, 96], l2: [220, 276, 600, 96] }),
    ops: [add("s2", { above: "team_l1" }), work("l1", "s2"), use("s2", "l2")],
    message:
      "op 2 (connect): team_s2 sits above team_l2, so the x-as-a-service would read as team_l2 providing to team_s2; the provider sits below the team it serves; leave this connect out",
  },
  "a new one that two platforms serve": {
    from: drawn({ l1: [220, 150, 600, 96], p: [220, 300, 600, 110], p2: [220, 464, 380, 130] }),
    ops: [add("s"), use("s", "l1"), use("p", "s"), use("p2", "s")],
    message:
      "op 1 (connect): an x-as-a-service needs its provider below the team it serves, and team_s and team_l1 sit side by side; leave this connect out",
  },
  "an enabling team beside two platforms serves a lane": {
    from: drawn(
      {
        e3: [40, 612, 120, 294],
        l2: [220, 336, 600, 96],
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
        p2: [220, 776, 380, 130],
      },
      { i1: ["facilitating", 190, 667], i2: ["facilitating", 190, 841] },
    ),
    ops: [use("e3", "l2")],
    message:
      "the lanes that this batch asks for would part int_i2 from team_p2 and team_e3; remove int_i2 first",
  },
  "the platform is to go below the lane, where the one that runs on it stands": {
    from: drawn(
      { l1: [220, 150, 1060, 96], p: [220, 456, 1060, 110], s2: [1110, 300, 170, 102] },
      { i4: ["x-as-a-service", 1195, 429], i6: ["x-as-a-service", 1195, 273] },
    ),
    ops: [move(["p"], "below", "l1")],
    message:
      "op 0 (move): team_s2 lies below team_l1, where team_p would go; name another neighbour",
  },
});

/** a team that serves the first of three lanes and runs on the platform, and right of it a further platform */
const RUNS = {
  l1: [220, 150, 1090, 96],
  l2: L2,
  l3: L3,
  p: [220, 552, 830, 110],
  p2: [1110, 300, 200, 110],
  s: [880, 300, 170, 198],
} as const;
const RUNS_AT = {
  p: SERVES,
  p2: ["x-as-a-service", 1210, 273],
  s: ["x-as-a-service", 965, 273],
  s2: ["x-as-a-service", 965, 525],
} as const;
batchTests({
  "one under the end of its lane stays there to work with that where another one stands right of it":
    {
      from: drawn(RUNS, RUNS_AT),
      ops: [remove("int_s"), work("s", "l1")],
      teams: {},
      reads: "p > l1 l2 l3 s, p2 > l1, l1 - s",
      lines: [
        "collaboration interaction int_s_l1: between team_s and team_l1",
        "seated int_s_l1 on team_l1 and team_s",
      ],
    },
  "and so where a set makes the service a collaboration": {
    from: drawn(RUNS, RUNS_AT),
    ops: [set("int_s", "collaboration")],
    teams: {},
    reads: "p > l1 l2 l3 s, p2 > l1, l1 - s",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "seated int_s on team_l1 and team_s",
    ],
  },
  "one that served a lane and works with the next stands beside both once it works with both": {
    from: BETWEEN,
    ops: [remove("int_s"), work("s", "l1")],
    teams: { l1: [220, 150, 600, 96], s: [880, 150, 170, 222] },
    reads: "l1 - s, l2 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "narrowed team_l1, as team_s no longer stands under its end",
      "resized team_s to the teams it works with",
      "re-seated int_w on team_l2 and team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "it reaches down to the platform where a lane comes in the same batch": {
    from: drawn(RUNS, RUNS_AT),
    ops: [remove("int_s"), work("s", "l1"), add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 830, 110], s: [880, 300, 170, 324] },
    reads: "p > l1 l2 l3 l4 s, p2 > l1, l1 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "resized team_s to the room over team_p",
      "re-seated int_s2 on team_s and team_p",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and where the lowest lane goes below the platform to work with that": {
    from: drawn(RUNS, RUNS_AT),
    ops: [remove("int_s"), work("s", "l1"), remove("int_p"), work("l3", "p"), use("p", "l2")],
    teams: {
      l2: [220, 336, 600, 96],
      l3: [220, 650, 600, 96],
      p: [220, 486, 830, 110],
      s: [880, 300, 170, 132],
    },
    reads: "p > l2 s, p2 > l1, l1 - s, l3 - p",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "collaboration interaction int_l3_p: between team_l3 and team_p",
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p no longer serves team_l1 and team_l3, stacked over it before",
      "moved team_l2 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "resized team_s to the room over team_p",
      "re-seated int_s2 on team_s and team_p",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_l3_p on team_p and team_l3",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
});

test("it does so with a triangle on the page that sits on no team", async () => {
  const from = drawn(RUNS, { ...RUNS_AT, x: ["collaboration", 1500, 500] });
  const { text } = await TOPOLOGY.apply(from, [remove("int_s"), work("s", "l1")]);
  assert.deepEqual(parsed(text).nodes, parsed(from).nodes);
});
