/**
 * The teams that work with a team at the lanes and with none of these themselves
 * (src/engine/side-mates.ts): they go along with it, or stand beyond it.
 */
import {
  add,
  batchTests,
  help,
  refusalTests,
  remove,
  retype,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES } from "./lane-fixtures.js";

/** an enabling team that helps a subsystem which works with no lane, below it and beside it */
const BELOW = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], e: [40, 150, 120, 200], s: [15, 404, 170, 150] },
  { e: ["facilitating", 100, 377] },
);
const LEVEL = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], s: [880, 186, 170, 150], e: [1110, 161, 120, 200] },
  { e: ["facilitating", 1080, 261] },
);
/** the same with a subsystem that works with a lane */
const SEATED = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], s: [880, 249, 170, 150], e: [1110, 264, 120, 120] },
  { s: ["collaboration", 850, 324], e: ["facilitating", 1080, 324] },
);
/** a team that was a lane, over the platform still, with one that helps it */
const WAS_LANE = drawn(
  { l1: L1, s: [220, 306, 600, 96], p: [220, 456, 600, 110], e: [40, 294, 120, 120] },
  { p: ["x-as-a-service", 520, 429], e: ["facilitating", 190, 354] },
);
const LEFT = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 110], e: [40, 138, 120, 120], s: [15, 312, 170, 150] },
  { e: ["facilitating", 190, 198], s: ["facilitating", 100, 285] },
);
batchTests({
  "one beside a team of an odd height stands on whole pixels": {
    from: drawn({ l1: L1, s: [880, 123, 170, 151] }, { s: ["collaboration", 850, 198] }),
    ops: [add("s2"), work("s2", "s")],
    teams: { s2: [1110, 124, 170, 150] },
    reads: "l1 - s, s - s2",
    lines: [
      "collaboration interaction int_s2_s: between team_s2 and team_s",
      "placed team_s2 right of team_s",
      "seated int_s2_s on team_s and team_s2",
    ],
  },
  "one below a team that is to stand beside a lane goes beyond it": {
    from: BELOW,
    ops: [work("s", "l1")],
    teams: {
      e: [1110, 138, 120, 120],
      s: [880, 123, 170, 150],
    },
    reads: "e ~ s, l1 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "re-seated int_e on team_s and team_e",
      "moved team_s right of team_l1",
      "moved team_e right of team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one level with it goes along": {
    from: LEVEL,
    ops: [work("s", "l1")],
    teams: {
      e: [1110, 138, 120, 120],
      s: [880, 123, 170, 150],
    },
    reads: "e ~ s, l1 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "moved team_s right of team_l1",
      "moved team_e right of team_s",
      "re-seated int_e on team_s and team_e",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one of a team under the end of the lane that it serves": {
    from: BELOW,
    ops: [use("s", "l1")],
    teams: {
      e: [1110, 315, 120, 120],
      l1: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "e ~ s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "re-seated int_e on team_s and team_e",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "moved team_e right of team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one of a team over the end of the platform": {
    from: BELOW,
    ops: [use("p", "s")],
    teams: {
      e: [1110, 264, 120, 120],
      p: [220, 426, 830, 110],
      s: [880, 249, 170, 150],
    },
    reads: "p > s, e ~ s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "re-seated int_e on team_s and team_e",
      "moved team_s right of team_l2, over the end of team_p",
      "widened team_p under team_s",
      "moved team_e right of team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one left of the lanes": {
    from: LEVEL,
    ops: [help("e", "l1")],
    teams: {
      e: [40, 138, 120, 120],
      s: [-190, 123, 170, 150],
    },
    reads: "e ~ l1, e ~ s",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "moved team_e left of team_l1",
      "moved team_s left of team_e",
      "re-seated int_e on team_s and team_e",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "those that work with it stand one below the other, and the next one beyond them": {
    from: SEATED,
    ops: [add("e2"), help("e2", "s"), add("s2"), work("s2", "e2")],
    teams: {
      e: [1110, 189, 120, 120],
      e2: [1110, 339, 120, 120],
      s2: [1290, 249, 170, 150],
    },
    reads: "e ~ s, e2 - s2, e2 ~ s, l2 - s",
    lines: [
      "facilitating interaction int_e2_s: between team_e2 and team_s",
      "collaboration interaction int_s2_e2: between team_s2 and team_e2",
      "moved team_e right of team_s",
      "placed team_e2 right of team_s",
      "placed team_s2 right of team_e2",
      "re-seated int_e on team_s and team_e",
      "seated int_e2_s on team_s and team_e2",
      "seated int_s2_e2 on team_e2 and team_s2",
    ],
  },
  "one that a hint has elsewhere stays out of that": {
    from: SEATED,
    ops: [add("e2", { below: "team_s" }), help("e2", "s")],
    teams: {
      e2: [905, 453, 120, 200],
    },
    reads: "e ~ s, e2 ~ s, l2 - s",
    lines: [
      "facilitating interaction int_e2_s: between team_e2 and team_s",
      "placed team_e2 below team_s",
      "seated int_e2_s on team_s and team_e2",
    ],
  },
  "it goes down with the team at the lanes": {
    from: SEATED,
    ops: [add("l3", { above: "team_l1" })],
    teams: {
      e: [1110, 390, 120, 120],
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 552, 600, 110],
      s: [880, 375, 170, 150],
    },
    reads: "e ~ s, l2 - s",
    lines: [
      "placed team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved team_e down with the lanes",
      "moved int_e with team_s and team_e",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "it goes right with the team at the end of a lane": {
    from: SEATED,
    ops: [add("s2"), use("s2", "l2")],
    teams: {
      e: [1340, 264, 120, 120],
      l2: [220, 276, 830, 96],
      s: [1110, 249, 170, 150],
      s2: [880, 426, 170, 150],
    },
    reads: "e ~ s, l2 - s, s2 > l2",
    lines: [
      "x-as-a-service interaction int_s2_l2: team_s2 provides to team_l2",
      "placed team_s2 under team_l2",
      "widened team_l2 over team_s2",
      "moved team_s right with the end of team_l2",
      "moved team_e right with the lanes",
      "moved int_e with team_s and team_e",
      "re-seated int_s on team_l2 and team_s",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "it goes along where the team grows over two lanes": {
    from: SEATED,
    ops: [work("s", "l1")],
    teams: {
      e: [1110, 201, 120, 120],
      s: [880, 150, 170, 222],
    },
    reads: "e ~ s, l1 - s, l2 - s",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "resized team_s to the teams it works with",
      "moved team_e up with the lanes",
      "re-seated int_e on team_s and team_e",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and beyond it where it stood in the way of that": {
    from: LEFT,
    ops: [help("e", "p")],
    teams: {
      e: [40, 276, 120, 260],
      l1: [220, 276, 600, 96],
      l2: [220, 150, 600, 96],
      s: [-190, 331, 170, 150],
    },
    reads: "e ~ l1, e ~ p, e ~ s",
    lines: [
      "facilitating interaction int_e_p: between team_e and team_p",
      "re-seated int_s on team_s and team_e",
      "moved team_l2 up with the lanes",
      "moved team_l1 down with the lanes",
      "resized team_e to the teams it works with",
      "moved team_s left of team_e",
      "re-seated int_e on team_e and team_l1",
      "seated int_e_p on team_e and team_p",
    ],
  },
  "it goes to the other side with it": {
    from: SEATED,
    ops: [add("s2", { rightOf: "team_l2" }), work("s2", "l2")],
    teams: {
      e: [-190, 264, 120, 120],
      s: [-10, 249, 170, 150],
      s2: [880, 249, 170, 150],
    },
    reads: "e ~ s, l2 - s, l2 - s2",
    lines: [
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "re-seated int_e on team_e and team_s",
      "re-seated int_s on team_s and team_l2",
      "placed team_s2 right of team_l2",
      "moved team_s left of team_l2, out of the way of team_s2",
      "moved team_e left of team_s",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "one above it goes along too": {
    from: drawn(
      { ...LANES, p: P, e: [40, 284, 120, 80], s: [40, 150, 120, 80] },
      { p: SERVES, e: ["facilitating", 190, 324], w: ["collaboration", 100, 257] },
    ),
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      e: [40, 410, 120, 80],
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
      s: [40, 276, 120, 80],
    },
    reads: "p > l1 l2 l3 l4, e - s, e ~ l2",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_e down with the lanes",
      "moved team_s down with the lanes",
      "moved int_e with team_e and team_l2",
      "moved int_p with team_l3 and team_p",
      "moved int_w with team_s and team_e",
    ],
  },
  "one of a team that goes down with the platform goes down once": {
    from: WAS_LANE,
    ops: [add("l2")],
    teams: {
      e: [40, 420, 120, 120],
      l2: [220, 276, 600, 96],
      p: [220, 582, 600, 110],
      s: [220, 432, 600, 96],
    },
    reads: "p > s, e ~ s",
    lines: [
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved team_e down with the lanes",
      "moved int_e with team_e and team_s",
      "moved int_p with team_s and team_p",
    ],
  },
  "a team that a platform serves no more, as its lane went, comes to another one": {
    from: THREE,
    ops: [remove("team_l3"), retype("p", "enabling"), use("p", "l2")],
    teams: {
      l2: [220, 276, 1260, 96],
      p: [880, 426, 600, 110],
    },
    reads: "p > l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team team_p: platform -> enabling",
      "team_p no longer serves team_l1, stacked over it before",
      "moved team_p under team_l2",
      "widened team_l2 over team_p",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "one that worked with nobody comes to it": {
    from: drawn(
      { l1: L1, s: [880, 123, 170, 150], e: [-60, 150, 120, 200] },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [help("e", "s")],
    teams: {
      e: [1110, 138, 120, 120],
    },
    reads: "e ~ s, l1 - s",
    lines: [
      "facilitating interaction int_e_s: between team_e and team_s",
      "moved team_e right of team_s",
      "seated int_e_s on team_s and team_e",
    ],
  },
  "one that stands beyond it already stays there": {
    from: drawn(
      { l1: L1, s: [880, 123, 170, 150], e: [1120, 160, 120, 120] },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [help("e", "s")],
    teams: {},
    reads: "e ~ s, l1 - s",
    lines: [
      "facilitating interaction int_e_s: between team_e and team_s",
      "seated int_e_s on team_s and team_e",
    ],
  },
  "one that worked with another team comes with that": {
    from: drawn(
      { l1: L1, s: [880, 123, 170, 150], e: [40, 400, 120, 120], s2: [220, 390, 170, 150] },
      { s: ["collaboration", 850, 198], e: ["facilitating", 190, 460] },
    ),
    ops: [work("s2", "s")],
    teams: {
      e: [1340, 138, 120, 120],
      s2: [1110, 123, 170, 150],
    },
    reads: "e ~ s2, l1 - s, s - s2",
    lines: [
      "collaboration interaction int_s2_s: between team_s2 and team_s",
      "re-seated int_e on team_s2 and team_e",
      "moved team_s2 right of team_s",
      "moved team_e right of team_s2",
      "seated int_s2_s on team_s and team_s2",
    ],
  },
  "two beyond a low team stand so far apart that both have their seats on it": {
    from: drawn(
      { l1: L1, e: [40, 138, 120, 120], e2: [-140, 138, 120, 120], s: [880, 123, 170, 150] },
      { e: ["facilitating", 190, 198], e2: ["facilitating", 10, 198] },
    ),
    ops: [help("e", "s")],
    teams: {
      e2: [-140, 39, 120, 120],
      s: [-190, 207, 170, 150],
    },
    reads: "e ~ e2, e ~ l1, e ~ s",
    lines: [
      "facilitating interaction int_e_s: between team_e and team_s",
      "moved team_e2 left of team_e",
      "moved team_s left of team_e",
      "re-seated int_e2 on team_e2 and team_e",
      "seated int_e_s on team_s and team_e",
    ],
  },
  "one drawn into a lane stays there when the team that it works with moves": {
    from: drawn(
      {
        l1: [220, 150, 600, 108],
        l2: [220, 288, 600, 96],
        s2: [690, 154, 110, 100],
        s: [880, 129, 170, 255],
      },
      { s: ["collaboration", 840, 204], s2: ["collaboration", 850, 336] },
    ),
    ops: [add("p"), use("p", "l2")],
    teams: {
      l2: [220, 348, 600, 96],
      p: [220, 498, 600, 110],
      s: [880, 189, 170, 255],
    },
    reads: "p > l2, l2 - s, s - s2, s2 in l1",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "moved team_l2 down with the lanes",
      "placed team_p under team_l2",
      "moved team_s down with the lanes",
      "team_p serves team_l2 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "re-seated int_s on team_s2 and team_s",
      "moved int_s2 with team_l2 and team_s",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "a new one comes beyond a team in the grouping of its lane": {
    from: drawn(
      { s0: [0, 110, 860, 180], l1: L1, e: [40, 138, 120, 120] },
      { e: ["facilitating", 190, 198] },
    ),
    ops: [add("s"), help("e", "s")],
    teams: {
      s: [-190, 123, 170, 150],
    },
    reads: "e ~ l1, e ~ s, e in s0, l1 in s0",
    lines: [
      "facilitating interaction int_e_s: between team_e and team_s",
      "placed team_s left of team_e",
      "seated int_e_s on team_s and team_e",
    ],
  },
  "a second one of a team moves the first, so that both have their seats": {
    from: drawn(
      { l1: L1, e: [40, 138, 120, 120], s: [-190, 123, 170, 150], s2: [880, 123, 170, 150] },
      { e: ["facilitating", 190, 198], s: ["facilitating", 10, 198] },
    ),
    ops: [help("e", "s2")],
    teams: {
      s: [-190, 24, 170, 150],
      s2: [-190, 222, 170, 150],
    },
    reads: "e ~ l1, e ~ s, e ~ s2",
    lines: [
      "facilitating interaction int_e_s2: between team_e and team_s2",
      "moved team_s left of team_e",
      "moved team_s2 left of team_e",
      "re-seated int_s on team_s and team_e",
      "seated int_e_s2 on team_s2 and team_e",
    ],
  },
  "two connects bring a team to one beside a lane, and its own along": {
    from: drawn(
      {
        l1: L1,
        s: [880, 123, 170, 150],
        e2: [40, 138, 120, 120],
        e: [-140, 138, 120, 120],
        s2: [1110, 123, 170, 150],
      },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [help("e2", "s"), help("e2", "e")],
    teams: {
      e: [1290, 138, 120, 120],
      e2: [1110, 138, 120, 120],
      s2: [1470, 123, 170, 150],
    },
    reads: "e ~ e2, e2 ~ s, l1 - s",
    lines: [
      "facilitating interaction int_e2_s: between team_e2 and team_s",
      "facilitating interaction int_e2_e: between team_e2 and team_e",
      "moved team_e2 right of team_s",
      "moved team_e right of team_e2",
      "moved team_s2 right, out of the way of team_e2",
      "seated int_e2_s on team_s and team_e2",
      "seated int_e2_e on team_e2 and team_e",
    ],
  },
  "two new ones of a team stand in the order of the batch": {
    from: drawn({ l1: L1 }),
    ops: [add("e"), add("e2"), add("s"), help("e2", "s"), use("s", "l1"), help("e", "s")],
    teams: {
      e2: [1110, 240, 120, 120],
      e: [1110, 390, 120, 120],
      l1: [220, 150, 830, 96],
      s: [880, 300, 170, 150],
    },
    reads: "e ~ s, e2 ~ s, s > l1",
    lines: [
      "facilitating interaction int_e2_s: between team_e2 and team_s",
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "facilitating interaction int_e_s: between team_e and team_s",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "placed team_e2 right of team_s",
      "placed team_e right of team_s",
      "seated int_e2_s on team_s and team_e2",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_e_s on team_s and team_e",
    ],
  },
  "one goes under the end of a lane past the team that stood there with another": {
    from: drawn(
      {
        l1: [220, 150, 830, 96],
        s: [880, 300, 170, 150],
        e2: [1110, 315, 120, 120],
        e: [40, 138, 120, 120],
      },
      {
        s: ["x-as-a-service", 965, 273],
        e2: ["facilitating", 1080, 375],
        e: ["facilitating", 190, 198],
      },
    ),
    ops: [{ op: "set", id: "int_e", set: { mode: "x-as-a-service" } }],
    teams: {
      e: [1290, 300, 120, 120],
      l1: [220, 150, 1190, 96],
    },
    reads: "e > l1, e2 ~ s, s > l1",
    lines: [
      "x-as-a-service interaction int_e: mode facilitating -> x-as-a-service",
      "moved team_e under team_l1",
      "widened team_l1 over team_e",
      "seated int_e on team_l1 and team_e",
    ],
  },
  "the team at the lanes went out of the way, and those beyond it go along": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        s: [880, 123, 170, 150],
        e: [1110, 138, 120, 120],
        e2: [40, 264, 120, 120],
      },
      {
        s: ["collaboration", 850, 198],
        e: ["facilitating", 1080, 198],
        e2: ["facilitating", 190, 324],
      },
    ),
    ops: [add("s2"), work("s2", "l1"), work("s2", "l2")],
    teams: {
      e: [-190, 138, 120, 120],
      s: [-10, 148, 170, 100],
      s2: [880, 150, 170, 222],
    },
    reads: "e ~ s, e2 ~ l2, l1 - s, l1 - s2, l2 - s2",
    lines: [
      "collaboration interaction int_s2_l1: between team_s2 and team_l1",
      "collaboration interaction int_s2_l2: between team_s2 and team_l2",
      "re-seated int_e on team_e and team_s",
      "re-seated int_s on team_s and team_l1",
      "placed team_s2 right of team_l1 and team_l2",
      "moved team_s left of team_l1, out of the way of team_s2",
      "moved team_e left of team_s",
      "seated int_s2_l1 on team_l1 and team_s2",
      "seated int_s2_l2 on team_l2 and team_s2",
    ],
  },
  "two teams that both get lower keep what is between them in their middle": {
    from: drawn(
      {
        e2: [40, 150, 120, 200],
        e: [-140, 150, 120, 200],
        l1: [220, 150, 600, 96],
        l2: [220, 276, 600, 96],
      },
      { i1: ["facilitating", 10, 250] },
    ),
    ops: [work("l1", "e2", "facilitating")],
    teams: {
      e: [-140, 138, 120, 120],
      e2: [40, 138, 120, 120],
    },
    reads: "e ~ e2, e2 ~ l1",
    lines: [
      "facilitating interaction int_l1_e2: between team_l1 and team_e2",
      "moved team_e2 left of team_l1",
      "moved team_e left of team_e2",
      "re-seated int_i1 on team_e and team_e2",
      "seated int_l1_e2 on team_e2 and team_l1",
    ],
  },
  "those that hang on a team beside the lanes go out of the way of a new lane": {
    from: drawn(
      {
        s2: [220, 150, 600, 96],
        l1: [220, 306, 600, 96],
        e: [40, 150, 120, 252],
        s: [880, 123, 170, 150],
      },
      {
        i1: ["facilitating", 190, 198],
        i2: ["facilitating", 190, 354],
        i7: ["collaboration", 850, 198],
      },
    ),
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      e: [40, 276, 120, 252],
      l1: [220, 432, 600, 96],
      l4: [220, 306, 600, 96],
      s: [-850, 327, 170, 150],
      s2: [-620, 354, 600, 96],
    },
    reads: "e ~ l1, e ~ s2, s - s2",
    lines: [
      "re-seated int_i1 on team_s2 and team_e",
      "re-seated int_i7 on team_s and team_s2",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_e down with the lanes",
      "moved team_s2 left of team_e",
      "moved team_s left of team_s2",
      "team_e also stands beside team_l4, which it does not work with",
      "moved int_i2 with team_e and team_l1",
    ],
  },
  "two beside a team go down with it, each past where the other stood": {
    from: drawn(
      {
        e2: [40, 264, 120, 120],
        e: [-140, 165, 120, 120],
        l1: L2,
        p: [220, 426, 600, 110],
        s: [-190, 333, 170, 150],
      },
      { a: ["facilitating", 10, 275], b: ["facilitating", 10, 359] },
    ),
    ops: [help("e2", "p")],
    teams: {
      e: [-140, 322, 120, 120],
      e2: [40, 421, 120, 120],
      s: [-190, 490, 170, 150],
    },
    reads: "e ~ e2, e2 ~ p, e2 ~ s",
    lines: [
      "facilitating interaction int_e2_p: between team_e2 and team_p",
      "moved team_e2 left of team_p",
      "moved team_e left of team_e2",
      "moved team_s left of team_e2",
      "moved int_a with team_e and team_e2",
      "moved int_b with team_s and team_e2",
      "seated int_e2_p on team_e2 and team_p",
    ],
  },
  "and with a lane that comes over theirs": {
    from: drawn(
      { e2: [40, 150, 120, 200], e: [-140, 100, 120, 120], l1: L1, s: [-190, 250, 170, 150] },
      { a: ["facilitating", 10, 185], b: ["facilitating", 190, 198], c: ["facilitating", 10, 300] },
    ),
    ops: [add("l2", { above: "team_l1" })],
    teams: {
      e: [-140, 226, 120, 120],
      e2: [40, 276, 120, 200],
      l1: [220, 276, 600, 96],
      l2: [220, 150, 600, 96],
      s: [-190, 376, 170, 150],
    },
    reads: "e ~ e2, e2 ~ l1, e2 ~ s",
    lines: [
      "placed team_l2 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_e2 down with the lanes",
      "moved team_e down with the lanes",
      "moved team_s down with the lanes",
      "moved int_a with team_e and team_e2",
      "moved int_b with team_e2 and team_l1",
      "moved int_c with team_s and team_e2",
    ],
  },
  "a team over a lane and left of a platform has another one on its left": {
    from: drawn(
      {
        e2: [150, -29, 120, 120],
        l1: [220, 150, 600, 96],
        p: [330, -34, 380, 130],
        s2: [1110, 123, 170, 150],
      },
      { i2: ["facilitating", 245, 121], i3: ["facilitating", 300, 31] },
    ),
    ops: [work("s2", "e2", "facilitating")],
    teams: {
      s2: [-80, -44, 170, 150],
    },
    reads: "e2 ~ l1, e2 ~ p, e2 ~ s2",
    lines: [
      "facilitating interaction int_s2_e2: between team_s2 and team_e2",
      "moved team_s2 left of team_e2",
      "seated int_s2_e2 on team_s2 and team_e2",
    ],
  },
});

refusalTests({});

refusalTests({
  "a team that works with one at the lanes comes to none itself": {
    from: SEATED,
    ops: [help("e", "l1")],
    message: "op 0 (connect): team_e and team_l1 do not face each other; leave this connect out",
  },
  "two that work with one lane do not come to each other": {
    from: drawn(
      { l1: L1, l2: L2, e: [40, 138, 120, 120], e2: [40, 264, 120, 120] },
      { e: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    ops: [work("e", "e2")],
    message:
      "op 0 (connect): int_e already sits where int_e_e2 would sit between team_e and team_e2; remove int_e first",
  },
  "a new team does not reach one of two over a platform past the other": {
    from: drawn({ l1: L1 }),
    ops: [add("p"), add("e"), add("s"), add("s2"), use("p", "s"), use("p", "s2"), help("e", "s")],
    message:
      'op 6 (connect): team_e and team_s do not face each other: team_s2 lies between them; send instead {"op":"move","ids":["team_e"],"above":"team_s"}, then this connect again',
  },
  "a new one under a lane that stands on a subsystem as wide as a platform": {
    from: drawn(
      { l1: [220, 150, 600, 96], s2: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { i3: ["x-as-a-service", 520, 273], i4: ["x-as-a-service", 965, 287] },
    ),
    ops: [add("s3"), use("s3", "l1")],
    message: "the lanes that this batch asks for would put team_l1 on team_s",
  },
  "the lane that an enabling team helps becomes a subsystem, and that team serves the next": {
    from: drawn(
      {
        e: [40, 150, 120, 570],
        l1: [220, 150, 600, 96],
        l2: [220, 276, 600, 96],
        p2: [220, 590, 380, 130],
      },
      { i1: ["facilitating", 190, 198], i2: ["facilitating", 190, 655] },
    ),
    ops: [retype("l1", "complicated-subsystem"), use("e", "l2")],
    message:
      "the lanes that this batch asks for would part int_i2 from team_p2 and team_e; remove int_i2 first",
  },
  "a new enabling team for a lane and for the subsystem over it that runs along it": {
    from: drawn(
      { l1: [220, 276, 600, 96], s: [220, 150, 830, 96], s2: [880, 300, 170, 150] },
      { i1: ["collaboration", 850, 336], i3: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("e"), work("e", "l1", "facilitating"), work("e", "s", "facilitating")],
    message: "op 2 (connect): team_e and team_s do not face each other; leave this connect out",
  },
  "a new one for two that work with each other": {
    from: drawn(
      {
        l1: [337, 276, 400, 96],
        e2: [337, 402, 400, 96],
        e: [157, 390, 120, 120],
        p: [337, 552, 200, 130],
      },
      { i1: ["facilitating", 307, 450], i2: ["x-as-a-service", 437, 525] },
    ),
    ops: [add("s"), work("s", "e2"), work("s", "e")],
    message:
      "op 2 (connect): team_s and team_e do not face each other: their gap is wider than the interaction; leave this connect out",
  },
  "a new one whose hint finds no place, for two that stand beside the lanes": {
    from: drawn(
      {
        e2: [40, 150, 120, 200],
        l1: L1,
        l2: L2,
        s: [880, 123, 170, 150],
        s2: [1110, 186, 170, 150],
      },
      { a: ["facilitating", 850, 198] },
    ),
    ops: [add("e3", { rightOf: "team_e2" }), help("e3", "s2"), help("e3", "s"), help("e3", "l1")],
    message:
      "op 2 (connect): team_e3 and team_s do not face each other: team_s2 lies between them; leave this connect out",
  },
});
