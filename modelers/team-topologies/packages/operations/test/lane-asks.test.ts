/**
 * How the operations of a batch are read on lanes (src/engine/lane-asks.ts, batch-stacks.ts):
 * hints and moves that name each other, connects that name their teams the other way round, or
 * teams that are no lanes, and what is left to the placement pass.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batchTests,
  help,
  IDLE,
  move,
  remove,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES, withFlow } from "./lane-fixtures.js";

/** two stacks without a platform, a flow of change between them */
const PARTED = withFlow(
  drawn({ l1: L1, l2: L2, l3: [220, 560, 600, 96], l4: [220, 686, 600, 96] }),
  [220, 430, 600, 56],
);
/** the three with an enabling team that helps the platform */
const HELPED = drawn(
  { ...LANES, p: P, e: [40, 547, 120, 120] },
  { p: SERVES, e: ["facilitating", 190, 607] },
);

/** two lanes over a platform drawn around teams of other types */
const INNER = drawn(
  { l1: L1, l2: L2, p: [220, 426, 600, 260], e: [260, 576, 240, 90], s: [540, 576, 240, 90] },
  { p: ["x-as-a-service", 520, 399] },
);
/** beside the first two lanes */
const SPAN = [40, 150, 120, 222] as const;
/** the first of three lanes stands above the break */
const BROKEN = drawn(
  { l1: L1, l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
  { p: ["x-as-a-service", 520, 585] },
);
/** four lanes, and beside every two that follow each other a team, left and right by turns */
const TURNS = drawn(
  {
    ...LANES,
    l4: [220, 528, 600, 96],
    e1: [40, 150, 120, 222],
    e2: [880, 276, 120, 222],
    e3: [40, 402, 120, 222],
  },
  {
    e1: ["facilitating", 190, 198],
    e1_l2: ["facilitating", 190, 324],
    e2: ["facilitating", 850, 324],
    e2_l3: ["facilitating", 850, 450],
    e3: ["facilitating", 190, 450],
    e3_l4: ["facilitating", 190, 576],
  },
);

batchTests({
  "a new lane works with the platform from beside it": {
    from: THREE,
    ops: [add("l4"), move(["l4"], "rightOf", "p"), work("l4", "p")],
    teams: { l4: [880, 559, 240, 96] },
    reads: "p > l1 l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 as the next lane, below team_p, the first slot that parts no seated pair",
      "moved team_l4 right of team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "a hint at a lane that an earlier hint puts first": {
    from: THREE,
    ops: [add("l4", { above: "team_l1" }), add("l5", { below: "team_l4" })],
    teams: {
      l1: [220, 402, 600, 96],
      l2: [220, 528, 600, 96],
      l3: [220, 654, 600, 96],
      l4: [220, 150, 600, 96],
      l5: [220, 276, 600, 96],
      p: [220, 804, 600, 110],
    },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l4 above team_l5",
      "placed team_l5 below team_l4",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a new lane goes below one that a later operation adds": {
    from: THREE,
    ops: [add("l4"), add("l5"), move(["l4"], "below", "l5")],
    teams: { l4: [220, 654, 600, 96], l5: [220, 528, 600, 96], p: [220, 804, 600, 110] },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "placed team_l5 below team_l3",
      "placed team_l4 below team_l5",
      "moved team_p down with the lanes",
    ],
  },
  "several new lanes go below one in their order": {
    from: THREE,
    ops: [add("l4"), add("l5"), move(["l4", "l5"], "below", "l1")],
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
  "a move beside a lane takes a new one out of the stack": {
    from: THREE,
    ops: [add("l4"), move(["l4"], "rightOf", "l2")],
    teams: { l4: [880, 276, 240, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "placed team_l4 as the next lane, below team_p, the first slot that parts no seated pair",
      "moved team_l4 right of team_l2",
    ],
  },
  "a connect that names the lane first": {
    from: THREE,
    ops: [add("e"), add("s"), help("l2", "e"), work("l3", "s")],
    teams: { e: [40, 264, 120, 120], s: [880, 375, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l2, l3 - s",
    lines: [
      "facilitating interaction int_l2_e: between team_l2 and team_e",
      "collaboration interaction int_l3_s: between team_l3 and team_s",
      "placed team_s right of team_l3",
      "placed team_e left of team_l2",
      "seated int_l2_e on team_e and team_l2",
      "seated int_l3_s on team_l3 and team_s",
    ],
  },
  "a lane there works with a new one, named first": {
    from: THREE,
    ops: [add("l4"), work("l1", "l4")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, l1 - l4",
    lines: [
      "collaboration interaction int_l1_l4: between team_l1 and team_l4",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l1_l4 on team_l1 and team_l4",
    ],
  },
  "a platform below its lane by a hint, named by several connects": {
    from: IDLE,
    ops: [add("l4", { below: "team_p" }), use("p", "l1"), use("p", "l4")],
    teams: {
      l1: [220, 462, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 276, 600, 96],
      l4: [220, 588, 600, 96],
      p: [220, 738, 600, 110],
    },
    reads: "p > l1 l4",
    lines: [
      "x-as-a-service interaction int_p_l4: team_p provides to team_l4",
      "team_p serves team_l1 through int_p_l4, the one triangle of its stack",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "placed team_l4 below team_l1",
      "moved team_p down with the lanes",
      "team_p serves team_l1 and team_l4 only; team_l2 and team_l3 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l4 on team_l4 and team_p",
    ],
  },
  "a connect that finds what a team and the platform have says nothing of the lanes": {
    from: HELPED,
    ops: [add("l4"), { ...work("p", "e"), ifAbsent: true }],
    teams: { e: [40, 673, 120, 120], l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, e ~ p",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "int_e already connects team_e and team_p; connect added none (ifAbsent)",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_e down with the lanes",
      "moved int_e with team_e and team_p",
    ],
  },
  "a platform works with the lowest lane, and serves nobody": {
    from: IDLE,
    ops: [work("l3", "p")],
    teams: {},
    reads: "l3 - p",
    lines: [
      "collaboration interaction int_l3_p: between team_l3 and team_p",
      "seated int_l3_p on team_l3 and team_p",
    ],
  },
  "a platform takes the place of another": {
    from: THREE,
    ops: [remove("team_p"), add("p2"), use("p2", "l2"), use("p2", "l3")],
    teams: { l2: [220, 336, 600, 96], l3: [220, 462, 600, 96], p2: [220, 612, 600, 110] },
    reads: "p2 > l2 l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p2 serves team_l2 through int_p2_l3, the one triangle of its stack",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "placed team_p2 under team_l3",
      "team_p2 serves team_l2 and team_l3 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a lane goes with the team that helped it alone": {
    from: SIDES,
    ops: [remove("team_l1", "team_l2", "team_e")],
    teams: { s: [880, 375, 170, 150] },
    reads: "p > l3",
    lines: ["moved team_s down with the lanes"],
  },
  "a platform that is to go below a lane stands there": {
    from: THREE,
    ops: [add("l4"), move(["p"], "below", "l1")],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "two teams serve one lane, from left to right as asked": {
    from: THREE,
    ops: [add("s"), use("s", "l2"), add("e"), use("e", "l2")],
    teams: { e: [1110, 426, 120, 200], l2: [220, 276, 1010, 96], s: [880, 426, 170, 150] },
    reads: "p > l1 l2 l3, e > l2, s > l2",
    lines: [
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "x-as-a-service interaction int_e_l2: team_e provides to team_l2",
      "placed team_s under team_l2",
      "placed team_e under team_l2",
      "widened team_l2 over team_e",
      "seated int_s_l2 on team_l2 and team_s",
      "seated int_e_l2 on team_l2 and team_e",
    ],
  },
  "a new lane that takes the id of one stands in a stack of its own": {
    from: BROKEN,
    ops: [add("p2"), remove("team_l2"), add("l2"), use("p2", "l2")],
    teams: {
      l2: [220, 716, 600, 96],
      l3: [220, 336, 600, 96],
      p: [220, 486, 600, 110],
      p2: [220, 866, 600, 110],
    },
    reads: "p > l3, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "placed team_l2 in a stack of its own",
      "placed team_p2 under team_l2",
      "moved int_p with team_l3 and team_p",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a set has a subsystem that a person put under the end of a lane serve it, and widens nothing": {
    from: drawn({ l1: L1, s: [700, 276, 240, 110] }, { s: ["collaboration", 760, 261, [112, 72]] }),
    ops: [{ op: "set", id: "int_s", set: { mode: "x-as-a-service" } }],
    teams: {},
    reads: "s > l1 (72)",
    lines: ["x-as-a-service interaction int_s: mode collaboration -> x-as-a-service"],
  },
  "a new lane has the width of the others where the lowest stands a pixel off": {
    from: drawn({ l1: L1, l2: L2, l3: [219, 402, 600, 96], p: P }, { p: SERVES }),
    ops: [add("l4")],
    teams: { l4: [219, 528, 601, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a team stays beside a lane that becomes another team, and its other lane goes": {
    from: drawn(
      { ...LANES, p: P, e: [40, 150, 120, 222] },
      { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    ops: [remove("team_l2"), { op: "retype", id: "team_l1", kind: "enabling" }],
    teams: {},
    reads: "p > l3, e ~ l1",
    lines: [
      "team team_l1: stream-aligned -> enabling",
      "team_p no longer serves team_l1, stacked over it before",
    ],
  },
});

test("a batch that no drawing of lanes can say is refused, with what is in the way", async () => {
  const cases: readonly [string, Ops, string][] = [
    [
      THREE,
      [move(["l1"], "above", "l1")],
      "op 0 (move): team_l1 cannot move above itself; name a neighbour that stays",
    ],
    [
      THREE,
      [move(["l1", "l2"], "above", "l2")],
      "op 0 (move): team_l2 cannot move above itself; name a neighbour that stays",
    ],
    [
      THREE,
      [add("s"), use("s", "p")],
      "op 1 (connect): team_s and team_p do not face each other; leave this connect out",
    ],
    [
      THREE,
      [add("s"), use("s", "l1"), use("s", "l2")],
      "op 1 (connect): team_s and team_l1 do not face each other; leave this connect out",
    ],
    [
      THREE,
      [add("s", { rightOf: "team_l1" }), use("s", "l1")],
      "op 1 (connect): an x-as-a-service needs its provider below the team it serves, and team_s and team_l1 sit side by side; leave this connect out",
    ],
    [
      THREE,
      [add("e", { leftOf: "team_l1" }), help("e", "l3")],
      'op 1 (connect): team_e and team_l3 do not face each other; send instead {"op":"move","ids":["team_e"],"rightOf":"team_l3"}, then this connect again',
    ],
    [
      THREE,
      [add("l4"), move(["p"], "above", "l1")],
      "op 1 (move): the move would part int_p from team_l4 and team_p; remove int_p first",
    ],
    // a hint puts the new lane beside the platform, whatever else that comes to serve; of two that name each other the later one counts
    [
      THREE,
      [add("l4", { rightOf: "team_p" }), use("p", "l4"), add("l5"), use("p", "l5")],
      "op 1 (connect): an x-as-a-service needs its provider below the team it serves, and team_p and team_l4 sit side by side; leave this connect out",
    ],
    [
      drawn({ ...LANES, p: [880, 402, 600, 110] }),
      [use("p", "l3")],
      'op 0 (connect): an x-as-a-service needs its provider below the team it serves, and team_p and team_l3 sit side by side; send instead {"op":"move","ids":["team_p"],"below":"team_l3"}, then this connect again',
    ],
    [
      drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["collaboration", 520, 273] }),
      [{ op: "retype", id: "team_l1", kind: "complicated-subsystem" }, add("p2"), use("p2", "l1")],
      "op 2 (connect): team_p2 and team_l1 do not face each other: team_p lies between them; leave this connect out",
    ],
    // no connect names the team that has no room: one op alone put the lanes in another order, or two did
    [
      drawn(
        {
          ...LANES,
          l3: [220, 402, 830, 96],
          p: P,
          e: [880, 150, 120, 222],
          e2: [40, 390, 120, 120],
          s: [880, 552, 170, 150],
          s2: [1110, 375, 170, 150],
        },
        {
          e1: ["facilitating", 850, 198],
          e2: ["facilitating", 850, 324],
          e3: ["facilitating", 190, 450],
          s: ["x-as-a-service", 965, 525],
          s2: ["collaboration", 1080, 450],
          p: SERVES,
        },
      ),
      [move(["l2"], "below", "l3")],
      "op 0 (move): no room for team_e beside team_l1 and team_l2 on either side: team_l3, team_s and team_e2 are in the way; leave this move out",
    ],
    [
      TURNS,
      [work("l1", "l4")],
      "op 0 (connect): no room for team_e3 beside team_l3 and team_l4 on either side: team_e1 and team_e2 are in the way; leave this connect out",
    ],
    [
      TURNS,
      [work("l1", "l4"), move(["l1"], "below", "l3")],
      "no room for team_e3 beside team_l3 and team_l4 on either side: team_e1 and team_e2 are in the way",
    ],
    [
      SIDES,
      [add("l4"), move(["p"], "below", "s")],
      "op 1 (move): team_l3 and team_l4 lie below team_s, where team_p would go; name another neighbour",
    ],
    [
      SIDES,
      [add("e2", { rightOf: "team_l2" }), help("e2", "l2")],
      "op 1 (connect): team_e2 and team_l2 do not face each other: team_s lies between them; leave this connect out",
    ],
    [
      SIDES,
      [{ op: "set", id: "int_e1", set: { mode: "x-as-a-service" } }],
      "op 0 (set): int_e1 sits between team_e and team_l1 side by side, and an x-as-a-service needs its provider below the team it serves; leave this set out",
    ],
    [
      drawn({ ...LANES, p: P }, { p: SERVES, a: ["collaboration", 520, 261] }),
      [use("l1", "l2")],
      "op 0 (connect): int_a already connects team_l1 and team_l2; it cannot become an x-as-a-service from team_l1 to team_l2: team_l1 sits above team_l2, and the provider sits below the team it serves; leave this connect out",
    ],
    // a team beside a platform, and a platform beside a lane
    [
      drawn(
        { ...LANES, p: P, e: [40, 547, 120, 120] },
        { p: SERVES, e: ["facilitating", 190, 607] },
      ),
      [{ op: "set", id: "int_e", set: { mode: "x-as-a-service" } }],
      "op 0 (set): int_e sits between team_e and team_p side by side, and an x-as-a-service needs its provider below the team it serves; leave this set out",
    ],
    [
      SIDES,
      [{ op: "set", id: "int_s", set: { mode: "x-as-a-service" } }, work("s", "l1")],
      "op 0 (set): team_s and team_l2 do not face each other; leave this set out",
    ],
    // where a connect would be told to send the move below first
    [
      drawn({ l1: L1, s: [880, 123, 170, 150] }, { s: ["collaboration", 850, 198] }),
      [{ op: "set", id: "int_s", set: { mode: "x-as-a-service" } }, move(["l1"], "below", "s")],
      "op 0 (set): an x-as-a-service needs its provider below the team it serves, and team_s and team_l1 sit side by side; leave this set out",
    ],
    // a platform that serves another stack is not under this one, whatever else the batch does to it
    [
      drawn(
        {
          l1: L1,
          l2: L2,
          p1: [220, 426, 600, 110],
          l3: [220, 656, 600, 96],
          l4: [220, 782, 600, 96],
          p2: [220, 932, 600, 110],
        },
        { p1: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 905] },
      ),
      [move(["l1"], "above", "l3"), move(["p1"], "below", "l3")],
      "op 1 (move): team_l4 lies below team_l3, where team_p1 would go; name another neighbour",
    ],
    // no team leaves the one that a person drew around it
    [
      INNER,
      [help("e", "l2")],
      "op 0 (connect): team_e and team_l2 do not face each other: team_p lies between them; leave this connect out",
    ],
    [
      INNER,
      [work("s", "p")],
      "op 0 (connect): team_s and team_p do not face each other; leave this connect out",
    ],
    [
      INNER,
      [use("s", "l2")],
      "op 0 (connect): team_s and team_l2 do not face each other: team_p lies between them; leave this connect out",
    ],
    // a service that nothing would say: its provider beside the lane, or under the end of another one
    [
      SIDES,
      [move(["s"], "rightOf", "l2"), { op: "set", id: "int_s", set: { mode: "x-as-a-service" } }],
      "op 1 (set): team_s would not stand below team_l2, and so not read as serving it; leave this set out",
    ],
    [
      drawn(
        { l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
        { p: SERVES, s: ["x-as-a-service", 965, 525] },
      ),
      [{ op: "retype", id: "team_s", kind: "platform" }, use("s", "l1")],
      "op 1 (connect): team_s would not stand below team_l1, and so not read as serving it; leave this connect out",
    ],
    // a team under the end of one lane that helps the next goes with one of them
    [
      drawn(
        { l1: L1, l2: [220, 276, 830, 96], l3: LANES.l3, p: P, e: SPAN, s: [880, 426, 170, 150] },
        {
          p: SERVES,
          e1: ["facilitating", 190, 198],
          e2: ["facilitating", 190, 324],
          s: ["x-as-a-service", 965, 399],
          w: ["collaboration", 850, 462],
        },
      ),
      [add("l4"), use("l4", "l1")],
      "the lanes that this batch asks for would part int_s from team_l2 and team_s; remove int_s first",
    ],
    [
      SIDES,
      [move(["l1", "e"], "below", "l3")],
      "op 0 (move): team_p lies below team_l3, where team_l1 and team_e would go; name another neighbour",
    ],
    [
      PARTED,
      [add("l5", { below: "team_l1" }), add("p"), use("p", "l5")],
      "the lanes that this batch asks for would put team_p on flow_f",
    ],
    [
      PARTED,
      [add("p"), add("p2"), add("p3"), use("p", "l4"), use("p2", "l4"), use("p3", "l4")],
      "op 5 (connect): team_p stands under the lanes, which leaves team_p3 no room beside it there; a person makes team_p narrower in the Team Topology modeler, or team_p3 serves lanes of its own",
    ],
    // one that finds no room itself stays where it is, in the way of the next
    [
      drawn(
        {
          l1: L1,
          p: [220, 300, 600, 110],
          e: [40, 138, 120, 120],
          s: [880, 123, 170, 150],
          s2: [880, 303, 170, 100],
        },
        { e: ["facilitating", 190, 198], s: ["collaboration", 850, 198] },
      ),
      [work("s2", "l1"), add("e2"), help("e2", "l1"), help("e2", "p")],
      "op 2 (connect): no room for team_e2 beside team_l1 and team_p on either side: team_e, team_s and team_s2 are in the way; leave one of these connects out",
    ],
    [
      drawn(
        { ...LANES, p: P, e: [40, 158, 120, 80], e2: [40, 284, 120, 80], s: [880, 249, 170, 150] },
        {
          p: SERVES,
          s: ["collaboration", 850, 324],
          e: ["facilitating", 190, 198],
          e2: ["facilitating", 190, 324],
          a: ["collaboration", 400, 261],
          b: ["collaboration", 400, 387],
        },
      ),
      [help("e", "l3")],
      "op 0 (connect): no room for team_e beside team_l1 and team_l3 on either side: team_e2 and team_s are in the way; leave this connect out",
    ],
    [
      drawn({ ...LANES, p: P, l4: [1120, 150, 600, 96], l5: [1120, 276, 600, 96] }, { p: SERVES }),
      [add("e"), help("e", "l1"), help("e", "l5")],
      "op 1 (connect): no room for team_e beside team_l1 and team_l5 on either side: no place beside one of them reaches them all; leave one of these connects out",
    ],
    [
      drawn({ l1: L1, l2: [220, 380, 600, 96], l3: [220, 506, 600, 96] }),
      [work("l1", "l2")],
      "op 0 (connect): team_l1 and team_l2 do not face each other: their gap is wider than the interaction; leave this connect out",
    ],
    [
      drawn({ ...LANES }, { s: ["x-as-a-service", 400, 261] }),
      [move(["l2"], "above", "l1")],
      "the lanes that this batch asks for would part int_s from team_l1 and team_l2; remove int_s first",
    ],
    [
      drawn({ ...LANES, p: P }, { p: SERVES, w: ["collaboration", 400, 261] }),
      [move(["l1"], "rightOf", "l3")],
      "op 0 (move): the move would part int_w from team_l1 and team_l2; remove int_w first",
    ],
    [
      drawn(
        { l1: [220, 150, 830, 96], l2: L2, l3: LANES.l3, p: P, s: [880, 300, 170, 100] },
        { p: SERVES, s: ["x-as-a-service", 965, 273] },
      ),
      [use("s", "l3")],
      "op 0 (connect): team_s and team_l3 do not face each other; leave this connect out",
    ],
    [
      drawn(
        { ...LANES, p: P, e: [40, 284, 120, 80], s: [40, 150, 120, 80] },
        { p: SERVES, e: ["facilitating", 190, 324], w: ["collaboration", 100, 257] },
      ),
      [add("l4", { above: "team_l1" })],
      "the lanes that this batch asks for would part int_w from team_s and team_e; remove int_w first",
    ],
    [
      drawn(
        { l1: [220, 150, 1300, 96], l2: L2, l3: LANES.l3, p: P, p2: [900, 300, 600, 110] },
        { p: SERVES, p2: ["x-as-a-service", 1200, 273] },
      ),
      [add("l4"), use("p2", "l4")],
      "the lanes that this batch asks for would put team_l1 on team_p2",
    ],
    [
      drawn({ l1: L1, l2: L2 }),
      [add("s", { below: "team_l2" }), use("s", "l1")],
      "op 1 (connect): team_s and team_l1 do not face each other: team_l2 lies between them; leave this connect out",
    ],
    // a team that a person drew around another one is not moved out of the way without it, nor that one alone
    [
      drawn({ ...LANES, p: P, s2: [900, 402, 170, 96], e: [910, 412, 80, 40] }, { p: SERVES }),
      [add("s"), use("s", "l3")],
      "the lanes that this batch asks for would put team_l3 on team_e",
    ],
    [
      drawn({ ...LANES, p: P, s2: [1000, 390, 300, 150], e: [1200, 410, 80, 40] }, { p: SERVES }),
      [add("s"), use("s", "l3")],
      "the lanes that this batch asks for would put team_l3 on team_s2",
    ],
    // a lane that a platform serves through the stack below it works with that, too
    [
      drawn(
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
      [add("l5", { above: "team_l1" })],
      "the lanes that this batch asks for would put team_s on team_l3",
    ],
  ];
  for (const [from, ops, message] of cases)
    assert.equal(await TOPOLOGY.refusal(from, ops).then((r) => r.message, String), message);
});
