/**
 * The groupings that a person drew around lanes in a batch (src/engine/lane-groups.ts): no lane or
 * platform of a stack, they go and grow with the lanes in them, and what comes between these
 * stands in them too. A team may work with the whole of one, and one that loses its last lane stays.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, help, move, remove, retype, use, work } from "./lane-batches.js";
import { AREA_SERVES, AREA_TEAMS, drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** two lanes in a grouping, their platform under it */
const AREA = drawn(
  { p9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 426, 600, 110] },
  { p: ["x-as-a-service", 520, 399] },
);
/** the platform in it too, and one that has room for a platform */
const WHOLE = drawn(
  { p9: [200, 130, 640, 426], l1: L1, l2: L2, p: [220, 426, 600, 110] },
  { p: ["x-as-a-service", 520, 399] },
);
const EMPTIED = drawn({ p9: [200, 130, 640, 426], l1: L1, l2: L2 });
/** the grouping is a stream-aligned team */
const VALUE = drawn(
  { l9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 426, 600, 110] },
  { p: ["x-as-a-service", 520, 399] },
);
/** three lanes and their platform, an enabling team beside the grouping */
const HELPED = drawn(
  { p9: [200, 130, 640, 552], ...LANES, p: P, e: [40, 150, 120, 222] },
  { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
);
/** two of three lanes in it */
const PART = drawn({ p9: [200, 130, 640, 262], ...LANES, p: P }, { p: SERVES });
/** two lanes in a grouping with the enabling team beside the first */
const HELPER = drawn(
  { p9: [20, 130, 820, 262], l1: L1, l2: L2, e: [40, 150, 120, 96] },
  { e: ["facilitating", 190, 198] },
);
/** a stream-aligned one around the first of two lanes */
const UPPER = drawn(
  { l9: [208, 138, 624, 120], l1: L1, l2: L2, p: [220, 426, 600, 110] },
  { p: ["x-as-a-service", 520, 399] },
);
const NESTED = drawn(
  { p3: [180, 110, 680, 466], p9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 426, 600, 110] },
  { p: ["x-as-a-service", 520, 399] },
);
/** a stack over another one in a grouping */
const TWO = drawn(
  {
    l1: L1,
    l2: L2,
    p: [220, 426, 600, 110],
    p9: [200, 636, 640, 262],
    l3: [220, 656, 600, 96],
    l5: [220, 782, 600, 96],
    p4: [220, 932, 600, 110],
  },
  { p: ["x-as-a-service", 520, 399], q: ["x-as-a-service", 520, 905] },
);

/** a stream-aligned one that the platform serves as a whole */
const SERVED = drawn(
  { l9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 446, 600, 110] },
  { p: ["x-as-a-service", 520, 419] },
);
/** and that an enabling team helps as a whole */
const COACHED = drawn(
  {
    l9: [200, 130, 640, 262],
    l1: L1,
    l2: L2,
    p: [220, 446, 600, 110],
    e: [20, 201, 120, 120],
  },
  { p: ["x-as-a-service", 520, 419], e: ["facilitating", 170, 261] },
);
/** an enabling team beside the first lane, over the edge of the grouping */
const AIDED = drawn(
  {
    l9: [180, 130, 680, 262],
    l1: L1,
    l2: L2,
    p: [220, 426, 600, 110],
    e: [40, 150, 120, 96],
  },
  { p: ["x-as-a-service", 520, 399], e: ["facilitating", 180, 198] },
);
/** the only lane of a grouping */
const ALONE = drawn(
  { l9: [200, 130, 640, 136], l1: L1, p: [220, 300, 600, 110] },
  { p: ["x-as-a-service", 520, 273] },
);
/** two areas of two lanes, each in a grouping */
const AREAS = drawn(
  { l8: [205, 135, 630, 252], l9: [205, 417, 630, 252], ...AREA_TEAMS },
  { p: AREA_SERVES },
);
/** the two lanes in the middle of four in one */
const MIDDLE = drawn(
  {
    l9: [208, 264, 624, 246],
    ...LANES,
    l4: [220, 528, 600, 96],
    p: [220, 678, 600, 110],
  },
  { p: ["x-as-a-service", 520, 651] },
);
/** four lanes in one, and the same with a team outside that works with the third */
const AROUND = { p9: [200, 130, 640, 514], ...LANES, l4: [220, 528, 600, 96] } as const;
const ALL = drawn({ ...AROUND, p: [220, 678, 600, 110] }, { p: ["x-as-a-service", 520, 651] });
const BUSY = drawn({ ...AROUND, s: [880, 375, 170, 150] }, { s: ["collaboration", 850, 450] });
/** two lanes in one that no platform serves, a subsystem under the end of the lower one */
const PAST = drawn(
  {
    l9: [200, 130, 870, 262],
    l1: L1,
    l2: [220, 276, 830, 96],
    p: [220, 426, 600, 110],
    s: [880, 426, 170, 150],
  },
  { s: ["x-as-a-service", 965, 399] },
);
/** a platform under three lanes, a wide team drawn into it */
const INNER = drawn({ ...LANES, p: [220, 552, 600, 260], l9: [260, 702, 520, 90] }, { p: SERVES });

batchTests({
  "a team that comes under the end of a lane over a grouping makes no room below that": {
    from: drawn(
      {
        l1: L1,
        p9: [200, 256, 640, 136],
        l2: L2,
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
      },
      { p: ["x-as-a-service", 520, 585] },
    ),
    ops: [add("s"), use("s", "l1")],
    teams: { l1: [220, 150, 830, 96], s: [880, 300, 170, 150] },
    reads: "p > l3, s > l1, l2 in p9",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a new platform that works with a lane of a grouping stands beside that, out of the grouping": {
    from: AREA,
    ops: [add("p2"), work("p2", "l1")],
    teams: { p2: [880, 133, 380, 130] },
    reads: "p > l1 l2, l1 - p2, l1 in p9, l2 in p9",
    lines: [
      "collaboration interaction int_p2_l1: between team_p2 and team_l1",
      "placed team_p2 right of team_l1",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "a new lane with the id of the one that a grouping lost goes on with the others": {
    from: drawn(
      { p9: [200, 256, 640, 300], l1: L1, l2: L2, p: [220, 426, 600, 110] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [remove("team_l2"), add("l2")],
    teams: {
      p: [220, 552, 600, 110],
      p9: [200, 382, 640, 300],
    },
    reads: "p in p9",
    lines: [
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "moved team_p9 down with the lanes",
      "no lane stands in team_p9 any more",
    ],
  },
  "a new lane that a platform is to serve goes below a grouping which would come on a team there": {
    from: PAST,
    ops: [add("l3"), use("p", "l3")],
    teams: {
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l3, s > l2, l1 in l9, l2 in l9",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "and a line says so where a hint puts it beside a lane of that": {
    from: PAST,
    ops: [add("l3", { below: "team_l2" }), use("p", "l3")],
    teams: {
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l3, s > l2, l1 in l9, l2 in l9",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "team_l9 is not drawn around team_l3",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "the lanes below a gap make room for a grouping that goes around a new team under the end of a lane":
    {
      from: drawn(
        {
          l9: [208, 138, 624, 246],
          ...{ l1: L1, l2: L2, l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
        },
        { p: ["x-as-a-service", 520, 585] },
      ),
      ops: [add("s"), use("s", "l1")],
      teams: {
        l1: [220, 150, 830, 96],
        l3: [220, 540, 600, 96],
        l9: [208, 138, 854, 324],
        p: [220, 690, 600, 110],
        s: [880, 300, 170, 150],
      },
      reads: "p > l3, s > l1, l1 in l9, l2 in l9, s in l9",
      lines: [
        "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "placed team_s under team_l1",
        "widened team_l1 over team_s",
        "resized team_l9 to the lanes in it",
        "team_l9 is drawn around team_s too now",
        "moved int_p with team_l3 and team_p",
        "seated int_s_l1 on team_l1 and team_s",
      ],
    },
  "and stay where they are in the grouping": {
    from: drawn(
      {
        l9: [200, 130, 640, 448],
        ...{ l1: L1, l2: L2, l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
      },
      { p: ["x-as-a-service", 520, 585] },
    ),
    ops: [add("s"), use("s", "l1")],
    teams: { l1: [220, 150, 830, 96], l9: [200, 130, 870, 448], s: [880, 300, 170, 150] },
    reads: "p > l3, s > l1, l1 in l9, l2 in l9, l3 in l9, s in l9",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a new lane between two of a grouping stands in it, which grows with them": {
    from: AREA,
    ops: [add("l4", { below: "team_l1" })],
    teams: {
      l2: [220, 402, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 552, 600, 110],
      p9: [200, 130, 640, 388],
    },
    reads: "p > l1 l2 l4, l1 in p9, l2 in p9, l4 in p9",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l4 too now",
      "moved int_p with team_l2 and team_p",
    ],
  },
  "and one below the lowest, for the platform under it": {
    from: AREA,
    ops: [add("l4"), use("p", "l4")],
    teams: { l4: [220, 402, 600, 96], p: [220, 552, 600, 110], p9: [200, 130, 640, 388] },
    reads: "p > l1 l2 l4, l1 in p9, l2 in p9, l4 in p9",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l4 too now",
    ],
  },
  "and one below the lowest where the grouping is around the lower lanes alone": {
    from: drawn(
      { l9: [208, 390, 624, 246], ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [add("l5")],
    teams: {
      l3: [220, 462, 600, 96],
      l4: [220, 588, 600, 96],
      l5: [220, 714, 600, 96],
      l9: [208, 450, 624, 372],
      p: [220, 864, 600, 110],
    },
    reads: "p > l3 l4 l5, l3 in l9, l4 in l9, l5 in l9",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 too now, stacked over it",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l5 too now",
    ],
  },
  "a grouping of the lanes and their platform": {
    from: WHOLE,
    ops: [add("l4")],
    teams: { l4: [220, 402, 600, 96], p: [220, 552, 600, 110], p9: [200, 130, 640, 552] },
    reads: "p > l1 l2 l4, l1 in p9, l2 in p9, l4 in p9, p in p9",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l4 too now",
    ],
  },
  "a stream-aligned team that is the grouping is no lane of the stack": {
    from: VALUE,
    ops: [add("l4")],
    teams: { l4: [220, 402, 600, 96], l9: [200, 130, 640, 388], p: [220, 552, 600, 110] },
    reads: "p > l1 l2 l4, l1 in l9, l2 in l9, l4 in l9",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l4 too now",
    ],
  },
  "the first lane goes, and the team beside the grouping helps the next one": {
    from: HELPED,
    ops: [remove("team_l1")],
    teams: { e: [40, 264, 120, 120], p9: [200, 256, 640, 426] },
    reads: "p > l2 l3, e ~ l2, l2 in p9, l3 in p9, p in p9",
    lines: ["resized team_p9 to the lanes in it", "resized team_e to the teams it works with"],
  },
  "a new team stands beside the grouping of the lane that it helps": {
    from: AREA,
    ops: [add("e"), help("e", "l2")],
    teams: { e: [40, 264, 120, 120] },
    reads: "p > l1 l2, e ~ l2, l1 in p9, l2 in p9",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e left of team_l2",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "another platform takes the place of the one in the grouping": {
    from: WHOLE,
    ops: [remove("team_p"), add("p2"), use("p2", "l1"), use("p2", "l2")],
    teams: { p2: [220, 426, 600, 110] },
    reads: "p2 > l1 l2, l1 in p9, l2 in p9, p2 in p9",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "placed team_p2 under team_l2",
      "team_p9 is drawn around team_p2 too now",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "new lanes take the place of all that stood in it": {
    from: AREA,
    ops: [remove("team_l1", "team_l2"), add("l4"), add("l5")],
    teams: { l4: [220, 150, 600, 96], l5: [220, 276, 600, 96] },
    reads: "l4 in p9, l5 in p9",
    lines: [
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "team_p9 is drawn around team_l4 and team_l5 too now",
    ],
  },
  "a new lane between one in a grouping and one that is not stands in none": {
    from: PART,
    ops: [add("l4", { below: "team_l2" })],
    teams: { l3: [220, 588, 600, 96], l4: [220, 402, 600, 96], p: [220, 738, 600, 110] },
    reads: "p > l3, l1 in p9, l2 in p9",
    lines: [
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "team_p9 is not drawn around team_l4",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a grouping in another one: both grow": {
    from: NESTED,
    ops: [add("l4", { below: "team_l1" })],
    teams: {
      l2: [220, 402, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 552, 600, 110],
      p3: [180, 110, 680, 592],
      p9: [200, 130, 640, 388],
    },
    reads:
      "p > l1 l2 l4, l1 in p3, l1 in p9, l2 in p3, l2 in p9, l4 in p3, l4 in p9, p in p3, p9 in p3",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "resized team_p3 to the lanes in it",
      "team_p9 is drawn around team_l4 too now",
      "team_p3 is drawn around team_l4 too now",
      "moved int_p with team_l2 and team_p",
    ],
  },
  "a lane that goes beside the others leaves the grouping": {
    from: AREA,
    ops: [move(["l1"], "rightOf", "l2")],
    teams: { l1: [900, 276, 600, 96], p9: [200, 256, 640, 136] },
    reads: "p > l2, l2 in p9",
    lines: [
      "team_p no longer serves team_l1, stacked over it before",
      "resized team_p9 to the lanes in it",
      "moved team_l1 right of team_l2",
    ],
  },
  "a grouping that the batch removes takes no lane in": {
    from: VALUE,
    ops: [remove("team_l9"), add("l4")],
    teams: { l4: [220, 402, 600, 96], p: [220, 552, 600, 110] },
    reads: "p > l1 l2 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
    ],
  },
  "a lane that a move puts between two of a grouping comes into it": {
    from: PART,
    ops: [move(["l3"], "below", "l1")],
    teams: { l2: [220, 402, 600, 96], l3: [220, 276, 600, 96], p9: [200, 130, 640, 388] },
    reads: "p > l1 l2 l3, l1 in p9, l2 in p9, l3 in p9",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l1 and team_l2 too now, stacked over it",
      "moved team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l3 too now",
    ],
  },
  "and one that a move puts below another one goes out of it": {
    from: PART,
    ops: [move(["l1"], "below", "l3")],
    teams: {
      l1: [220, 462, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 336, 600, 96],
      p: [220, 612, 600, 110],
      p9: [200, 130, 640, 136],
    },
    reads: "p > l1 l3, l2 in p9",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p serves team_l1 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is no longer drawn around team_l1",
    ],
  },
  "a grouping goes down with its lanes": {
    from: TWO,
    ops: [add("l4", { below: "team_l1" })],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 782, 600, 96],
      l4: [220, 276, 600, 96],
      l5: [220, 908, 600, 96],
      p: [220, 552, 600, 110],
      p4: [220, 1058, 600, 110],
      p9: [200, 762, 640, 262],
    },
    reads: "p > l1 l2 l4, p4 > l3 l5, l3 in p9, l5 in p9",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_l5 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p4 down with the lanes",
      "moved team_p9 down with the lanes",
      "moved int_p with team_l2 and team_p",
      "moved int_q with team_l5 and team_p4",
    ],
  },
  "a platform comes into a grouping that has room for it under its lanes": {
    from: EMPTIED,
    ops: [add("p"), use("p", "l1"), use("p", "l2")],
    teams: { p: [220, 426, 600, 110] },
    reads: "p > l1 l2, l1 in p9, l2 in p9, p in p9",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "placed team_p under team_l2",
      "team_p9 is drawn around team_p too now",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "and one under a grouping of lanes alone stays outside": {
    from: AREA,
    ops: [remove("team_p"), add("p"), use("p", "l1"), use("p", "l2")],
    teams: {},
    reads: "p > l1 l2, l1 in p9, l2 in p9",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "placed team_p under team_l2",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "a platform that serves a stream-aligned grouping serves the lanes in it: they stay": {
    from: UPPER,
    ops: [add("l3"), use("p", "l3")],
    teams: { l3: [220, 402, 600, 96], p: [220, 552, 600, 110] },
    reads: "p > l2 l3 l9, l1 in l9",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
    ],
  },
  "and what stands for itself moves nothing there": {
    from: UPPER,
    ops: [add("p2")],
    teams: { p2: [208, 590, 380, 130] },
    reads: "p > l2 l9, l1 in l9",
    lines: ["placed team_p2 below the stream-aligned teams, further down where it was free"],
  },
  "a team in the grouping of the lanes gets another one there": {
    from: HELPER,
    ops: [help("e", "l2")],
    teams: { e: [40, 150, 120, 222] },
    reads: "e ~ l1, e ~ l2, e in p9, l1 in p9, l2 in p9",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "resized team_e to the teams it works with",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "a team works with a whole grouping from beside it": {
    from: SERVED,
    ops: [add("e"), help("e", "l9")],
    teams: { e: [20, 201, 120, 120] },
    reads: "p > l9, e ~ l9, l1 in l9, l2 in l9",
    lines: [
      "facilitating interaction int_e_l9: between team_e and team_l9",
      "placed team_e left of team_l9",
      "seated int_e_l9 on team_e and team_l9",
    ],
  },
  "and with one that is a platform": {
    from: AREA,
    ops: [add("e"), help("e", "p9")],
    teams: { e: [20, 201, 120, 120] },
    reads: "p > l1 l2, e ~ p9, l1 in p9, l2 in p9",
    lines: [
      "facilitating interaction int_e_p9: between team_e and team_p9",
      "placed team_e left of team_p9",
      "seated int_e_p9 on team_e and team_p9",
    ],
  },
  "on the other side where a team helps one of its lanes": {
    from: AIDED,
    ops: [add("e2"), help("e2", "l9")],
    teams: { e2: [920, 201, 120, 120] },
    reads: "p > l1 l2, e ~ l1, e2 ~ l9, l1 in l9, l2 in l9",
    lines: [
      "facilitating interaction int_e2_l9: between team_e2 and team_l9",
      "placed team_e2 right of team_l9",
      "seated int_e2_l9 on team_l9 and team_e2",
    ],
  },
  "on the side that a move puts it on": {
    from: AREA,
    ops: [add("e"), move(["e"], "rightOf", "p9"), help("e", "p9")],
    teams: { e: [900, 201, 120, 120] },
    reads: "p > l1 l2, e ~ p9, l1 in p9, l2 in p9",
    lines: [
      "facilitating interaction int_e_p9: between team_e and team_p9",
      "placed team_e right of team_p9",
      "seated int_e_p9 on team_p9 and team_e",
    ],
  },
  "with the lower one of two": {
    from: AREAS,
    ops: [add("e"), help("e", "l9")],
    teams: { e: [25, 483, 120, 120] },
    reads: "p > l3 l4, e ~ l9, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "facilitating interaction int_e_l9: between team_e and team_l9",
      "placed team_e left of team_l9",
      "seated int_e_l9 on team_e and team_l9",
    ],
  },
  "a new lane comes into a grouping that a team works with": {
    from: COACHED,
    ops: [add("l3")],
    teams: { l3: [220, 402, 600, 96], l9: [200, 130, 640, 388], p: [220, 572, 600, 110] },
    reads: "p > l9, e ~ l9, l1 in l9, l2 in l9, l3 in l9",
    lines: [
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l3 too now",
      "re-seated int_p on team_l9 and team_p",
    ],
  },
  "the team that worked with a whole grouping becomes a lane": {
    from: COACHED,
    ops: [retype("e", "stream-aligned")],
    teams: {},
    reads: "p > l9, e ~ l9, l1 in l9, l2 in l9",
    lines: [
      "team team_e: enabling -> stream-aligned",
      "team_e stays beside the lanes, as this batch leaves no other place for all its interactions",
    ],
  },
  "all lanes of a grouping go, and a team works with that": {
    from: AREA,
    ops: [add("e"), help("e", "p9"), remove("team_l1", "team_l2")],
    teams: { e: [20, 201, 120, 120] },
    reads: "e ~ p9",
    lines: [
      "facilitating interaction int_e_p9: between team_e and team_p9",
      "placed team_e left of team_p9",
      "no lane stands in team_p9 any more",
      "seated int_e_p9 on team_e and team_p9",
    ],
  },
  "a platform goes below a grouping of its lanes": {
    from: drawn({ l9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 426, 600, 110] }),
    ops: [move(["p"], "below", "l9")],
    teams: { p: [220, 446, 600, 110] },
    reads: "l1 in l9, l2 in l9",
    lines: ["moved team_p below team_l9"],
  },
  "its edges stay as far from the lanes as each of them was": {
    from: drawn(
      { l9: [190, 110, 700, 312], l1: L1, l2: L2, p: [220, 440, 600, 110] },
      { p: ["x-as-a-service", 520, 406] },
    ),
    ops: [add("l3")],
    teams: { l3: [220, 402, 600, 96], l9: [190, 110, 700, 438], p: [220, 566, 600, 110] },
    reads: "p > l1 l2 l3, l1 in l9, l2 in l9, l3 in l9",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l3 too now",
    ],
  },
  "two new lanes in the place of the two in a grouping stand in it": {
    from: AREA,
    ops: [remove("team_l1", "team_l2"), add("l3"), add("l4"), use("p", "l3"), use("p", "l4")],
    teams: { l3: [220, 150, 600, 96], l4: [220, 276, 600, 96] },
    reads: "p > l3 l4, l3 in p9, l4 in p9",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l3 and team_l4 through int_p, the one triangle of its stack",
      "placed team_l3 above team_l4",
      "placed team_l4 below team_l3",
      "team_p9 is drawn around team_l3 and team_l4 too now",
    ],
  },
  "two lanes of an area change places, and both stay in it": {
    from: AREAS,
    ops: [move(["l4"], "above", "l3")],
    teams: {
      l3: [220, 588, 600, 96],
      l4: [220, 462, 600, 96],
      l9: [205, 447, 630, 252],
      p: [220, 738, 600, 110],
    },
    reads: "p > l3 l4, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "moved team_l4 above team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_l9 down with the lanes",
    ],
  },
  "a move to where a lane stands takes it out of no grouping": {
    from: MIDDLE,
    ops: [move(["l2"], "above", "l3")],
    teams: {},
    reads: "p > l1 l4 l9, l2 in l9, l3 in l9",
    lines: [],
  },
  "all lanes of an area go below another one, with their grouping": {
    from: AREAS,
    ops: [move(["l1", "l2"], "below", "l4")],
    teams: {
      l1: [220, 432, 600, 96],
      l2: [220, 558, 600, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 276, 600, 96],
      l8: [205, 417, 630, 252],
      l9: [205, 135, 630, 252],
    },
    reads: "p > l1 l2, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l1 and team_l2 too now, stacked over it",
      "team_p no longer serves team_l3 and team_l4, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l1 below team_l4",
      "moved team_l2 below team_l4",
      "moved team_l8 down with the lanes",
      "moved team_l9 up with the lanes",
    ],
  },
  "and so they do where each lane of the area has a move of its own": {
    from: AREAS,
    ops: [move(["l1"], "below", "l4"), move(["l2"], "below", "l1")],
    teams: {
      l1: [220, 432, 600, 96],
      l2: [220, 558, 600, 96],
      l3: [220, 150, 600, 96],
      l4: [220, 276, 600, 96],
      l8: [205, 417, 630, 252],
      l9: [205, 135, 630, 252],
    },
    reads: "p > l1 l2, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l1 and team_l2 too now, stacked over it",
      "team_p no longer serves team_l3 and team_l4, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l1 below team_l4",
      "moved team_l2 below team_l1",
      "moved team_l8 down with the lanes",
      "moved team_l9 up with the lanes",
    ],
  },
  "a lane goes from one area into another": {
    from: AREAS,
    ops: [move(["l1"], "below", "l3")],
    teams: {
      l1: [220, 462, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 336, 600, 96],
      l4: [220, 588, 600, 96],
      l8: [205, 135, 630, 126],
      l9: [205, 321, 630, 378],
      p: [220, 738, 600, 110],
    },
    reads: "p > l1 l3 l4, l1 in l9, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "team_p serves team_l1 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_l8 to the lanes in it",
      "resized team_l9 to the lanes in it",
      "team_l8 is no longer drawn around team_l1",
      "team_l9 is drawn around team_l1 too now",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "the last lanes of a grouping go: it stays, and all else too": {
    from: MIDDLE,
    ops: [remove("team_l2", "team_l3")],
    teams: {},
    reads: "p > l1 l4 l9",
    lines: ["no lane stands in team_l9 any more"],
  },
  "the last lanes of the lower one go": {
    from: AREAS,
    ops: [remove("team_l3", "team_l4")],
    teams: {},
    reads: "l1 in l8, l2 in l8",
    lines: ["no lane stands in team_l9 any more"],
  },
  "they go below the platform": {
    from: MIDDLE,
    ops: [move(["l2", "l3"], "below", "p")],
    teams: { l2: [220, 818, 600, 96], l3: [220, 944, 600, 96] },
    reads: "p > l1 l4 l9",
    lines: [
      "no lane stands in team_l9 any more",
      "moved team_l2 below team_p",
      "moved team_l3 below team_p",
    ],
  },
  "a new lane takes no place in one that has no lane left": {
    from: MIDDLE,
    ops: [remove("team_l2", "team_l3"), add("l5", { above: "team_l4" })],
    teams: { l4: [220, 654, 600, 96], l5: [220, 528, 600, 96], p: [220, 804, 600, 110] },
    reads: "p > l1 l4 l5 l9",
    lines: [
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 above team_l4",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "no lane stands in team_l9 any more",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "the grouping goes with its lanes: the others close up": {
    from: MIDDLE,
    ops: [remove("team_l2", "team_l3", "team_l9")],
    teams: { l4: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l4",
    lines: [
      "moved team_l4 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "a new lane stands above the one with a team under its end, as the grouping goes no further": {
    from: AREA,
    ops: [add("s"), use("s", "l2"), add("l4")],
    teams: {
      l2: [220, 402, 830, 96],
      l4: [220, 276, 600, 96],
      p: [220, 552, 600, 110],
      p9: [200, 130, 870, 388],
      s: [880, 552, 170, 150],
    },
    reads: "p > l1 l2 l4, s > l2, l1 in p9, l2 in p9, l4 in p9",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "widened team_l2 over team_s",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "placed team_s under team_l2",
      "team_p9 is drawn around team_l4 too now",
      "moved int_p with team_l2 and team_p",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "nor below one with a second platform under its end": {
    from: drawn(
      {
        ...{ p9: [200, 130, 900, 262], l1: L1, l2: [220, 276, 860, 96] },
        ...{ p: [220, 426, 600, 110], p2: [880, 426, 200, 110] },
      },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 399] },
    ),
    ops: [add("l3")],
    teams: {
      l2: [220, 402, 860, 96],
      l3: [220, 276, 600, 96],
      p2: [880, 552, 200, 110],
      p9: [200, 130, 900, 388],
      p: [220, 552, 600, 110],
    },
    reads: "p > l1 l2 l3, p2 > l2, l1 in p9, l2 in p9, l3 in p9",
    lines: [
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l3 too now",
      "moved int_p with team_l2 and team_p",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
  "a lane outside the grouping goes below that one, to work with the team": {
    from: drawn(
      { p9: [200, 256, 870, 136], l1: L1, l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
      { s: ["x-as-a-service", 965, 399] },
    ),
    ops: [work("l1", "s")],
    teams: { l1: L2, l2: [220, 150, 830, 96], p9: [200, 130, 870, 136], s: [880, 300, 170, 150] },
    reads: "l1 - s, s > l2, l2 in p9",
    lines: [
      "collaboration interaction int_l1_s: between team_l1 and team_s",
      "moved team_l2 up with the lanes",
      "moved team_s up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_p9 up with the lanes",
      "moved int_s with team_l2 and team_s",
      "seated int_l1_s on team_l1 and team_s",
    ],
  },
  "a new one goes between two lanes of the grouping for that, which then holds the team too": {
    from: drawn(
      { p9: [200, 130, 870, 262], l1: L1, l2: [220, 276, 830, 96], s: [880, 426, 170, 150] },
      { s: ["x-as-a-service", 965, 399] },
    ),
    ops: [add("l3", { above: "team_l1" }), work("l3", "s")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 830, 96],
      l3: [220, 276, 600, 96],
      p9: [200, 130, 870, 388],
      s: [880, 300, 170, 150],
    },
    reads: "l3 - s, s > l2, l1 in p9, l2 in p9, l3 in p9, s in p9",
    lines: [
      "collaboration interaction int_l3_s: between team_l3 and team_s",
      "moved team_l2 up with the lanes",
      "moved team_s up with the lanes",
      "placed team_l3 below team_l2",
      "moved team_l1 down with the lanes",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_l3 too now",
      "team_p9 is drawn around team_s too now",
      "moved int_s with team_l2 and team_s",
      "seated int_l3_s on team_l3 and team_s",
    ],
  },
  "a grouping is drawn around a new team below the end of a lane in it": {
    from: ALL,
    ops: [add("s"), use("s", "l1")],
    teams: { l1: [220, 150, 830, 96], p9: [200, 130, 870, 514], s: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3 l4, s > l1, l1 in p9, l2 in p9, l3 in p9, l4 in p9, s in p9",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a platform with a team drawn into it is none": {
    from: INNER,
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], l9: [260, 828, 520, 90], p: [220, 678, 600, 260] },
    reads: "p > l1 l2 l3 l4, l9 in p",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_l9 down with the lanes",
      "moved team_p down with the lanes",
    ],
  },
  "a new lane goes on with the only one of a grouping": {
    from: ALONE,
    ops: [add("l2")],
    teams: { l2: [220, 276, 600, 96], l9: [200, 130, 640, 262], p: [220, 426, 600, 110] },
    reads: "p > l1 l2, l1 in l9, l2 in l9",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l2 too now",
    ],
  },
  "an area whose lanes change their order stays as far from the other one": {
    from: AREAS,
    ops: [remove("team_p"), add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 618, 600, 96],
      l4: [220, 432, 600, 96],
      l9: [205, 417, 630, 312],
      p2: [220, 768, 600, 110],
    },
    reads: "p2 > l3, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l4 up with the lanes",
      "moved team_l3 down with the lanes",
      "placed team_p2 under team_l3",
      "resized team_l9 to the lanes in it",
      "team_p2 serves team_l3 only; team_l4 stands above the gap, connect it too if the platform serves it",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a new lane that a hint puts next to an area stands in none": {
    from: AREAS,
    ops: [add("l5", { below: "team_l2" })],
    teams: {
      l3: [220, 618, 600, 96],
      l4: [220, 744, 600, 96],
      l5: [220, 432, 600, 96],
      l9: [205, 603, 630, 252],
      p: [220, 894, 600, 110],
    },
    reads: "p > l3 l4, l1 in l8, l2 in l8, l3 in l9, l4 in l9",
    lines: [
      "placed team_l5 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_l9 down with the lanes",
      "team_l8 is not drawn around team_l5",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "a grouping that goes parts no lanes any more: the line names those on both sides of its edge": {
    from: MIDDLE,
    ops: [remove("team_l9", "team_p"), add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 588, 600, 96],
      l3: [220, 276, 600, 96],
      l4: [220, 402, 600, 96],
      p2: [220, 738, 600, 110],
    },
    reads: "p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "moved team_l3 up with the lanes",
      "moved team_l4 up with the lanes",
      "moved team_l2 down with the lanes",
      "placed team_p2 under team_l2",
      "team_p2 serves team_l2 only; team_l1, team_l3 and team_l4 stand above the gap, connect them too if the platform serves them",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "and a lane that stood in it has a new one below it, over the team under its end": {
    from: AREA,
    ops: [remove("team_p9", "team_p"), add("s"), use("s", "l2"), add("l3")],
    teams: { l2: [220, 276, 830, 96], l3: [220, 402, 600, 96], s: [880, 426, 170, 150] },
    reads: "s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "placed team_l3 below team_l2",
      "placed team_s under team_l2",
      "widened team_l2 over team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "that team stays on its side": {
    from: drawn(
      {
        l9: [200, 130, 640, 262],
        l1: L1,
        l2: L2,
        p: [220, 446, 600, 110],
        e: [900, 201, 120, 120],
      },
      { p: ["x-as-a-service", 520, 419], e: ["facilitating", 870, 261] },
    ),
    ops: [add("l3")],
    teams: { l3: [220, 402, 600, 96], l9: [200, 130, 640, 388], p: [220, 572, 600, 110] },
    reads: "p > l9, e ~ l9, l1 in l9, l2 in l9, l3 in l9",
    lines: [
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l3 too now",
      "re-seated int_p on team_l9 and team_p",
    ],
  },
  "a new lane stands below the lowest one where another one has a team under its end": {
    from: AREA,
    ops: [add("s"), use("s", "l1"), add("l3")],
    teams: {
      l1: [220, 150, 830, 96],
      l3: [220, 402, 600, 96],
      p: [220, 552, 600, 110],
      p9: [200, 130, 870, 388],
      s: [880, 300, 170, 150],
    },
    reads: "p > l1 l2 l3, s > l1, l1 in p9, l2 in p9, l3 in p9, s in p9",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
      "moved team_p down with the lanes",
      "resized team_p9 to the lanes in it",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "team_p9 is drawn around team_l3 too now",
      "team_p9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "one new lane takes the place of all in a grouping, over the stack of another platform": {
    from: drawn(
      {
        l9: [200, 130, 640, 262],
        l1: L1,
        l2: L2,
        p: [220, 426, 600, 110],
        l3: [220, 656, 600, 96],
        p2: [220, 806, 600, 110],
      },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 779] },
    ),
    ops: [remove("team_l1", "team_l2"), add("l4"), use("p", "l4")],
    teams: {
      l3: [220, 530, 600, 96],
      l4: [220, 150, 600, 96],
      l9: [200, 130, 640, 136],
      p: [220, 300, 600, 110],
      p2: [220, 680, 600, 110],
    },
    reads: "p > l4, p2 > l3, l4 in l9",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 in a stack of its own",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_l4 too now",
      "moved int_p2 with team_l3 and team_p2",
    ],
  },
  "a team that stood outside comes into a grouping under the end of a lane": {
    from: drawn(
      {
        p9: [200, 130, 640, 514],
        ...LANES,
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
        s: [900, 700, 170, 150],
      },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [use("s", "l1")],
    teams: { l1: [220, 150, 830, 96], p9: [200, 130, 870, 514], s: [880, 300, 170, 150] },
    reads: "p > l1 l2 l3 l4, s > l1, l1 in p9, l2 in p9, l3 in p9, l4 in p9, s in p9",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "moved team_s under team_l1",
      "widened team_l1 over team_s",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a move to where a lane stands brings it into no grouping": {
    from: MIDDLE,
    ops: [move(["l1"], "above", "l2")],
    teams: {},
    reads: "p > l1 l4 l9, l2 in l9, l3 in l9",
    lines: [],
  },
  "nor does it where the lane above the grouping goes": {
    from: MIDDLE,
    ops: [remove("team_l1"), move(["l4"], "below", "l3")],
    teams: {},
    reads: "p > l4 l9, l2 in l9, l3 in l9",
    lines: [],
  },
  "and where a new one comes in above it": {
    from: MIDDLE,
    ops: [add("l5", { above: "team_l1" }), move(["l4"], "below", "l3")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 654, 600, 96],
      l5: [220, 150, 600, 96],
      l9: [208, 390, 624, 246],
      p: [220, 804, 600, 110],
    },
    reads: "p > l1 l4 l5 l9, l2 in l9, l3 in l9",
    lines: [
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_l9 down with the lanes",
      "moved int_p with team_l4 and team_p",
    ],
  },
  "a lane that goes next to one in a grouping, and one that is not, stands in none": {
    from: MIDDLE,
    ops: [move(["l1"], "below", "l3")],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      l9: [208, 138, 624, 246],
    },
    reads: "p > l1 l4 l9, l2 in l9, l3 in l9",
    lines: [
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
      "moved team_l9 up with the lanes",
      "team_l9 is not drawn around team_l1",
    ],
  },
  "a lane that goes under the platform with one of its own leaves the grouping": {
    from: MIDDLE,
    ops: [move(["l3"], "below", "p"), add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 402, 600, 96],
      l9: [208, 264, 624, 120],
      p: [220, 552, 600, 110],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l4 l9, p2 > l3, l2 in l9",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l4 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "placed team_p2 under team_l3",
      "resized team_l9 to the lanes in it",
      "team_l9 is no longer drawn around team_l3",
      "moved int_p with team_l4 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a higher and wider platform comes up into the grouping in the place of the one that goes": {
    from: drawn(
      { l9: [200, 130, 640, 552], ...LANES, p: P, p2: [190, 760, 660, 180] },
      { p: SERVES },
    ),
    ops: [remove("team_p"), use("p2", "l1"), use("p2", "l2"), use("p2", "l3")],
    teams: { l9: [170, 130, 700, 622], p2: [190, 552, 660, 180] },
    reads: "p2 > l1 l2 l3, l1 in l9, l2 in l9, l3 in l9, p2 in l9",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p2 serves team_l1 and team_l2 through int_p2_l3, the one triangle of its stack",
      "moved team_p2 up with the lanes",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_p2 too now",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "the first lane of a grouping changes, as far below the lane over it as the one before": {
    from: drawn(
      {
        l1: L1,
        l9: [205, 291, 630, 252],
        l2: [220, 306, 600, 96],
        l3: [220, 432, 600, 96],
        p: [220, 582, 600, 110],
      },
      { p: ["x-as-a-service", 520, 555] },
    ),
    ops: [remove("team_p"), add("p2"), use("p2", "l2")],
    teams: {
      l2: [220, 492, 600, 96],
      l3: [220, 306, 600, 96],
      l9: [205, 291, 630, 312],
      p2: [220, 642, 600, 110],
    },
    reads: "p2 > l2, l2 in l9, l3 in l9",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "moved team_l3 up with the lanes",
      "moved team_l2 down with the lanes",
      "placed team_p2 under team_l2",
      "resized team_l9 to the lanes in it",
      "team_p2 serves team_l2 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a platform that no connect names comes into a grouping of all that stands there": {
    from: drawn({ l9: [200, 130, 640, 552], ...LANES, p: P }, { p: SERVES }),
    ops: [remove("team_p"), add("p2")],
    teams: { p2: [220, 552, 600, 110] },
    reads: "l1 in l9, l2 in l9, l3 in l9, p2 in l9",
    lines: ["placed team_p2 under team_l3", "team_l9 is drawn around team_p2 too now"],
  },
  "a team beside the lanes of a grouping gets higher, over a new one that it does not work with": {
    from: drawn(
      { l9: [205, 135, 630, 252], l1: L1, l2: L2, e: [40, 150, 120, 222] },
      { e: ["facilitating", 190, 198], e_l2: ["facilitating", 190, 324] },
    ),
    ops: [add("l3", { above: "team_l2" })],
    teams: {
      e: [40, 150, 120, 348],
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      l9: [205, 135, 630, 378],
    },
    reads: "e ~ l1, e ~ l2, l1 in l9, l2 in l9, l3 in l9",
    lines: [
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "resized team_l9 to the lanes in it",
      "resized team_e to the teams it works with",
      "team_l9 is drawn around team_l3 too now",
      "team_e also stands beside team_l3, which it does not work with",
      "re-seated int_e_l2 on team_e and team_l2",
    ],
  },
  "a team beside a lane comes into a wide grouping, which gets higher for it": {
    from: drawn({ l9: [20, 130, 1050, 262], l1: L1, l2: L2 }),
    ops: [add("s"), work("s", "l1")],
    teams: { l9: [20, 103, 1050, 289], s: [880, 123, 170, 150] },
    reads: "l1 - s, l1 in l9, l2 in l9, s in l9",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "placed team_s right of team_l1",
      "resized team_l9 to the lanes in it",
      "team_l9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a hint names a lane in a grouping, the platform takes the new one below the others": {
    from: drawn({
      l9: [208, 264, 624, 246],
      ...LANES,
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    }),
    ops: [add("l5", { below: "team_l2" }), use("p", "l5")],
    teams: { l5: [220, 714, 600, 96], p: [220, 864, 600, 110] },
    reads: "p > l5, l2 in l9, l3 in l9",
    lines: [
      "x-as-a-service interaction int_p_l5: team_p provides to team_l5",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
      "team_l9 is not drawn around team_l5",
      "team_p serves team_l5 only; team_l1 and team_l4 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l5 on team_l5 and team_p",
    ],
  },
});

test("a move of a grouping goes by the placement pass, which names what it would leave behind", async () => {
  const { code, message } = await TOPOLOGY.refusal(AREA, [move(["p9"], "below", "p")]);
  assert.deepEqual(
    [code, message],
    [
      "grouping",
      "op 0 (move): team_p9 is drawn around team_l1 and team_l2, and the move would leave them behind; name them in the move too",
    ],
  );
});

/** a batch that a grouping has refused, and the message */
const REFUSED: Readonly<Record<string, readonly [from: string, ops: Ops, message: string]>> = {
  "a grouping that gets wider takes in no team with work outside": [
    BUSY,
    [add("s2"), use("s2", "l1")],
    "the lanes that this batch asks for would put team_p9 on team_s",
  ],
  "nor does one take in a team beside a lane that reaches over its left edge": [
    drawn({ l9: [120, 130, 820, 262], l1: L1, l2: L2 }),
    [add("e"), help("e", "l1")],
    "the lanes that this batch asks for would put team_e on team_l9",
  ],
  "or over its right one": [
    drawn({ l9: [180, 130, 800, 262], l1: L1, l2: L2 }),
    [add("s"), work("s", "l1")],
    "the lanes that this batch asks for would put team_s on team_l9",
  ],
  "nor does it drive a lane out of its stack, for a team that comes beside the one below": [
    drawn({
      ...{ p9: [200, 256, 640, 300], l1: L1, l2: L2 },
      ...{ p: [220, 426, 600, 110], s: [880, 186, 170, 150] },
    }),
    [use("p", "s")],
    "the lanes that this batch asks for would put team_p9 on team_l1",
  ],
  "nor does it go below a platform that it is to work with": [
    VALUE,
    [work("l9", "p")],
    "op 0 (connect): int_p already sits where int_l9_p would sit between team_l9 and team_p; leave this connect out",
  ],
  "a grouping provides to no lane in it": [
    AREA,
    [use("p9", "l1")],
    "op 0 (connect): team_p9 and team_l1 do not face each other; leave this connect out",
  ],
  "nor does it go below one": [
    AREA,
    [move(["p9"], "below", "l1")],
    "op 0 (move): team_p9 is drawn around team_l1 and team_l2, and the move would leave them behind; name them in the move too",
  ],
  "nor does one through a lane under the grouping": [
    drawn({ l9: [208, 138, 624, 246], ...LANES, p: P }, { p: SERVES }),
    [use("p", "l2")],
    "op 0 (connect): team_p would not stand below team_l2, and so not read as serving it: the edge of team_l9 lies between; leave this connect out",
  ],
  "no platform serves the lanes on both sides of its edge": [
    AREAS,
    [use("p", "l2")],
    "op 0 (connect): team_p would not stand below team_l2, and so not read as serving it: the edge of team_l9 lies between; leave this connect out",
  ],
  "the last lane of one goes out of it, and is to be served by the platform that it had": [
    drawn(
      { l9: [205, 261, 630, 126], l1: L1, l2: L2, p: [220, 426, 600, 110] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    [use("p", "l2"), { op: "move", ids: ["team_l2"], leftOf: "team_l1" }],
    "op 0 (connect): int_p already connects team_l2 and team_p; it is an x-as-a-service from team_p already",
  ],
  "it goes below a platform that is to serve the team under its end": [
    drawn(
      {
        l9: [208, 138, 854, 120],
        l1: [220, 150, 830, 96],
        p: [220, 300, 600, 110],
        p2: [220, 676, 380, 130],
        s: [880, 300, 170, 150],
      },
      { p: ["x-as-a-service", 520, 273], s: ["x-as-a-service", 965, 273] },
    ),
    [move(["l1"], "below", "p2"), use("p2", "s")],
    "op 0 (move): the move would part int_p from team_l1 and team_p; remove int_p first",
  ],
  "the last lane of one does not leave the platform beside it": [
    drawn(
      {
        l9: [208, 138, 624, 120],
        l1: L1,
        p: [-220, 133, 380, 130],
        s: [880, 123, 170, 150],
      },
      { p: ["collaboration", 190, 198] },
    ),
    [move(["l1"], "above", "s")],
    "op 0 (move): the move would part int_p from team_p and team_l1; remove int_p first",
  ],
  "one whose last lane works with it does not go below the platform with that": [
    VALUE,
    [move(["l2"], "leftOf", "l9"), help("p", "l1"), help("l1", "l9")],
    "op 1 (connect): team_l1 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; leave this connect out",
  ],
  "the last lane of one goes over a new platform while the other goes with one there is": [
    drawn({
      ...{ p2: [220, -10, 600, 110], p9: [200, 130, 640, 262] },
      ...{ l1: L1, l2: L2, p: [220, 426, 600, 110] },
    }),
    [move(["p2", "l1"], "above", "p"), add("p3"), move(["l2"], "above", "p3")],
    "op 0 (move): team_p9 lies above team_p, where team_p2 and team_l1 would go; name another neighbour",
  ],
  "one that a new platform is to serve does not go below another platform without its lanes": [
    VALUE,
    [add("p2"), move(["l9"], "below", "p"), use("p2", "l9")],
    "op 1 (move): team_l9 is drawn around team_l1 and team_l2, and the move would leave them behind; name them in the move too",
  ],
  "the platform in one is to serve the whole of it while a team in it goes": [
    drawn({
      ...{ l9: [20, 110, 1280, 572], l1: L1, l3: L3, p: [220, 552, 600, 110] },
      l5: [880, 249, 170, 150],
    }),
    [remove("team_l5"), use("p", "l9")],
    'op 1 (connect): team_p and team_l9 do not face each other; send instead {"op":"move","ids":["team_l9"],"below":"team_l3"}, then this connect again',
  ],
};
for (const [name, [from, ops, message]] of Object.entries(REFUSED))
  test(name, async () => assert.equal((await TOPOLOGY.refusal(from, ops)).message, message));

/** the grouping reaches past the first of two lanes, to the platform under the end of the second or to a team on either side */
const PAST_FIRST = drawn(
  {
    p9: [200, 130, 900, 262],
    l1: L1,
    l2: [220, 276, 860, 96],
    p: [220, 426, 600, 110],
    p2: [880, 426, 200, 110],
  },
  { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 399] },
);
const PAST_BOTH = drawn(
  {
    p9: [20, 130, 1080, 262],
    l1: L1,
    l2: [220, 276, 860, 96],
    e: [40, 276, 120, 96],
    p: [220, 426, 600, 110],
    p2: [880, 426, 200, 110],
  },
  {
    e: ["facilitating", 190, 324],
    p: ["x-as-a-service", 520, 399],
    p2: ["x-as-a-service", 980, 399],
  },
);
batchTests({
  "a new platform goes left of a lane where the grouping around that reaches past its right side": {
    from: PAST_FIRST,
    ops: [add("p3"), work("p3", "l1")],
    teams: { p3: [-220, 133, 380, 130] },
    reads: "p > l1 l2, p2 > l2, l1 - p3, l1 in p9, l2 in p9",
    lines: [
      "collaboration interaction int_p3_l1: between team_p3 and team_l1",
      "placed team_p3 left of team_l1",
      "seated int_p3_l1 on team_p3 and team_l1",
    ],
  },
  "but a subsystem goes right, into the grouping": {
    from: PAST_FIRST,
    ops: [add("s"), work("s", "l1")],
    teams: { p9: [200, 103, 900, 289], s: [880, 123, 170, 150] },
    reads: "p > l1 l2, p2 > l2, l1 - s, l1 in p9, l2 in p9, s in p9",
    lines: [
      "collaboration interaction int_s_l1: between team_s and team_l1",
      "placed team_s right of team_l1",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_s too now",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "and so does a platform where the grouping reaches past both sides": {
    from: PAST_BOTH,
    ops: [add("p3"), work("p3", "l1")],
    teams: { p3: [880, 133, 380, 130], p9: [20, 113, 1260, 279] },
    reads: "p > l1 l2, p2 > l2, e ~ l2, l1 - p3, e in p9, l1 in p9, l2 in p9, p3 in p9",
    lines: [
      "collaboration interaction int_p3_l1: between team_p3 and team_l1",
      "placed team_p3 right of team_l1",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_p3 too now",
      "seated int_p3_l1 on team_l1 and team_p3",
    ],
  },
});

batchTests({
  "a grouping that is to work with a platform beside it stays with its lanes": {
    from: drawn({
      s9: [200, 130, 900, 300],
      l1: [220, 150, 860, 96],
      p: [-460, 426, 600, 110],
      p2: [880, 300, 200, 110],
    }),
    ops: [work("s9", "p")],
    teams: {},
    reads: "p - s9, l1 in s9, p2 in s9",
    lines: [
      "collaboration interaction int_s9_p: between team_s9 and team_p",
      "seated int_s9_p on team_p and team_s9",
    ],
  },
});
