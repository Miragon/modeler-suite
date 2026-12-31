/**
 * New diagrams, which start as lanes on the drawing guide's grid (src/engine/stack-drawing.ts,
 * topology-draft.ts, default-places.ts): in one batch and call by call, with hints and without.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { parsed, topology } from "./engine-team-topology-fixtures.js";
import {
  add,
  batch,
  batchTests,
  help,
  move,
  refusalTests,
  remove,
  set,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, withFlow } from "./lane-fixtures.js";

const NEW = topology([]);

batchTests({
  "a platform comes up with a team on it that stays below a lane over a further platform": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 276, 830, 96],
        l3: [220, 432, 600, 96],
        p: [220, 582, 830, 110],
        p2: [1110, 300, 380, 130],
        s: [880, 426, 170, 102],
      },
      {
        p2_l1: ["x-as-a-service", 1300, 273],
        p_s: ["x-as-a-service", 965, 555],
        s_l2: ["x-as-a-service", 965, 399],
      },
    ),
    ops: [set("int_s_l2", "facilitating")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 276, 600, 96],
      p: [220, 552, 830, 110],
      s: [880, 399, 170, 102],
    },
    reads: "p > s, p2 > l1, l2 ~ s",
    lines: [
      "facilitating interaction int_s_l2: mode x-as-a-service -> facilitating",
      "re-seated int_p_s on team_s and team_p",
      "moved team_l3 up with the lanes",
      "narrowed team_l2, as team_s no longer stands under its end",
      "moved team_p up with the lanes",
      "moved team_s right of team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a further platform goes down with the first where the two work together": {
    from: drawn(
      {
        l1: [220, 276, 600, 96],
        l2: [220, 150, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 300, 380, 130],
      },
      {
        l1_l2: ["x-as-a-service", 520, 261],
        p2_l2: ["x-as-a-service", 1070, 273],
        p_p2: ["collaboration", 850, 428],
      },
    ),
    ops: [add("l3"), work("l3", "l1")],
    teams: { l3: [220, 402, 600, 96], p2: [880, 426, 380, 130], p: [220, 552, 600, 110] },
    reads: "p2 > l2, l1 - l3, l1 > l2, p - p2",
    lines: [
      "collaboration interaction int_l3_l1: between team_l3 and team_l1",
      "re-seated int_p2_l2 on team_l2 and team_p2, as high as the gap between them needs",
      "placed team_l3 below team_l1",
      "moved team_p down with the lanes",
      "moved team_p2 down with the lanes",
      "moved int_p_p2 with team_p and team_p2",
      "seated int_l3_l1 on team_l1 and team_l3",
    ],
  },
  "a platform stays where a team on it would come up beside a wider lane": {
    from: drawn(
      {
        l1: [220, 336, 600, 96],
        l2: [220, 150, 1040, 96],
        p: [220, 486, 1270, 110],
        p2: [880, 300, 380, 130],
        s: [1320, 309, 170, 150],
      },
      {
        l2_p2: ["collaboration", 1070, 273],
        p_l1: ["x-as-a-service", 520, 459],
        p_s: ["x-as-a-service", 1405, 473],
      },
    ),
    ops: [remove("team_l1")],
    teams: {},
    reads: "p > s, l2 - p2",
    lines: [],
  },
  "a further platform whose lane goes stays with the team that runs on it": {
    from: drawn(
      {
        l1: [220, 276, 1040, 96],
        l2: [220, 150, 600, 96],
        l3: [220, 402, 600, 96],
        p: [220, 552, 600, 110],
        p2: [880, 426, 610, 130],
        s: [1320, 249, 170, 150],
      },
      {
        l1_l2: ["x-as-a-service", 520, 261],
        l1_p2: ["collaboration", 1070, 399],
        p2_s: ["x-as-a-service", 1405, 413],
      },
    ),
    ops: [remove("team_l1")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p2 > s",
    lines: ["moved team_l3 up with the lanes", "moved team_p up with the lanes"],
  },
  "a further platform whose lane goes comes up out of the way of the first": {
    from: drawn(
      {
        l1: [220, 462, 600, 96],
        l2: [220, 150, 600, 96],
        l3: [220, 276, 1040, 96],
        p: [220, 612, 1270, 110],
        p2: [880, 426, 380, 130],
        s: [1320, 435, 170, 150],
      },
      {
        p2_l3: ["x-as-a-service", 1070, 399],
        p_l1: ["x-as-a-service", 520, 585],
        p_s: ["x-as-a-service", 1405, 599],
      },
    ),
    ops: [remove("team_l3")],
    teams: {
      l1: [220, 336, 600, 96],
      p2: [880, 300, 380, 130],
      p: [220, 486, 1270, 110],
      s: [1320, 309, 170, 150],
    },
    reads: "p > l1 s",
    lines: [
      "moved team_l1 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_s up with the lanes",
      "moved team_p2 up with the lanes",
      "moved int_p_l1 with team_l1 and team_p",
      "moved int_p_s with team_s and team_p",
    ],
  },
  "a further platform whose lane goes comes up with the one that works with it": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1040, 96],
        l3: [220, 402, 600, 96],
        p: [220, 552, 600, 110],
        p2: [880, 426, 380, 130],
        s: [880, 123, 170, 150],
      },
      {
        l1_s: ["collaboration", 850, 198],
        l3_p2: ["collaboration", 850, 462],
        p2_l2: ["x-as-a-service", 1070, 399],
      },
    ),
    ops: [remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p2: [880, 300, 380, 130], p: [220, 426, 600, 110] },
    reads: "l1 - s, l3 - p2",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_l3_p2 with team_l3 and team_p2",
    ],
  },
  "a further platform whose lane goes comes up with the team that runs on it": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1040, 96],
        p: [220, 426, 600, 110],
        p2: [880, 426, 610, 130],
        s: [1320, 249, 170, 150],
      },
      {
        l2_p2: ["collaboration", 1070, 399],
        p2_s: ["x-as-a-service", 1405, 413],
        p_p2: ["collaboration", 850, 481],
      },
    ),
    ops: [remove("team_l2")],
    teams: { p2: [880, 300, 610, 130], p: [220, 300, 600, 110], s: [1320, 123, 170, 150] },
    reads: "p2 > s, p - p2",
    lines: [
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_s up with the lanes",
      "moved int_p2_s with team_s and team_p2",
      "moved int_p_p2 with team_p and team_p2",
    ],
  },
  "a further platform whose lane goes stays where a team at another lane is in its way up": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 462, 1040, 96],
        l3: [220, 276, 600, 96],
        p: [220, 612, 600, 110],
        p2: [880, 612, 380, 130],
        s: [880, 300, 170, 150],
      },
      {
        l3_s: ["collaboration", 850, 336],
        p2_l2: ["x-as-a-service", 1070, 585],
        s_l1: ["x-as-a-service", 965, 273],
      },
    ),
    ops: [remove("team_l2")],
    teams: { p: [220, 426, 600, 110] },
    reads: "l3 - s, s > l1",
    lines: ["moved team_p up with the lanes"],
  },
  "a platform comes up to the lane again once the team between them is gone": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 454, 830, 110], s: [880, 300, 170, 100] },
      {
        a: ["x-as-a-service", 635, 350, [88, 232]],
        b: ["x-as-a-service", 965, 273],
        c: ["x-as-a-service", 965, 427],
      },
    ),
    ops: [remove("team_s")],
    teams: { l1: [220, 150, 600, 96], p: [220, 300, 830, 110] },
    reads: "p > l1",
    lines: [
      "re-seated int_a on team_l1 and team_p, as high as the gap between them needs",
      "moved team_p up with the lanes",
      "narrowed team_l1, as team_s no longer stands under its end",
    ],
  },
  "lanes, a platform and the teams beside them in one batch": {
    from: NEW,
    ops: [
      add("l1"),
      add("l2"),
      add("p"),
      add("e"),
      add("s"),
      use("p", "l1"),
      use("p", "l2"),
      help("e", "l1"),
      help("e", "l2"),
      work("s", "l2"),
    ],
    teams: {
      e: [40, 150, 120, 222],
      l1: [220, 150, 600, 96],
      l2: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s: [880, 249, 170, 150],
    },
    reads: "p > l1 l2, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "placed team_l1 above team_l2",
      "placed team_l2 below team_l1",
      "placed team_p under team_l2",
      "placed team_s right of team_l2",
      "placed team_e left of team_l1 and team_l2",
      "seated int_p_l2 on team_l2 and team_p",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_e_l2 on team_e and team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "a lane that the platform does not serve stands above the break": {
    from: NEW,
    ops: [add("l1"), add("l2"), add("l3"), add("p"), use("p", "l1"), use("p", "l3")],
    teams: {
      l1: [220, 336, 600, 96],
      l2: [220, 150, 600, 96],
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l1 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p serves team_l1 through int_p_l3, the one triangle of its stack",
      "placed team_l2 above team_l1",
      "placed team_l1 below team_l2",
      "placed team_l3 below team_l1",
      "placed team_p under team_l3",
      "team_p serves team_l1 and team_l3 only; team_l2 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "each next to the one before": {
    from: NEW,
    ops: [
      add("l1"),
      add("l2", { below: "team_l1" }),
      add("p", { below: "team_l2" }),
      add("e", { leftOf: "team_l1" }),
      add("s", { below: "team_l1" }),
      use("p", "l2"),
      use("p", "l1"),
      help("e", "l1"),
      use("s", "l1"),
    ],
    teams: {
      e: [40, 138, 120, 120],
      l1: [220, 150, 830, 96],
      l2: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s: [880, 300, 170, 150],
    },
    reads: "p > l1 l2, e ~ l1, s > l1",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "widened team_l1 over team_s",
      "placed team_l2 below team_l1",
      "placed team_p under team_l2",
      "placed team_s under team_l1",
      "placed team_e left of team_l1",
      "seated int_p_l2 on team_l2 and team_p",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
  "a lane above the platform that came before it": {
    from: NEW,
    ops: [add("p"), add("l1", { above: "team_p" })],
    teams: { l1: [220, 150, 600, 96], p: [220, 300, 600, 110] },
    reads: "",
    lines: ["placed team_l1 as the first lane", "placed team_p under team_l1"],
  },
  "a platform and the teams beside the lanes, before any lane": {
    from: NEW,
    ops: [add("e"), add("s"), add("p")],
    teams: { e: [40, 150, 120, 200], p: [220, 300, 600, 110], s: [880, 123, 170, 150] },
    reads: "",
    lines: [
      "placed team_p with room for the first lane above",
      "placed team_e left of the stream-aligned teams",
      "placed team_s right of the stream-aligned teams",
    ],
  },
  "two platforms, each with a lane of its own": {
    from: NEW,
    ops: [add("l1"), add("l2"), add("p1"), add("p2"), use("p1", "l1"), use("p2", "l2")],
    teams: {
      l1: [220, 150, 600, 96],
      l2: [220, 530, 600, 96],
      p1: [220, 300, 600, 110],
      p2: [220, 680, 600, 110],
    },
    reads: "p1 > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p1_l1: team_p1 provides to team_l1",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_l1 as the first lane",
      "placed team_p1 under team_l1",
      "placed team_l2 in a stack of its own",
      "placed team_p2 under team_l2",
      "seated int_p1_l1 on team_l1 and team_p1",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "the first lane goes over the uppermost of two platforms": {
    from: drawn({ p1: [220, 600, 600, 110], p2: [220, 300, 600, 110] }),
    ops: [add("l1")],
    teams: { l1: [220, 150, 600, 96] },
    reads: "",
    lines: ["placed team_l1 as the first lane"],
  },
  "the first lane over a platform stands in the place that is free there": {
    from: drawn({ p: [220, 300, 600, 110] }),
    ops: [add("l1"), use("p", "l1")],
    teams: { l1: [220, 150, 600, 96] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "placed team_l1 as the first lane",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "a platform with less room over it than its lanes need gives way": {
    from: drawn(
      { p: [220, 100, 600, 110], e: [40, 100, 120, 110] },
      { e: ["facilitating", 190, 155] },
    ),
    ops: [add("l1"), add("l2"), use("p", "l1"), use("p", "l2")],
    teams: {
      e: [40, 226, 120, 110],
      l1: [220, -50, 600, 96],
      l2: [220, 76, 600, 96],
      p: [220, 226, 600, 110],
    },
    reads: "p > l1 l2, e ~ p",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "placed team_l1 above team_l2",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "moved team_e down with the lanes",
      "moved int_e with team_e and team_p",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "groups one below the other on a new diagram": {
    from: NEW,
    ops: [
      add("l1"),
      add("p1", { below: "team_l1" }),
      use("p1", "l1"),
      add("l2", { below: "team_p1" }),
      add("p2", { below: "team_l2" }),
      use("p2", "l2"),
    ],
    teams: {
      l1: [220, 150, 600, 96],
      l2: [220, 530, 600, 96],
      p1: [220, 300, 600, 110],
      p2: [220, 680, 600, 110],
    },
    reads: "p1 > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p1_l1: team_p1 provides to team_l1",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_l1 as the first lane",
      "placed team_p1 under team_l1",
      "placed team_l2 below team_p1",
      "placed team_p2 under team_l2",
      "seated int_p1_l1 on team_l1 and team_p1",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a new lane that no connect names goes to the first of two new stacks": {
    from: withFlow(drawn({}), [220, 40, 600, 56]),
    ops: [add("p1"), add("l1"), use("p1", "l1"), add("p2"), add("l2"), use("p2", "l2"), add("l3")],
    teams: {
      l1: [220, 336, 600, 96],
      l2: [220, 716, 600, 96],
      l3: [220, 150, 600, 96],
      p1: [220, 486, 600, 110],
      p2: [220, 866, 600, 110],
    },
    reads: "p1 > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p1_l1: team_p1 provides to team_l1",
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_l3 above team_l1",
      "placed team_l1 below team_l3",
      "placed team_p1 under team_l1",
      "placed team_l2 in a stack of its own",
      "placed team_p2 under team_l2",
      "team_p1 serves team_l1 only; team_l3 stands above the gap, connect it too if the platform serves it",
      "seated int_p1_l1 on team_l1 and team_p1",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a flow of change over the first lane": {
    from: NEW,
    ops: [{ op: "add", kind: "flow", name: "F", id: "flow_f" }, add("l1")],
    teams: { l1: [220, 150, 600, 96] },
    reads: "",
    lines: ['flow flow_f "F"', "placed team_l1 as the first lane", "placed flow_f above the teams"],
  },
  "the first lane stands clear of a flow of change that a person drew lower": {
    from: withFlow(NEW, [220, 90.4, 600, 56]),
    ops: [add("l1")],
    teams: { l1: [220, 200, 600, 96] },
    reads: "",
    lines: ["placed team_l1 as the first lane"],
  },
  "a team that stands higher than the only platform is none that lanes stand on": {
    from: drawn({ e: [0, 100, 120, 120], p: [220, 400, 600, 110] }),
    ops: [add("l1")],
    teams: { l1: [220, 250, 600, 96] },
    reads: "",
    lines: ["placed team_l1 as the first lane"],
  },
  "a platform below another one": {
    from: NEW,
    ops: [add("l1"), add("p1"), add("p2", { below: "team_p1" }), use("p1", "l1")],
    teams: { l1: [220, 150, 600, 96], p1: [220, 300, 600, 110], p2: [330, 464, 380, 130] },
    reads: "p1 > l1",
    lines: [
      "x-as-a-service interaction int_p1_l1: team_p1 provides to team_l1",
      "placed team_l1 as the first lane",
      "placed team_p1 under team_l1",
      "placed team_p2 below team_p1",
      "seated int_p1_l1 on team_l1 and team_p1",
    ],
  },
  "the decimals of a team over a platform do not go on to its first lane": {
    from: drawn({ p1: [220, 100.3, 600, 110.4], p2: [220, 380, 600, 110] }),
    ops: [add("l1"), use("p2", "l1")],
    teams: { l1: [220, 331, 600, 96], p2: [220, 481, 600, 110] },
    reads: "p2 > l1",
    lines: [
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_l1 as the first lane",
      "moved team_p2 down with the lanes",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "a new lane ends further out where as many lanes end there": {
    from: drawn(
      {
        l1: L1,
        l2: [220, 276, 700, 96],
        l3: [220, 402, 700.4, 96],
        l4: [220, 528, 600, 96],
        p: [220, 678, 600, 110],
      },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [add("l5")],
    teams: { l5: [220, 654, 700, 96], p: [220, 804, 600, 110] },
    reads: "p > l1 l2 l3 l4 l5",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l4",
      "moved team_p down with the lanes",
    ],
  },
  "the first lane of a stack is as wide as the one lane of another": {
    from: drawn(
      { l1: [220, 150, 500, 96], p1: [220, 300, 500, 110], p2: [1000, 300, 500, 110] },
      { p1: ["x-as-a-service", 470, 273] },
    ),
    ops: [add("l2"), use("p2", "l2")],
    teams: { l2: [1000, 150, 500, 96] },
    reads: "p1 > l1, p2 > l2",
    lines: [
      "x-as-a-service interaction int_p2_l2: team_p2 provides to team_l2",
      "placed team_l2 in a stack of its own",
      "seated int_p2_l2 on team_l2 and team_p2",
    ],
  },
  "a new lane reaches over all of a stack where no lane does": {
    from: drawn({ l1: L1, l2: [235, 276, 700, 96] }),
    ops: [add("l3")],
    teams: { l3: [220, 402, 700, 96] },
    reads: "",
    lines: ["placed team_l3 below team_l2"],
  },
  "the first lane over a platform stands right above it where the flow over it goes": {
    from: withFlow(drawn({ p: [220, 276, 600, 110], l1: [220, 476, 600, 96] }), [220, 40, 600, 56]),
    ops: [remove("flow_f"), add("l5"), use("p", "l5")],
    teams: { l5: [220, 126, 600, 96] },
    reads: "p > l5",
    lines: [
      "x-as-a-service interaction int_p_l5: team_p provides to team_l5",
      "placed team_l5 in a stack of its own",
      "seated int_p_l5 on team_l5 and team_p",
    ],
  },
  "a platform that comes up to its lane stands on a whole number": {
    from: drawn({ l1: [220, 150, 600, 96.6], p: [220, 400, 600, 110] }),
    ops: [use("p", "l1")],
    teams: { p: [220, 301, 600, 110] },
    reads: "p > l1",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "moved team_p up with the lanes",
      "seated int_p_l1 on team_l1 and team_p",
    ],
  },
  "what stands under two platforms that come up goes along once": {
    from: drawn(
      { ...LANES, p: [260, 702, 240, 90], p2: [540, 702, 240, 90], s: [450, 866, 170, 150] },
      {},
    ),
    ops: [use("p", "l3"), use("p2", "l3")],
    teams: {
      l3: [220, 462, 600, 96],
      p: [260, 612, 240, 90],
      p2: [540, 612, 240, 90],
      s: [450, 776, 170, 150],
    },
    reads: "p > l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "moved team_l3 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_s up with the lanes",
      "team_p serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "team_p2 serves team_l3 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l3 on team_l3 and team_p",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a new team beside a lane at a fraction moves no platform by that": {
    from: drawn({ l1: [219.68, 149.53, 600, 96], p: [219.68, 299.53, 600, 110] }),
    ops: [add("e"), help("e", "l1")],
    teams: {
      e: [40, 138, 120, 120],
    },
    reads: "e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_e left of team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
});

test("a flow of change that a hint puts above the first lane stands where the guide has it", async () => {
  const flow = { op: "add", kind: "flow", name: "F", id: "flow_f", above: "team_l1" };
  const { teams, text } = await batch(NEW, [add("l1"), flow]);
  assert.deepEqual(teams, { l1: [220, 150, 600, 96] });
  const [drawnFlow] = parsed(text).flows.map(({ position, size }) => [position, size]);
  assert.deepEqual(drawnFlow, [
    { x: 220, y: 40 },
    { width: 600, height: 56 },
  ]);
});

test("a new platform does not come between a lane and the one that serves it from far below", async () => {
  const from = drawn(
    { l1: L1, p: [220, 500, 600, 110] },
    { p: ["x-as-a-service", 520, 279] },
  ).replace('"height": 78', '"height": 266');
  const { teams, reads } = await batch(from, [add("p3"), use("p3", "l1")]);
  assert.deepEqual(teams, { l1: [220, 150, 860, 96], p3: [880, 300, 200, 110] });
  assert.equal(reads, "p > l1, p3 > l1");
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
/** one lane over its platform */
const ONE = drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] });
batchTests({
  "a platform comes up with a team on it that hangs under a lane over a further one": {
    from: drawn(RUNS, RUNS_AT),
    ops: [remove("team_l2")],
    teams: { l3: [220, 306, 600, 96], p: [220, 456, 830, 110], s: [880, 300, 170, 102] },
    reads: "p > l1 l3 s, p2 > l1, s > l1",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_s to the room over team_p",
      "moved int_p with team_l3 and team_p",
      "re-seated int_s2 on team_s and team_p",
    ],
  },
  "and so where the lane goes below it": {
    from: drawn(RUNS, RUNS_AT),
    ops: [move(["l2"], "below", "p"), work("l2", "p")],
    teams: {
      l2: [220, 620, 600, 96],
      l3: [220, 306, 600, 96],
      p: [220, 456, 830, 110],
      s: [880, 300, 170, 102],
    },
    reads: "p > l1 l3 s, p2 > l1, l2 - p, s > l1",
    lines: [
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_l2 below team_p",
      "resized team_s to the room over team_p",
      "moved int_p with team_l3 and team_p",
      "re-seated int_s2 on team_s and team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
  "but not where that would get lower than a team may be": {
    from: drawn(
      { ...RUNS, l1: [220, 146, 1090, 96] },
      { ...RUNS_AT, p2: ["x-as-a-service", 1210, 271], s: ["x-as-a-service", 965, 271] },
    ),
    ops: [remove("team_l2")],
    teams: { l3: [220, 302, 600, 96] },
    reads: "p > l1 l3 s, p2 > l1, s > l1",
    lines: [
      "re-seated int_p on team_l3 and team_p, as high as the gap between them needs",
      "moved team_l3 up with the lanes",
    ],
  },
  "one whose last lane goes stays below the grouping around a further one": {
    from: drawn(
      {
        p9: [200, 130, 900, 322],
        l1: [220, 150, 860, 96],
        l2: [220, 336, 600, 96],
        p: [220, 486, 600, 110],
        p2: [880, 300, 200, 110],
      },
      { p: ["x-as-a-service", 520, 459], p2: ["x-as-a-service", 980, 273] },
    ),
    ops: [remove("team_l2")],
    teams: { p9: [200, 130, 900, 300] },
    reads: "p2 > l1, l1 in p9, p2 in p9",
    lines: ["resized team_p9 to the lanes in it"],
  },
  "a new platform that works with the one there stands over a new stack": {
    from: ONE,
    ops: [add("p2"), work("p2", "p"), add("p3"), add("l2"), use("p3", "l2")],
    teams: { l2: [220, 714, 600, 96], p2: [220, 464, 380, 130], p3: [220, 864, 600, 110] },
    reads: "p > l1, p3 > l2, p - p2",
    lines: [
      "collaboration interaction int_p2_p: between team_p2 and team_p",
      "x-as-a-service interaction int_p3_l2: team_p3 provides to team_l2",
      "placed team_p2 below team_p",
      "placed team_l2 in a stack of its own",
      "placed team_p3 under team_l2",
      "seated int_p2_p on team_p and team_p2",
      "seated int_p3_l2 on team_l2 and team_p3",
    ],
  },
  "and so in the other order of the ops": {
    from: ONE,
    ops: [add("p3"), add("l2"), use("p3", "l2"), add("p2"), work("p2", "p")],
    teams: { l2: [220, 714, 600, 96], p2: [220, 464, 380, 130], p3: [220, 864, 600, 110] },
    reads: "p > l1, p3 > l2, p - p2",
    lines: [
      "x-as-a-service interaction int_p3_l2: team_p3 provides to team_l2",
      "collaboration interaction int_p2_p: between team_p2 and team_p",
      "placed team_p2 below team_p",
      "placed team_l2 in a stack of its own",
      "placed team_p3 under team_l2",
      "seated int_p3_l2 on team_l2 and team_p3",
      "seated int_p2_p on team_p and team_p2",
    ],
  },
  "the last platform comes up where a further one goes with the lane over it": {
    from: drawn(
      {
        l1: [220, 150, 1090, 96],
        l2: [220, 276, 860, 96],
        l3: L3,
        p: P,
        p2: [1110, 300, 200, 110],
        p3: [880, 426, 200, 110],
      },
      { p: SERVES, p2: ["x-as-a-service", 1210, 273], p3: ["x-as-a-service", 980, 399] },
    ),
    ops: [remove("team_l2", "team_p3")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, p2 > l1",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
});

refusalTests({
  "a new platform has no place right below one that a lane stands under": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], l8: [220, 464, 600, 96] },
      { p: ["x-as-a-service", 520, 273], l8: ["collaboration", 520, 437] },
    ),
    ops: [add("p2"), work("p2", "p"), add("p3"), add("l2"), use("p3", "l2")],
    message:
      "op 1 (connect): team_p2 and team_p do not face each other: team_l2 lies between them; leave this connect out",
  },
  "nor below one that a new lane goes under": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] }),
    ops: [add("l2"), work("l2", "p"), add("p2"), work("p2", "p")],
    message:
      'op 3 (connect): team_p2 and team_p do not face each other: team_l2 lies between them; send instead {"op":"move","ids":["team_p2"],"rightOf":"team_p"}, then this connect again',
  },
});
