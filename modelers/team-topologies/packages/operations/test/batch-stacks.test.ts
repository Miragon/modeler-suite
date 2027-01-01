/**
 * Whole stacks in a batch on lanes (src/engine/batch-stacks.ts, stack-drawing.ts, drawn-
 * stacks.ts, lane-clearance.ts): several of them, each with its platforms, a new platform,
 * what goes with a stack that gets higher or lower, and what is refused.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { type InteractionShape, Topology } from "@miragon/team-topologies-schema-model";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batch,
  batchTests,
  help,
  IDLE,
  move,
  refusalTests,
  remove,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import {
  drawn,
  L1,
  L2,
  L3,
  LANES,
  P,
  type Rect,
  SERVES,
  withFlow,
  withNote,
} from "./lane-fixtures.js";

/** two stacks, each over its own platform, the second 120 below the first */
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
/** two platforms side by side serve the same lanes */
const SHARED = drawn(
  { l1: L1, l2: L2, p1: [220, 426, 270, 110], p2: [550, 426, 270, 110] },
  { p1: ["x-as-a-service", 355, 399], p2: ["x-as-a-service", 685, 399] },
);
/** lanes alone, no platform */
const BARE = drawn({ l1: L1, l2: L2 });

/** the lanes and a platform that serves nobody: right of the lowest, far below them, and below one that serves them */
const BESIDE = drawn({ ...LANES, p: [880, 402, 600, 110] });
const FAR = drawn({ ...LANES, p: [220, 900, 380, 130] });
const AWAY = drawn({ ...LANES, p: P, p2: [220, 782, 380, 130] }, { p: SERVES });

/** the lanes under a flow of change */
const FLOW = withFlow(THREE, [220, 40, 600, 56]);
/** the three lanes over their platform, and another one beside them that serves nobody */
const withPlatform = (p2: Rect, more: Readonly<Record<string, Rect>> = {}): string =>
  drawn({ ...LANES, p: P, p2, ...more }, { p: SERVES });
const LEFT = withPlatform([-220, 259, 380, 130]);
const RIGHT = withPlatform([880, 259, 380, 130]);
const HIGH = withPlatform([-220, 96, 380, 130]);
const BETWEEN = withPlatform([-300, 276, 400, 110], { l9: [-1000, 150, 600, 96] });

/** three lanes over their platform, one further down that serves nobody */
const SPARE = drawn({ ...LANES, p: P, p2: [220, 716, 380, 130] }, { p: SERVES });
/** and the same once the first platform went */
const SPARE_ALONE = drawn({ ...LANES, p2: [220, 716, 380, 130] });
/** two platforms that serve nobody, further down than their triangles reach */
const LOW = drawn({ ...LANES, p: [260, 702, 240, 90], p2: [540, 702, 240, 90] });
/** another group under the platform of the first */
const NEXT = drawn(
  { ...LANES, p: P, l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
  { p: SERVES, p2: ["x-as-a-service", 520, 905] },
);
/** and the same once that platform went */
const NEXT_ALONE = drawn(
  { ...LANES, l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
  { p2: ["x-as-a-service", 520, 905] },
);

/** four lanes over their platform */
const FOUR = drawn(
  { ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
  { p: ["x-as-a-service", 520, 651] },
);

batchTests({
  "of two new platforms that nobody uses the first goes under the lanes, by its hint too": {
    from: drawn(LANES),
    ops: [add("p1", { below: "team_l3" }), add("p2")],
    teams: { p1: P, p2: [220, 716, 380, 130] },
    reads: "",
    lines: [
      "placed team_p1 under team_l3",
      "placed team_p2 below the stream-aligned teams, further down where it was free",
    ],
  },
  "a lane for the upper platform moves the lower stack down with it": {
    from: GROUPS,
    ops: [add("l5"), use("p1", "l5")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 402, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4",
    lines: [
      "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
      "team_p1 serves team_l5 through int_p1, the one triangle of its stack",
      "placed team_l5 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l4 and team_p2",
    ],
  },
  "a lane for the lower one moves the upper stack nowhere": {
    from: GROUPS,
    ops: [add("l5"), use("p2", "l5")],
    teams: { l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l1 l2, p2 > l3 l4 l5",
    lines: [
      "re-seated int_p2 on team_l5, the lowest lane over team_p2 now",
      "team_p2 serves team_l5 through int_p2, the one triangle of its stack",
      "placed team_l5 below team_l4",
      "moved team_p2 down with the lanes",
    ],
  },
  "both stacks get a lane in one batch": {
    from: GROUPS,
    ops: [add("l5"), use("p1", "l5"), add("l6"), use("p2", "l6")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 402, 600, 96],
      l6: [220, 1034, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1184, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4 l6",
    lines: [
      "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l6, the lowest lane over team_p2 now",
      "team_p1 serves team_l5 through int_p1, the one triangle of its stack",
      "team_p2 serves team_l6 through int_p2, the one triangle of its stack",
      "placed team_l5 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "placed team_l6 below team_l4",
    ],
  },
  "two platforms under one stack go on serving the same lanes": {
    from: SHARED,
    ops: [add("l3")],
    teams: { l3: [220, 402, 600, 96], p1: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
    reads: "p1 > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "re-seated int_p1 on team_l3, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p1 serves team_l3 too now, stacked over it",
      "team_p2 serves team_l3 too now, stacked over it",
      "placed team_l3 below team_l2",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
    ],
  },
  "a lane that both are to serve": {
    from: SHARED,
    ops: [add("l3"), use("p1", "l3"), use("p2", "l3")],
    teams: { l3: [220, 402, 600, 96], p1: [220, 552, 270, 110], p2: [550, 552, 270, 110] },
    reads: "p1 > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "re-seated int_p1 on team_l3, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p1 serves team_l3 through int_p1, the one triangle of its stack",
      "team_p2 serves team_l3 through int_p2, the one triangle of its stack",
      "placed team_l3 below team_l2",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
    ],
  },
  "a platform for lanes that have none goes under them": {
    from: BARE,
    ops: [add("p"), use("p", "l1"), use("p", "l2")],
    teams: { p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "placed team_p under team_l2",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "two platforms for them stand side by side": {
    from: BARE,
    ops: [add("p1"), add("p2"), use("p1", "l1"), use("p1", "l2"), use("p2", "l1"), use("p2", "l2")],
    teams: { p1: [220, 426, 380, 110], p2: [660, 426, 380, 110] },
    reads: "p1 > l1 l2, p2 > l1 l2",
    lines: [
      "x-as-a-service interaction int_p1_l2: team_p1 provides to team_l2",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "team_p1 serves team_l1 through int_p1_l2, the one triangle of its stack",
      "team_p2 serves team_l1 through int_p2_l2, the one triangle of its stack",
      "placed team_p1 under team_l2",
      "placed team_p2 under team_l2",
      "seated int_p1_l2 on team_l2 and team_p1",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a platform that nobody uses yet goes under the lanes too": {
    from: BARE,
    ops: [add("p")],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: ["placed team_p under team_l2"],
  },
  "a platform for a new lane alone gets a stack of its own": {
    from: THREE,
    ops: [add("l4"), add("p2"), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a platform next to a neighbour that an operation names is placed there": {
    from: BARE,
    ops: [add("p", { rightOf: "team_l2" })],
    teams: { p: [880, 259, 380, 130] },
    reads: "",
    lines: ["placed team_p right of team_l2"],
  },
  "one below a lane goes under its stack": {
    from: BARE,
    ops: [add("p", { below: "team_l1" })],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: ["placed team_p under team_l2"],
  },
  "one below a new lane that it serves goes under that": {
    from: BARE,
    ops: [
      add("l3", { below: "team_l2" }),
      add("p", { below: "team_l3" }),
      use("p", "l3"),
      use("p", "l2"),
    ],
    teams: { l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l2 through int_p_l3, the one triangle of its stack",
      "moved team_l2 down with the lanes",
      "placed team_l3 below team_l2",
      "placed team_p under team_l3",
      "team_p serves team_l2 and team_l3 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "one below a lane over another platform goes where the placement pass finds room": {
    from: THREE,
    ops: [add("p2", { below: "team_l3" })],
    teams: { p2: [330, 716, 380, 130] },
    reads: "p > l1 l2 l3",
    lines: ["placed team_p2 below team_l3, further along where it was free"],
  },
  "one below a lane of the upper stack, not of the one that the arrangement ends in": {
    from: withFlow(
      drawn({ l1: L1, l2: L2, l3: [220, 562, 600, 96], l4: [220, 688, 600, 96] }),
      [220, 440, 600, 56],
    ),
    ops: [add("p", { below: "team_l2" })],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: [
      "flow_f and team_p overlap now, which they did not before",
      "placed team_p under team_l2",
    ],
  },
  "a new lane without a word goes on with the stack that the arrangement ends in": {
    from: GROUPS,
    ops: [add("l5")],
    teams: { l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l1 l2, p2 > l3 l4 l5",
    lines: [
      "re-seated int_p2 on team_l5, the lowest lane over team_p2 now",
      "team_p2 serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l4",
      "moved team_p2 down with the lanes",
    ],
  },
  "a new lane goes over the uppermost of two platforms where the batch leaves no other lane": {
    from: drawn({ l1: L1, p1: [220, 600, 600, 110], p2: [220, 300, 600, 110] }),
    ops: [{ op: "retype", id: "team_l1", kind: "enabling" }, add("l2")],
    teams: { l1: [880, 150, 600, 96], l2: L1 },
    reads: "",
    lines: [
      "team team_l1: stream-aligned -> enabling",
      "placed team_l2 as the first lane",
      "moved team_l1 right, out of the way of team_l2",
    ],
  },
  "a new lane goes to the stack of the one it works with": {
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
  "a new lane goes to the stack of the lane it shares a team with": {
    from: GROUPS,
    ops: [add("l5"), add("e"), help("e", "l2"), help("e", "l5")],
    teams: {
      e: [40, 276, 120, 222],
      l3: [220, 782, 600, 96],
      l4: [220, 908, 600, 96],
      l5: [220, 402, 600, 96],
      p1: [220, 552, 600, 110],
      p2: [220, 1058, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l3 l4, e ~ l2, e ~ l5",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "facilitating interaction int_e_l5: between team_e and team_l5",
      "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
      "team_p1 serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p1 down with the lanes",
      "moved team_p2 down with the lanes",
      "placed team_e left of team_l2 and team_l5",
      "moved int_p2 with team_l4 and team_p2",
      "seated int_e_l2 on team_e and team_l2",
      "seated int_e_l5 on team_e and team_l5",
    ],
  },
  "a move next to a lane of another stack leaves the lane without a platform": {
    from: GROUPS,
    ops: [move(["l1"], "leftOf", "l3")],
    teams: { l1: [-440, 656, 600, 96] },
    reads: "p1 > l2, p2 > l3 l4",
    lines: [
      "team_p1 no longer serves team_l1, stacked over it before",
      "moved team_l1 left of team_l3",
    ],
  },
  "a platform that a move takes below a lane comes in as a new one does": {
    from: BESIDE,
    ops: [move(["p"], "below", "l3"), use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p under team_l3",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "for all the lanes that it is to serve": {
    from: BESIDE,
    ops: [move(["p"], "below", "l3"), use("p", "l3"), use("p", "l2"), use("p", "l1")],
    teams: { p: [220, 552, 600, 110] },
    reads: "p > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l2 and team_l1 through int_p_l3, the one triangle of its stack",
      "moved team_p under team_l3",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "from far below them too": {
    from: FAR,
    ops: [move(["p"], "below", "l3"), use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 130] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p under team_l3",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "and without a move, where its triangle would not reach the lane it is to serve": {
    from: FAR,
    ops: [use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 380, 130] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p up with the lanes",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "and where its triangle would only just not reach it": {
    from: drawn({ l1: L1, p: [220, 336, 600, 110] }),
    ops: [use("p", "l1")],
    teams: { p: [220, 300, 600, 110] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p up with the lanes",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a new lane goes to the place of one that went with the flow of change above it": {
    from: withFlow(
      drawn(
        { l1: L1, l2: [220, 390, 600, 96], p: [220, 540, 600, 110] },
        { p: ["x-as-a-service", 520, 513] },
      ),
      [220, 300, 600, 32],
    ),
    ops: [add("l3"), use("p", "l3"), remove("flow_f", "team_l2")],
    teams: { l3: [220, 390, 600, 96] },
    reads: "p > l3",
    lines: [
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "team_p serves team_l3 through int_p, the one triangle of its stack",
      "placed team_l3 in a stack of its own",
    ],
  },
  "one that serves lanes already keeps its gap, for a triangle as high as that": {
    from: drawn(
      { l1: L1, p: [220, 346, 600, 110] },
      { p: ["x-as-a-service", 520, 296, [88, 124]] },
    ),
    ops: [add("l9"), use("p", "l9")],
    teams: { l9: [220, 276, 600, 96], p: [220, 472, 600, 110] },
    reads: "p > l1 l9",
    lines: [
      "re-seated int_p on team_l9, the lowest lane over team_p now",
      "team_p serves team_l9 through int_p, the one triangle of its stack",
      "placed team_l9 below team_l1",
      "moved team_p down with the lanes",
    ],
  },
  "one that no connect names stays as far away as it was": {
    from: FAR,
    ops: [add("l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 1026, 380, 130] },
    reads: "",
    lines: ["placed team_l4 below team_l3", "moved team_p down with the lanes"],
  },
  "a move alone takes it under the lanes": {
    from: BESIDE,
    ops: [move(["p"], "below", "l1")],
    teams: { p: [220, 552, 600, 110] },
    reads: "",
    lines: ["moved team_p under team_l3"],
  },
  "with a new lane it opens a group, below those that stand": {
    from: AWAY,
    ops: [add("l4"), move(["p2"], "below", "l4"), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 130] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "moved team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "one that a move finds under the lanes stays as it is": {
    from: IDLE,
    ops: [move(["p"], "below", "l3"), use("p", "l3"), use("p", "l2"), use("p", "l1")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l2 and team_l1 through int_p_l3, the one triangle of its stack",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a platform takes the place of one that goes, over one further down that serves nobody": {
    from: SPARE,
    ops: [remove("team_p"), add("p3"), use("p3", "l1"), use("p3", "l2"), use("p3", "l3")],
    teams: { p3: [220, 552, 600, 110] },
    reads: "p3 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p3_l3: team_p3 provides to team_l3",
      "team_p3 serves team_l1 and team_l2 through int_p3_l3, the one triangle of its stack",
      "placed team_p3 under team_l3",
      "seated int_p3_l3 on team_l3 and team_p3",
    ],
  },
  "so it does where that went before": {
    from: SPARE_ALONE,
    ops: [add("p3"), use("p3", "l1"), use("p3", "l2"), use("p3", "l3")],
    teams: { p3: [220, 552, 600, 110] },
    reads: "p3 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p3_l3: team_p3 provides to team_l3",
      "team_p3 serves team_l1 and team_l2 through int_p3_l3, the one triangle of its stack",
      "placed team_p3 under team_l3",
      "seated int_p3_l3 on team_l3 and team_p3",
    ],
  },
  "the platforms that serve nobody yet come up to the lane that the ops name for them": {
    from: LOW,
    ops: [use("p", "l3"), use("p2", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [260, 612, 240, 90], p2: [540, 612, 240, 90] },
    reads: "p > l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "team_p2 serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "the other one stays where only one is named": {
    from: LOW,
    ops: [use("p2", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [260, 762, 240, 90], p2: [540, 612, 240, 90] },
    reads: "p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p2 up with the lanes",
      "team_p2 serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a platform takes the place of the one between two groups": {
    from: NEXT,
    ops: [remove("team_p"), add("p3"), use("p3", "l1"), use("p3", "l2"), use("p3", "l3")],
    teams: { p3: [220, 552, 600, 110] },
    reads: "p2 > l4, p3 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p3_l3: team_p3 provides to team_l3",
      "team_p3 serves team_l1 and team_l2 through int_p3_l3, the one triangle of its stack",
      "placed team_p3 under team_l3",
      "seated int_p3_l3 on team_l3 and team_p3",
    ],
  },
  "and has it still where that went before": {
    from: NEXT_ALONE,
    ops: [add("p3"), use("p3", "l1"), use("p3", "l2"), use("p3", "l3")],
    teams: { p3: [220, 552, 600, 110] },
    reads: "p2 > l4, p3 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p3_l3: team_p3 provides to team_l3",
      "team_p3 serves team_l1 and team_l2 through int_p3_l3, the one triangle of its stack",
      "placed team_p3 under team_l3",
      "seated int_p3_l3 on team_l3 and team_p3",
    ],
  },
  "a platform 76 below its lane stays": {
    from: drawn({ l1: L1, p: [220, 322, 600, 110] }),
    ops: [use("p", "l1")],
    teams: {},
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "one 77 below comes up": {
    from: drawn({ l1: L1, p: [220, 323, 600, 110] }),
    ops: [use("p", "l1")],
    teams: { p: [220, 300, 600, 110] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p up with the lanes",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a lane that goes below the platform starts a stack there, over a new platform for it": {
    from: FOUR,
    ops: [move(["l3"], "below", "p"), add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 402, 600, 96],
      p: [220, 552, 600, 110],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l2 l4, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l4 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "placed team_p2 under team_l3",
      "moved int_p with team_l4 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "and two that go there together": {
    from: FOUR,
    ops: [move(["l3", "l4"], "below", "p"), add("p2"), use("p2", "l3"), use("p2", "l4")],
    teams: {
      l3: [220, 744, 600, 96],
      l4: [220, 870, 600, 96],
      p: [220, 426, 600, 110],
      p2: [220, 1020, 600, 110],
    },
    reads: "p > l1 l2, p2 > l3 l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p2 serves team_l3 through int_p2_l4, the one triangle of its stack",
      "team_p no longer serves team_l3 and team_l4, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "moved team_l4 below team_p",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a hint puts the new platform there too": {
    from: FOUR,
    ops: [add("p2", { below: "team_p" }), move(["l3"], "below", "p"), use("p2", "l3")],
    teams: {
      l3: [220, 782, 600, 96],
      l4: [220, 402, 600, 96],
      p: [220, 552, 600, 110],
      p2: [220, 932, 600, 110],
    },
    reads: "p > l1 l2 l4, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l4 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "placed team_p2 under team_l3",
      "moved int_p with team_l4 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "one of them that the new platform is not to serve goes there with the other": {
    from: FOUR,
    ops: [move(["l3", "l4"], "below", "p"), add("p2"), use("p2", "l4")],
    teams: {
      l3: [220, 744, 600, 96],
      l4: [220, 870, 600, 96],
      p: [220, 426, 600, 110],
      p2: [220, 1020, 600, 110],
    },
    reads: "p > l1 l2, p2 > l3 l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p2 serves team_l3 too now, stacked over it",
      "team_p no longer serves team_l3 and team_l4, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "moved team_l4 below team_p",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
});

/** an interaction becomes a collaboration */
const together = (id: string): Ops[number] => ({ op: "set", id, set: { mode: "collaboration" } });

batchTests({
  "two new platforms for a new lane that a hint puts below the others open a group with it": {
    from: THREE,
    ops: [add("l4", { below: "team_l3" }), add("p2"), add("p3"), use("p2", "l4"), use("p3", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 380, 110], p3: [660, 932, 380, 110] },
    reads: "p > l1 l2 l3, p2 > l4, p3 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "x-as-a-service interaction int_p3_l4: team_p3 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "placed team_p3 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
      "seated int_p3_l4 on team_l4 and team_p3",
    ],
  },
  "a new platform that its hint puts right of another one serves the same lanes": {
    from: THREE,
    ops: [
      add("l4", { below: "team_p" }),
      add("l5", { below: "team_l4" }),
      add("p2", { below: "team_l5" }),
      add("p3", { rightOf: "team_p2" }),
      use("p2", "l4"),
      use("p3", "l4"),
      use("p2", "l5"),
      use("p3", "l5"),
    ],
    teams: {
      l4: [220, 782, 600, 96],
      l5: [220, 908, 600, 96],
      p2: [220, 1058, 380, 110],
      p3: [660, 1058, 380, 110],
    },
    reads: "p > l1 l2 l3, p2 > l4 l5, p3 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "x-as-a-service interaction int_p3_l5: team_p3 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "team_p3 serves team_l4 through int_p3_l5, the one triangle of its stack",
      "placed team_l4 below team_p",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "placed team_p3 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
      "seated int_p3_l5 on team_l5 and team_p3",
    ],
  },
  "a new platform that its hint puts left of another one stands there under the lane": {
    from: THREE,
    ops: [
      add("l4"),
      add("p2", { below: "team_l4" }),
      add("p3", { leftOf: "team_p2" }),
      use("p2", "l4"),
      use("p3", "l4"),
    ],
    teams: { l4: [220, 782, 600, 96], p2: [660, 932, 380, 110], p3: [220, 932, 380, 110] },
    reads: "p > l1 l2 l3, p2 > l4, p3 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "x-as-a-service interaction int_p3_l4: team_p3 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p3 under team_l4",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
      "seated int_p3_l4 on team_l4 and team_p3",
    ],
  },
  "a new lane below a new platform that serves it stands over it": {
    from: THREE,
    ops: [add("p2"), add("l4", { below: "team_p2" }), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a platform that stands 60 under the lanes goes to its place by a move": {
    from: drawn({ ...LANES, p: [220, 558, 380, 130] }),
    ops: [move(["p"], "below", "l3")],
    teams: { p: [330, 552, 380, 130] },
    reads: "",
    lines: ["moved team_p below team_l3"],
  },
  "a new lane below a platform opens a group, whatever the connect of another one says": {
    from: GROUPS,
    ops: [add("l5", { below: "team_p1" }), add("l6"), use("p2", "l6")],
    teams: { l5: [220, 1288, 600, 96], l6: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p1 > l1 l2, p2 > l3 l4 l6",
    lines: [
      "re-seated int_p2 on team_l6, the lowest lane over team_p2 now",
      "team_p2 serves team_l6 through int_p2, the one triangle of its stack",
      "placed team_l6 below team_l4",
      "moved team_p2 down with the lanes",
      "placed team_l5 below team_p1",
    ],
  },
  "each of two new lanes gets a stack with its own new platform": {
    from: BARE,
    ops: [
      add("l3", { below: "team_l2" }),
      add("l4", { below: "team_l3" }),
      add("p1"),
      add("p2"),
      use("p1", "l3"),
      use("p2", "l4"),
    ],
    teams: {
      l3: [220, 462, 600, 96],
      l4: [220, 842, 600, 96],
      p1: [220, 612, 600, 110],
      p2: [220, 992, 600, 110],
    },
    reads: "p1 > l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p1_l3: team_p1 provides to team_l3",
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l3 below team_l2",
      "placed team_p1 under team_l3",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "team_p1 serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p1_l3 on team_l3 and team_p1",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a hint left of a lane says nothing about the platforms under it": {
    from: THREE,
    ops: [add("l4"), add("p2"), add("p3", { leftOf: "team_l4" }), use("p2", "l4"), use("p3", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 380, 110], p3: [660, 932, 380, 110] },
    reads: "p > l1 l2 l3, p2 > l4, p3 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "x-as-a-service interaction int_p3_l4: team_p3 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "placed team_p3 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
      "seated int_p3_l4 on team_l4 and team_p3",
    ],
  },
  "a hint of another new lane does not keep a new platform beside the lanes": {
    from: BESIDE,
    ops: [
      add("l4", { below: "team_l3" }),
      add("p2", { rightOf: "team_p" }),
      add("l5"),
      use("p2", "l5"),
    ],
    teams: { l4: [220, 528, 600, 96], l5: [220, 714, 600, 96], p2: [220, 864, 600, 110] },
    reads: "p2 > l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "placed team_l4 below team_l3",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "team_p2 serves team_l5 only; team_l1, team_l2, team_l3 and team_l4 stand above the gap, connect them too if the platform serves them",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "a new lane above its new platform stands there, wherever the platform was to go": {
    from: THREE,
    ops: [add("p2", { below: "team_l3" }), add("l4", { above: "team_p2" }), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a connect to the platform above a new group leaves the group whole": {
    from: THREE,
    ops: [
      add("l5"),
      use("p", "l5"),
      add("l6", { below: "team_p" }),
      add("l7", { below: "team_l6" }),
      add("p2", { below: "team_l7" }),
      use("p2", "l7"),
    ],
    teams: {
      l5: [220, 528, 600, 96],
      l6: [220, 908, 600, 96],
      l7: [220, 1094, 600, 96],
      p: [220, 678, 600, 110],
      p2: [220, 1244, 600, 110],
    },
    reads: "p > l1 l2 l3 l5, p2 > l7",
    lines: [
      "x-as-a-service interaction int_p2_l7: team_p2 provides to team_l7",
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 through int_p, the one triangle of its stack",
      "placed team_l5 below team_l3",
      "moved team_p down with the lanes",
      "placed team_l6 below team_p",
      "placed team_l7 below team_l6",
      "placed team_p2 under team_l7",
      "team_p2 serves team_l7 only; team_l6 stands above the gap, connect it too if the platform serves it",
      "seated int_p2_l7 on team_l7 and team_p2",
    ],
  },
  "a move puts one of two new lanes above the other over their new platform": {
    from: THREE,
    ops: [
      add("l4"),
      add("l5"),
      add("p2"),
      use("p2", "l5"),
      use("p2", "l4"),
      move(["l4"], "above", "l5"),
    ],
    teams: { l4: [220, 782, 600, 96], l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "a new lane whose platform is not that of the lanes above it opens a stack": {
    from: BARE,
    ops: [
      add("l3", { below: "team_l2" }),
      add("l4", { below: "team_l3" }),
      add("l5", { below: "team_l4" }),
      add("p1"),
      add("p2"),
      use("p1", "l4"),
      use("p2", "l5"),
    ],
    teams: {
      l3: [220, 402, 600, 96],
      l4: [220, 588, 600, 96],
      l5: [220, 968, 600, 96],
      p1: [220, 738, 600, 110],
      p2: [220, 1118, 600, 110],
    },
    reads: "p1 > l4, p2 > l5",
    lines: [
      "x-as-a-service interaction int_p1_l4: team_p1 provides to team_l4",
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "placed team_l3 below team_l2",
      "placed team_l4 below team_l3",
      "placed team_p1 under team_l4",
      "placed team_l5 in a stack of its own",
      "placed team_p2 under team_l5",
      "team_p1 serves team_l4 only; team_l1, team_l2 and team_l3 stand above the gap, connect them too if the platform serves them",
      "seated int_p1_l4 on team_l4 and team_p1",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "each of two platforms beside the lanes gets its new lane over it": {
    from: drawn({ l1: L1, p1: [1000, 400, 600, 110], p2: [1000, 700, 600, 110] }),
    ops: [add("l2"), use("p2", "l2"), add("l3"), use("p1", "l3")],
    teams: { l2: [1000, 630, 600, 96], l3: [1000, 250, 600, 96], p2: [1000, 780, 600, 110] },
    reads: "p1 > l3, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "x-as-a-service interaction int_p1_l3: team_p1 provides to team_l3",
      "placed team_l3 in a stack of its own",
      "placed team_l2 in a stack of its own",
      "moved team_p2 down with the lanes",
      "seated int_p2_l2 on team_l2 and team_p2",
      "seated int_p1_l3 on team_l3 and team_p1",
    ],
  },
});

batchTests({
  "a new lane that works with the platform goes below it, out of the stack that it serves": {
    from: THREE,
    ops: [add("l4"), work("l4", "p")],
    teams: { l4: [220, 716, 600, 96] },
    reads: "p > l1 l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "the same where two stacks stand beside each other already": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        p: [220, 426, 600, 110],
        l3: [900, 200, 600, 96],
        l4: [900, 326, 600, 96],
        p1: [900, 476, 600, 110],
      },
      { p: ["x-as-a-service", 520, 399], p1: ["x-as-a-service", 1200, 449] },
    ),
    ops: [add("l9"), work("l9", "p")],
    teams: { l9: [220, 590, 600, 96] },
    reads: "p > l1 l2, p1 > l3 l4, l9 - p",
    lines: [
      "collaboration interaction int_l9_p: between team_l9 and team_p",
      "placed team_l9 below team_p",
      "seated int_l9_p on team_p and team_l9",
    ],
  },
  "all lanes of a group replaced while the one above it gets higher: the new ones go down with it":
    {
      from: GROUPS,
      ops: [remove("team_l3", "team_l4"), add("l5"), use("p1", "l5"), add("l6"), use("p2", "l6")],
      teams: { l5: [220, 402, 600, 96], l6: [220, 782, 600, 96], p1: [220, 552, 600, 110] },
      reads: "p1 > l1 l2 l5, p2 > l6",
      lines: [
        "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
        "re-seated int_p2 on team_l6, the lowest lane over team_p2 now",
        "team_p1 serves team_l5 through int_p1, the one triangle of its stack",
        "team_p2 serves team_l6 through int_p2, the one triangle of its stack",
        "placed team_l5 below team_l2",
        "moved team_p1 down with the lanes",
        "placed team_l6 in a stack of its own",
      ],
    },
  "the same where a move takes them away": {
    from: GROUPS,
    ops: [
      move(["l3", "l4"], "rightOf", "p2"),
      add("l5"),
      use("p1", "l5"),
      add("l6"),
      use("p2", "l6"),
    ],
    teams: {
      l3: [880, 876, 600, 96],
      l4: [880, 1002, 600, 96],
      l5: [220, 402, 600, 96],
      l6: [220, 782, 600, 96],
      p1: [220, 552, 600, 110],
    },
    reads: "p1 > l1 l2 l5, p2 > l6",
    lines: [
      "re-seated int_p1 on team_l5, the lowest lane over team_p1 now",
      "re-seated int_p2 on team_l6, the lowest lane over team_p2 now",
      "team_p1 serves team_l5 through int_p1, the one triangle of its stack",
      "team_p2 serves team_l6 through int_p2, the one triangle of its stack",
      "team_p2 no longer serves team_l3 and team_l4, stacked over it before",
      "placed team_l5 below team_l2",
      "moved team_p1 down with the lanes",
      "placed team_l6 in a stack of its own",
      "moved team_l3 right of team_p2",
      "moved team_l4 right of team_p2",
    ],
  },
  "one lane comes to a group whose own one goes to the group above it": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], l3: [220, 626, 600, 96] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [move(["l1"], "below", "l3"), move(["l3"], "below", "l2"), add("l5")],
    teams: {
      l1: [220, 878, 600, 96],
      l3: [220, 402, 600, 96],
      l5: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l2 l3 l5",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l3 and team_l5 too now, stacked over it",
      "team_p no longer serves team_l1, stacked over it before",
      "moved team_l3 below team_l2",
      "placed team_l5 below team_l3",
      "moved team_p down with the lanes",
      "moved team_l1 down with the lanes",
    ],
  },
  "a new lane above a new platform, named before that is placed": {
    from: drawn({ l1: L1, l2: L2 }),
    ops: [add("p"), add("l9", { above: "team_p" })],
    teams: { l9: [220, 402, 600, 96], p: [220, 552, 600, 110] },
    reads: "",
    lines: ["placed team_l9 below team_l2", "placed team_p under team_l9"],
  },
  "a lane that no platform served goes among those that one serves": {
    from: drawn(
      { l1: [220, -36, 600, 96], l2: [220, 90, 600, 96], l3: L2, l4: L3, p: P },
      { p: SERVES },
    ),
    ops: [move(["l1"], "above", "l3"), add("l9", { below: "team_l1" })],
    teams: {
      l1: L1,
      l2: [220, -36, 600, 96],
      l3: [220, 402, 600, 96],
      l4: [220, 528, 600, 96],
      l9: L2,
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l3 l4 l9",
    lines: [
      "team_p serves team_l1 and team_l9 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l1 above team_l3",
      "placed team_l9 below team_l1",
      "moved team_l3 down with the lanes",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l4 and team_p",
    ],
  },
});

test("a platform that serves lanes comes to no other stack by a move", async () => {
  const from = drawn(
    { l1: L1, l2: L2, l3: [220, 560, 600, 96], p: [220, 710, 600, 110] },
    { p: ["x-as-a-service", 520, 683] },
  );
  const { message } = await TOPOLOGY.refusal(withFlow(from, [220, 440, 600, 56]), [
    move(["p"], "below", "l2"),
  ]);
  assert.equal(
    message,
    "op 0 (move): flow_f lies below team_l2, where team_p would go; name another neighbour",
  );
});

test("a flow above a new lane of a stack that stands goes over the lanes, as over any other one", async () => {
  const flow = { op: "add", kind: "flow", name: "F", id: "flow_f", above: "team_l9" };
  for (const [hint, line] of [
    [{}, "placed flow_f above team_l9, further along where it was free"],
    [{ above: "team_l1" }, "placed flow_f above team_l9"],
  ] as const) {
    const { text, lines } = await batch(THREE, [add("l9", hint), flow]);
    assert.deepEqual(parsed(text).flows[0]?.position, { x: 220, y: 40 });
    assert.ok(lines.includes(line));
  }
});

test("what the lanes have no room for is refused, with what stands in the way and no op that would end a service", async () => {
  const cases: readonly (readonly [string, Ops, string, string])[] = [
    [
      GROUPS,
      [use("p2", "l1")],
      "not-facing",
      "op 0 (connect): team_p2 and team_l1 do not face each other: their gap is wider than the interaction; " +
        "leave this connect out",
    ],
    [
      THREE,
      [
        add("l4", { below: "team_l1" }),
        add("p2", { below: "team_l4" }),
        use("p2", "l2"),
        use("p2", "l3"),
        use("p2", "l1"),
        use("p2", "l4"),
      ],
      "no-room",
      "op 5 (connect): no place for team_p2 under team_l4, team_l1, team_l2 and team_l3: team_p serves team_l1, team_l2 " +
        "and team_l3 and not team_l4, so a gap parts them; connect team_p to team_l4 too, or leave this connect out",
    ],
    [
      THREE,
      [add("p2", { leftOf: "team_p" }), use("p2", "l2"), add("l4"), use("p2", "l4")],
      "pair-broken",
      "op 1 (connect): widening team_p2 to reach team_l2 would part int_p from team_l3 and team_p; leave this connect out",
    ],
    [
      SIDES,
      [add("e2"), help("e2", "l1"), help("e2", "l2"), help("e2", "l3")],
      "no-room",
      "op 1 (connect): no room for team_e2 beside team_l1, team_l2 and team_l3 on either side: team_e and team_s are in the way; " +
        "leave one of these connects out",
    ],
    [
      THREE,
      [work("p", "l3")],
      "pair-exists",
      "op 0 (connect): team_l3 stands over team_p, which serves it; two teams have one interaction, and another " +
        "mode would end the service; for the two to work together instead, send " +
        '{"op":"move","ids":["team_l3"],"below":"team_p"} before this connect: team_p no longer serves team_l3 then',
    ],
    // nor above the other lanes that the platform there serves
    [
      GROUPS,
      [add("l5", { above: "team_l4" }), work("l5", "l1")],
      "not-facing",
      "op 1 (connect): team_l5 and team_l1 do not face each other: team_p1 lies between them; leave this connect out",
    ],
    // a lane that provides to the one over it cannot go below the platform that it works with
    [
      drawn(
        { ...LANES, p: P },
        { p: ["collaboration", 520, 525], a: ["x-as-a-service", 520, 387] },
      ),
      [add("l4"), use("p", "l4")],
      "pair-exists",
      "op 1 (connect): team_p serves the lanes over it through the lowest, team_l3, which int_p connects with it as " +
        "collaboration, and two teams have one interaction; remove int_p first",
    ],
    [
      drawn({ ...LANES, p: P }, { p: SERVES, a: ["x-as-a-service", 520, 387] }),
      [together("int_p"), add("l4"), use("p", "l4")],
      "pair-exists",
      "op 2 (connect): team_p serves the lanes over it through the lowest, team_l3, which int_p connects with it as " +
        "collaboration, and two teams have one interaction; leave the set of int_p out",
    ],
    [
      THREE,
      [together("int_p"), move(["l3"], "above", "l1")],
      "pair-broken",
      "the lanes that this batch asks for would part int_p from team_l3 and team_p; leave the set of int_p out",
    ],
    // the move of a platform that a person drew in another team is not offered
    [
      drawn({
        l1: L1,
        l2: L2,
        l3: [1000, 276, 600, 96],
        s: [880, 560, 800, 300],
        p: [900, 700, 600, 110],
      }),
      [use("p", "l3")],
      "not-facing",
      "op 0 (connect): team_p and team_l3 do not face each other: team_s lies between them; " +
        "a person resizes or moves one of them in the Team Topology modeler",
    ],
    [
      THREE,
      [add("p2", { rightOf: "team_p" }), use("p2", "l1")],
      "pair-broken",
      "op 1 (connect): widening team_p2 to reach team_l1 would part int_p from team_l3 and team_p; " +
        "leave this connect out",
    ],
  ];
  for (const [from, ops, code, message] of cases) {
    const refusal = await TOPOLOGY.refusal(from, ops);
    assert.deepEqual([refusal.code, refusal.message], [code, message]);
    assert.equal(refusal.details?.send, undefined);
  }
});

/** the guide's three lanes with a note on the lowest, the triangle and the platform, and one on nothing under it */
const NOTED = (() => {
  const doc = parsed(THREE);
  const note = (id: string, x: number, y: number, attachedTo?: string) => ({
    id: `ann_${id}`,
    text: id,
    position: { x, y },
    size: { width: 200, height: 34 },
    ...(attachedTo === undefined ? {} : { attachedTo }),
  });
  const annotations = [
    note("l3", 860, 420, "team_l3"),
    note("t", 580, 508, "int_p"),
    note("p", 860, 580, "team_p"),
    note("free", 220, 700),
  ];
  return Topology.of({ ...doc, annotations }).text();
})();
const notesOf = (text: string) =>
  Object.fromEntries(
    parsed(text).annotations.map(({ id, position, attachedTo }) => [
      id.slice(4),
      [position.y, attachedTo],
    ]),
  );

test("a note that lay on another one stays there", async () => {
  const doc = parsed(withNote(THREE, [900, 150]));
  const annotations = [...doc.annotations, { ...doc.annotations[0]!, id: "ann_o" }];
  const { text } = await TOPOLOGY.apply(Topology.of({ ...doc, annotations }).text(), [add("l4")]);
  assert.deepEqual(parsed(text).annotations, annotations);
});

test("an interaction that no two teams have is not to connect some that the batch puts there", async () => {
  const from = drawn(
    { l1: [220, 150, 240, 96], l2: [220, 276, 240, 96] },
    { a: ["x-as-a-service", 455, 403] },
  );
  assert.equal(
    (await TOPOLOGY.refusal(from, [add("l3")])).message,
    "the lanes that this batch asks for would connect int_a to team_l2 and team_l3, which it did not connect; " +
      "remove int_a first",
  );
});

test("a lane that leaves a platform which becomes a lane itself is refused as the move that it is", async () => {
  const ops = [
    { op: "retype", id: "team_p", kind: "stream-aligned" },
    move(["l3"], "rightOf", "p"),
  ];
  assert.equal(
    (await TOPOLOGY.refusal(THREE, ops)).message,
    "op 1 (move): the move would part int_p from team_l3 and team_p; remove int_p first",
  );
});

test("notes go with what they are on, one on nothing with what it lies under", async () => {
  const grown = await batch(NOTED, [add("l4")]);
  assert.deepEqual(notesOf(grown.text), {
    l3: [420, "team_l3"],
    t: [634, "int_p"],
    p: [706, "team_p"],
    free: [826, undefined],
  });
  assert.deepEqual(grown.lines.slice(-4), [
    "moved team_p down with the lanes",
    "moved ann_free down with the lanes",
    "moved ann_p with team_p",
    "moved ann_t with int_p",
  ]);
  const less = await batch(NOTED, [remove("team_l3")]);
  assert.deepEqual(notesOf(less.text), {
    l3: [420, undefined],
    t: [382, "int_p"],
    p: [454, "team_p"],
    free: [574, undefined],
  });
  const none = await batch(NOTED, [remove("team_l1", "team_l2", "team_l3")]);
  assert.deepEqual(
    none.lines,
    ["annotation ann_l3: detached, team_l3 removed", "annotation ann_t: detached, int_p removed"],
    "nothing is left to serve",
  );
});

test("the triangle that stands for a connect takes its alias, its notes and what it lacks of a label and colours", async () => {
  const ops: Ops = [
    add("l4"),
    use("p", "l4", { set: { label: "API" }, as: "$i" }),
    { op: "add", kind: "annotation", text: "Soon", on: "$i" },
    { op: "set", id: "$i", set: { fill: "#ff0000" } },
  ];
  const triangle = async (from: string) => {
    const { text, lines } = await batch(from, ops);
    const { interactions, annotations } = parsed(text);
    const [{ id, label, fill }, ...others] = interactions as [InteractionShape];
    assert.deepEqual([id, others], ["int_p", []]);
    assert.deepEqual(
      annotations.map((note) => note.attachedTo),
      ["int_p"],
    );
    return { label, fill, lines: lines.filter((line) => line.includes("int_p")) };
  };
  assert.deepEqual(await triangle(THREE), {
    label: "API",
    fill: "#ff0000",
    lines: [
      'annotation ann_p_l4 "Soon" on int_p',
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      'x-as-a-service interaction int_p: label "API"; set fill',
      "team_p serves team_l4 through int_p, the one triangle of its stack",
    ],
  });
  const own = parsed(THREE);
  const interactions = own.interactions.map((i) => ({ ...i, label: "CI/CD", fill: "#00ff00" }));
  assert.deepEqual(await triangle(Topology.of({ ...own, interactions }).text()), {
    label: "CI/CD",
    fill: "#00ff00",
    lines: [
      'annotation ann_p_l4 "Soon" on int_p',
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      'team_p serves team_l4 through int_p, the one triangle of its stack; it keeps its label "CI/CD" (not "API") and its fill',
    ],
  });
});

// ── the groups that a batch opens ──

// What hints put below a flow or a platform that does not serve it, and new lanes with a platform
// of their own, stand on the drawing guide's grid for several groups: 120 below the lowest
// platform, a flow of their own there and their first lane 110 below that. Over a platform that
// stands beside other lanes a stack stays clear of those.
batchTests({
  "a second group below the platform by hints, each under the one before": {
    from: THREE,
    ops: [
      add("l4", { below: "team_p" }),
      add("l5", { below: "team_l4" }),
      add("p2", { below: "team_l5" }),
      use("p2", "l5"),
      use("p2", "l4"),
    ],
    teams: { l4: [220, 782, 600, 96], l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 below team_p",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "the same below a flow of its own": {
    from: THREE,
    ops: [
      { op: "add", kind: "flow", name: "F2", id: "flow_2", below: "team_p" },
      add("l4", { below: "flow_2" }),
      add("l5", { below: "team_l4" }),
      add("p2", { below: "team_l5" }),
      use("p2", "l5"),
      use("p2", "l4"),
    ],
    teams: { l4: [220, 892, 600, 96], l5: [220, 1018, 600, 96], p2: [220, 1168, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      'flow flow_2 "F2"',
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed flow_2 below team_p",
      "placed team_l4 below flow_2",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "a team that a hint puts above that lane goes where there is room": {
    from: THREE,
    ops: [add("p2"), add("l9"), use("p2", "l9"), add("e", { above: "team_l9" })],
    teams: { e: [460, -104, 120, 200], l9: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l9",
    lines: [
      "x-as-a-service interaction int_p2_l9: team_p2 provides to team_l9",
      "placed team_l9 in a stack of its own",
      "placed team_p2 under team_l9",
      "seated int_p2_l9 on team_l9 and team_p2",
      "placed team_e above team_l9, further along where it was free",
    ],
  },
  "below a flow that a hint puts above the first lane": {
    from: THREE,
    ops: [
      add("l4", { below: "team_p" }),
      { op: "add", kind: "flow", name: "F2", id: "flow_2", above: "team_l4" },
      add("p2", { below: "team_l4" }),
      use("p2", "l4"),
    ],
    teams: { l4: [220, 892, 600, 96], p2: [220, 1042, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      'flow flow_2 "F2"',
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed flow_2 above team_l4",
      "placed team_l4 below team_p",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a third group below the second one's platform goes under all of them": {
    from: GROUPS,
    ops: [add("l5", { below: "team_p1" }), add("p3", { below: "team_l5" }), use("p3", "l5")],
    teams: { l5: [220, 1162, 600, 96], p3: [220, 1312, 600, 110] },
    reads: "p1 > l1 l2, p2 > l3 l4, p3 > l5",
    lines: [
      "x-as-a-service interaction int_p3_l5: team_p3 provides to team_l5",
      "placed team_l5 below team_p1",
      "placed team_p3 under team_l5",
      "seated int_p3_l5 on team_l5 and team_p3",
    ],
  },
  "a platform below another one takes the lanes that it serves there": {
    from: THREE,
    ops: [add("p2", { below: "team_p" }), add("l4"), add("l5"), use("p2", "l4"), use("p2", "l5")],
    teams: { l4: [220, 782, 600, 96], l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 below team_p",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "two lanes below one platform stand in one group": {
    from: THREE,
    ops: [
      add("l4", { below: "team_p" }),
      add("l5", { below: "team_p" }),
      add("p2", { below: "team_l4" }),
      use("p2", "l4"),
      use("p2", "l5"),
    ],
    teams: { l4: [220, 782, 600, 96], l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 below team_p",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "a platform below a new lane that has no hint": {
    from: THREE,
    ops: [add("l4"), add("p2", { below: "team_l4" }), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a lane below a flow goes to the platform that is to serve it": {
    from: FLOW,
    ops: [add("l4", { below: "flow_f" }), use("p", "l4")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "or to the lane that it is to work with": {
    from: FLOW,
    ops: [add("l4", { below: "flow_f" }), work("l4", "l1")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, l1 - l4",
    lines: [
      "collaboration interaction int_l4_l1: between team_l4 and team_l1",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l4_l1 on team_l1 and team_l4",
    ],
  },
  "else into a group of its own": {
    from: FLOW,
    ops: [add("l4", { below: "flow_f" })],
    teams: { l4: [220, 782, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: ["placed team_l4 below flow_f"],
  },
  "a new lane under one of the stack with a platform of its own": {
    from: THREE,
    ops: [add("l4", { below: "team_l3" }), add("p2", { below: "team_l4" }), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "two of them, each below the one before": {
    from: THREE,
    ops: [
      add("l4", { below: "team_l3" }),
      add("l5", { below: "team_l4" }),
      add("p2", { below: "team_l5" }),
      use("p2", "l4"),
      use("p2", "l5"),
    ],
    teams: { l4: [220, 782, 600, 96], l5: [220, 908, 600, 96], p2: [220, 1058, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "placed team_p2 under team_l5",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "a new platform below a lane that another one serves goes to the new lane it serves": {
    from: THREE,
    ops: [add("p2", { below: "team_l3" }), add("l4"), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a new lane below one of another new group has its own platform": {
    from: THREE,
    ops: [
      add("l4"),
      add("p2"),
      use("p2", "l4"),
      add("l5", { below: "team_l4" }),
      add("p3", { below: "team_l5" }),
      use("p3", "l5"),
    ],
    teams: {
      l4: [220, 782, 600, 96],
      l5: [220, 1162, 600, 96],
      p2: [220, 932, 600, 110],
      p3: [220, 1312, 600, 110],
    },
    reads: "p > l1 l2 l3, p2 > l4, p3 > l5",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "x-as-a-service interaction int_p3_l5: team_p3 provides to team_l5",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "placed team_l5 in a stack of its own",
      "placed team_p3 under team_l5",
      "seated int_p2_l4 on team_l4 and team_p2",
      "seated int_p3_l5 on team_l5 and team_p3",
    ],
  },
  "lanes and a platform that nobody has yet stay with the lanes there": {
    from: BARE,
    ops: [add("l3", { below: "team_l2" }), add("p", { below: "team_l3" }), use("p", "l3")],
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
  "a platform beside another one comes in under the new lanes that it alone serves": {
    from: THREE,
    ops: [add("p2", { leftOf: "team_p" }), add("l4"), use("p2", "l4")],
    teams: { l4: [220, 782, 600, 96], p2: [220, 932, 600, 110] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "placed team_p2 under team_l4",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "one beside another stays there where a hint puts the lane above it": {
    from: THREE,
    ops: [add("p2", { rightOf: "team_p" }), add("l4", { above: "team_p2" }), use("p2", "l4")],
    teams: { l4: [950, 392, 240, 96], p2: [880, 542, 380, 130] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_p2 right of team_p",
      "placed team_l4 above team_p2",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a lane over a platform left of the lanes ends where that does": {
    from: LEFT,
    ops: [add("l4"), use("p2", "l4")],
    teams: { l4: [-440, 109, 600, 96] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "one over a platform right of them starts where that does": {
    from: RIGHT,
    ops: [add("l4"), use("p2", "l4")],
    teams: { l4: [880, 109, 600, 96] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "two over a platform beside the first of them": {
    from: HIGH,
    ops: [add("l4"), use("p2", "l4"), add("l5"), use("p2", "l5")],
    teams: { l4: [-440, -54, 600, 96], l5: [-440, 72, 600, 96], p2: [-220, 222, 380, 130] },
    reads: "p > l1 l2 l3, p2 > l4 l5",
    lines: [
      "x-as-a-service interaction int_p2_l5: team_p2 provides to team_l5",
      "team_p2 serves team_l4 through int_p2_l5, the one triangle of its stack",
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "moved team_p2 down with the lanes",
      "seated int_p2_l5 on team_l5 and team_p2",
    ],
  },
  "one is as wide as a platform between lanes": {
    from: BETWEEN,
    ops: [add("l4"), use("p2", "l4")],
    teams: { l4: [-300, 126, 400, 96] },
    reads: "p > l1 l2 l3, p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
});

test("the flow of a group stands 120 below the platform of the one before", async () => {
  const flow = (side: Ops[number]): Ops[number] => ({
    ...{ op: "add", kind: "flow", name: "F2", id: "flow_2" },
    ...side,
  });
  const flowsOf = async (from: string, ops: Ops) => {
    const { flows } = parsed((await batch(from, ops)).text);
    return flows.map((f) => [f.position.x, f.position.y, f.size.width, f.size.height]);
  };
  const lane = add("l4", { below: "flow_2" });
  const below = flow({ below: "team_p" });
  assert.deepEqual(await flowsOf(THREE, [below, lane]), [[220, 782, 600, 56]]);
  const above = [add("l4", { below: "team_p" }), flow({ above: "team_l4" })];
  assert.deepEqual(await flowsOf(THREE, above), [[220, 782, 600, 56]]);
  const over = await flowsOf(THREE, [flow({}), lane]);
  assert.deepEqual(over, [[220, 40, 600, 56]], "one without a hint goes over all of them");
  const alone = await flowsOf(THREE, [below]);
  assert.deepEqual(alone, [[220, 716, 600, 56]], "one over no lanes is close to what it is below");
});

test("a group below a flow that stands under the others goes on from there", async () => {
  const from = withFlow(THREE, [220, 716, 600, 56]);
  const { teams } = await batch(from, [add("l4", { below: "flow_f" })]);
  assert.deepEqual(teams, { l4: [220, 826, 600, 96] });
});

refusalTests({
  "a new lane that a move puts elsewhere than a connect needs": {
    from: drawn(LANES),
    ops: [use("l3", "l1"), add("l4"), move(["l4"], "below", "l1")],
    message:
      "op 0 (connect): team_l3 and team_l1 do not face each other: team_l2 lies between them; leave this connect out",
  },
});

batchTests({
  "a new platform works with the lowest lane of a grouping from under its end where both sides are taken":
    {
      from: drawn(
        {
          p9: [200, 130, 640, 262],
          ...LANES,
          p: P,
          s: [880, 249, 170, 150],
          e: [40, 150, 120, 222],
        },
        {
          p: SERVES,
          s: ["collaboration", 850, 324],
          e: ["facilitating", 190, 198],
          e2: ["facilitating", 190, 324],
        },
      ),
      ops: [add("p2"), work("p2", "l2")],
      teams: {
        l2: [220, 276, 860, 96],
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
        p2: [880, 426, 200, 110],
        p9: [200, 130, 900, 262],
        s: [1140, 249, 170, 150],
      },
      reads: "p > l3, e ~ l1, e ~ l2, l2 - p2, l2 - s, l1 in p9, l2 in p9",
      lines: [
        "collaboration interaction int_p2_l2: between team_p2 and team_l2",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "placed team_p2 under team_l2",
        "widened team_l2 over team_p2",
        "moved team_s right with the end of team_l2",
        "resized team_p9 to the lanes in it",
        "moved int_p with team_l3 and team_p",
        "re-seated int_s on team_l2 and team_s",
        "seated int_p2_l2 on team_l2 and team_p2",
      ],
    },
  "one beside the lowest lane has the team that runs on the platform go right": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 830, 110], s: [880, 249, 170, 150] },
      { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 413] },
    ),
    ops: [add("p2"), work("p2", "l2")],
    teams: { p: [220, 426, 1270, 110], p2: [880, 259, 380, 130], s: [1320, 249, 170, 150] },
    reads: "p > l1 l2 s, l2 - p2",
    lines: [
      "collaboration interaction int_p2_l2: between team_p2 and team_l2",
      "placed team_p2 right of team_l2",
      "moved team_s right over the end of team_p",
      "widened team_p under team_s",
      "re-seated int_s on team_s and team_p",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a lane that a move puts below a further platform goes lowest": {
    from: drawn(
      { l1: L1, l2: [220, 276, 860, 96], p: [220, 426, 600, 110], p2: [880, 426, 200, 110] },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 399] },
    ),
    ops: [move(["l1"], "below", "p2")],
    teams: { l1: [220, 276, 600, 96], l2: [220, 150, 860, 96], p2: [880, 300, 200, 110] },
    reads: "p > l1 l2, p2 > l2",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_l1 below team_l2",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
  "and so does the lane that this one is for": {
    from: drawn(
      { l1: [220, 150, 860, 96], l2: L2, p: [220, 426, 600, 110], p2: [880, 300, 200, 110] },
      { p: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 980, 273] },
    ),
    ops: [move(["l1"], "below", "p2")],
    teams: { l1: [220, 276, 860, 96], l2: [220, 150, 600, 96], p2: [880, 426, 200, 110] },
    reads: "p > l1 l2, p2 > l1",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "moved team_l2 up with the lanes",
      "moved team_l1 below team_l2",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l1 and team_p2",
    ],
  },
  "also where another lane stands over a gap": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 336, 860, 96],
        l3: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
        p2: [880, 486, 200, 110],
      },
      { p: ["x-as-a-service", 520, 585], p2: ["x-as-a-service", 980, 459] },
    ),
    ops: [move(["l2"], "below", "p2")],
    teams: { l2: [220, 462, 860, 96], l3: [220, 336, 600, 96], p2: [880, 612, 200, 110] },
    reads: "p > l2 l3, p2 > l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_l3 up with the lanes",
      "moved team_l2 below team_l3",
      "moved team_p2 down with the lanes",
      "moved int_p2 with team_l2 and team_p2",
    ],
  },
  "a new platform that works with the lowest lane of a grouping stands beside that": {
    from: drawn({ p9: [200, 130, 640, 262], ...LANES, p: P }, { p: SERVES }),
    ops: [add("p2"), work("p2", "l2")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110], p2: [880, 259, 380, 130] },
    reads: "p > l3, l2 - p2, l1 in p9, l2 in p9",
    lines: [
      "collaboration interaction int_p2_l2: between team_p2 and team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "placed team_p2 right of team_l2",
      "moved int_p with team_l3 and team_p",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
});

refusalTests({
  "both sides are taken of a lane in a grouping that is drawn around its platform too": {
    from: drawn(
      { p9: [20, 110, 1050, 572], ...LANES, p: P, s: [880, 249, 170, 150], e: [40, 264, 120, 120] },
      { p: SERVES, s: ["collaboration", 850, 324], e: ["facilitating", 190, 324] },
    ),
    ops: [add("p2"), work("p2", "l2")],
    message:
      "op 1 (connect): no room for team_p2 beside team_l2 on either side: team_s and team_e are in the way; leave this connect out",
  },
  "a lane does not go below a further platform where one serves that lane alone": {
    from: drawn(
      {
        l1: [220, 150, 860, 96],
        l3: [220, 276, 600, 96],
        p2: [880, 300, 200, 110],
        l2: [220, 462, 600, 96],
        p: [220, 612, 600, 110],
      },
      { p2: ["x-as-a-service", 980, 273], p: ["x-as-a-service", 520, 585] },
    ),
    ops: [move(["l2"], "below", "p2")],
    message:
      "op 0 (move): team_p lies below team_p2, where team_l2 would go; name another neighbour",
  },
});
