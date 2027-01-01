/**
 * Whom a new lane stands next to where no hint says it (src/engine/lane-neighbours.ts): the
 * lane it works with, a provider right below its consumer, or those it shares a team with.
 */
import { add, batchTests, help, refusalTests, THREE, use, work } from "./lane-batches.js";
import { drawn, L1, LANES, P, SERVES } from "./lane-fixtures.js";

batchTests({
  "a new lane goes above one with a platform under its end that a team ties to the first": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1270, 96],
        p: [220, 426, 600, 110],
        p2: [1110, 426, 380, 130],
        s: [880, 406, 170, 150],
      },
      {
        l2_p2: ["collaboration", 1300, 399],
        p2_s: ["collaboration", 1080, 491],
        p_s: ["collaboration", 850, 481],
      },
    ),
    ops: [add("l3")],
    teams: {
      l2: [220, 402, 1270, 96],
      l3: [220, 276, 600, 96],
      p2: [1110, 552, 380, 130],
      p: [220, 552, 600, 110],
      s: [880, 532, 170, 150],
    },
    reads: "l2 - p2, p - s, p2 - s",
    lines: [
      "placed team_l3 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved int_l2_p2 with team_l2 and team_p2",
      "moved int_p2_s with team_s and team_p2",
      "moved int_p_s with team_p and team_s",
    ],
  },
  "a new lane for a further platform that works with the first goes right over it": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 276, 1040, 96],
        l3: [220, 402, 600, 96],
        p: [220, 552, 600, 110],
        p2: [880, 426, 380, 130],
      },
      {
        l1_l2: ["collaboration", 520, 261],
        p2_l2: ["x-as-a-service", 1070, 399],
        p_p2: ["collaboration", 850, 554],
      },
    ),
    ops: [add("l4"), use("p2", "l4")],
    teams: {
      l3: [220, 528, 600, 96],
      l4: [220, 402, 1040, 96],
      p2: [880, 552, 380, 130],
      p: [220, 678, 600, 110],
    },
    reads: "p2 > l2 l4, l1 - l2, p - p2",
    lines: [
      "re-seated int_p2_l2 on team_l4, the lowest lane over team_p2 now",
      "team_p2 serves team_l4 through int_p2_l2, the one triangle of its stack",
      "widened team_l4 over team_p2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l4",
      "moved int_p_p2 with team_p and team_p2",
    ],
  },
  "one goes below a lane with a team that works with a further platform": {
    from: drawn(
      {
        l1: [220, 150, 1270, 96],
        l2: [220, 276, 1040, 96],
        l3: [220, 402, 600, 96],
        p: [220, 552, 600, 110],
        p2: [880, 426, 380, 130],
        s: [1320, 300, 170, 150],
      },
      {
        l2_p2: ["collaboration", 1070, 399],
        p2_s: ["collaboration", 1290, 438],
        s_l1: ["x-as-a-service", 1405, 273],
      },
    ),
    ops: [add("l4"), use("l4", "l2")],
    teams: { l3: [220, 528, 600, 96], l4: [220, 402, 600, 96], p: [220, 678, 600, 110] },
    reads: "l2 - p2, l4 > l2, p2 - s, s > l1",
    lines: [
      "x-as-a-service interaction int_l4_l2: team_l4 provides to team_l2",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "seated int_l4_l2 on team_l2 and team_l4",
    ],
  },
  "a new lane stands next to the one it works with": {
    from: THREE,
    ops: [add("l4"), work("l4", "l1")],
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
  "one that serves a lane stands right below it": {
    from: THREE,
    ops: [add("l4"), use("l4", "l2")],
    teams: { l3: [220, 528, 600, 96], l4: [220, 402, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l4 > l2",
    lines: [
      "x-as-a-service interaction int_l4_l2: team_l4 provides to team_l2",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l4_l2 on team_l2 and team_l4",
    ],
  },
  "one that a lane serves stands right above it": {
    from: THREE,
    ops: [add("l4"), use("l2", "l4")],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, l2 > l4",
    lines: [
      "x-as-a-service interaction int_l2_l4: team_l2 provides to team_l4",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_l2_l4 on team_l4 and team_l2",
    ],
  },
  "one that shares an enabling team stands next to the lanes of that": {
    from: drawn(
      { ...LANES, p: P, e: [40, 150, 120, 222] },
      { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
    ),
    ops: [add("l4"), help("e", "l4")],
    teams: {
      e: [40, 150, 120, 348],
      l3: [220, 528, 600, 96],
      l4: [220, 402, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, e ~ l1, e ~ l2, e ~ l4",
    lines: [
      "facilitating interaction int_e_l4: between team_e and team_l4",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "resized team_e to the teams it works with",
      "moved int_p with team_l3 and team_p",
      "seated int_e_l4 on team_e and team_l4",
    ],
  },
  "new lanes that share a new enabling team stand next to each other": {
    from: THREE,
    ops: [add("l4"), add("l5"), add("l6"), add("e"), help("e", "l4"), help("e", "l6")],
    teams: {
      e: [40, 528, 120, 222],
      l4: [220, 528, 600, 96],
      l5: [220, 780, 600, 96],
      l6: [220, 654, 600, 96],
      p: [220, 930, 600, 110],
    },
    reads: "p > l1 l2 l3 l4 l5 l6, e ~ l4, e ~ l6",
    lines: [
      "facilitating interaction int_e_l4: between team_e and team_l4",
      "facilitating interaction int_e_l6: between team_e and team_l6",
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l4, team_l5 and team_l6 too now, stacked over it",
      "placed team_l4 below team_l3",
      "placed team_l6 below team_l4",
      "placed team_l5 below team_l6",
      "moved team_p down with the lanes",
      "placed team_e left of team_l4 and team_l6",
      "seated int_e_l4 on team_e and team_l4",
      "seated int_e_l6 on team_e and team_l6",
    ],
  },
  "a new lane does not come between two lanes that work together": {
    from: drawn(
      { ...LANES, p: P },
      { p: SERVES, a: ["collaboration", 520, 261], b: ["collaboration", 520, 387] },
    ),
    ops: [add("l4", { below: "team_l1" })],
    teams: { l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
    reads: "p > l1 l2 l3 l4, l1 - l2, l2 - l3",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "a new lane that works with none goes past two that work together, whichever is named first": {
    from: drawn(LANES),
    ops: [work("l2", "l1"), add("l4")],
    teams: { l4: [220, 528, 600, 96] },
    reads: "l1 - l2",
    lines: [
      "collaboration interaction int_l2_l1: between team_l2 and team_l1",
      "placed team_l4 below team_l3",
      "seated int_l2_l1 on team_l1 and team_l2",
    ],
  },
  "a new lane does not come between one and its provider": {
    from: drawn(LANES, { s: ["x-as-a-service", 520, 387] }),
    ops: [add("l4", { above: "team_l3" })],
    teams: { l2: [220, 402, 600, 96], l3: [220, 528, 600, 96], l4: [220, 276, 600, 96] },
    reads: "l3 > l2",
    lines: [
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved int_s with team_l2 and team_l3",
    ],
  },
  "between two lanes that it has nothing to do with it goes on from the upper one": {
    from: drawn(
      { l1: L1, l2: [220, 336, 600, 96], p: [220, 486, 600, 110] },
      { p: ["collaboration", 520, 459] },
    ),
    ops: [add("l4")],
    teams: { l2: [220, 462, 600, 96], l4: [220, 276, 600, 96], p: [220, 612, 600, 110] },
    reads: "l2 - p",
    lines: [
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l2 and team_p",
    ],
  },
  "above one that has a platform below it which does not serve it, also where a subsystem stands under its end":
    {
      from: drawn(
        { l1: L1, l2: [220, 276, 830, 96], p: [220, 426, 600, 110], s: [880, 426, 170, 150] },
        { p: ["collaboration", 520, 399], s: ["x-as-a-service", 965, 399] },
      ),
      ops: [add("l3")],
      teams: {
        l2: [220, 402, 830, 96],
        l3: [220, 276, 600, 96],
        p: [220, 552, 600, 110],
        s: [880, 552, 170, 150],
      },
      reads: "l2 - p, s > l2",
      lines: [
        "placed team_l3 below team_l1",
        "moved team_l2 down with the lanes",
        "moved team_s down with the lanes",
        "moved team_p down with the lanes",
        "moved int_p with team_l2 and team_p",
        "moved int_s with team_l2 and team_s",
      ],
    },
  "a lane and a team both serve the one above them, and the lane stands next to it": {
    from: drawn({ l1: L1 }),
    ops: [add("l2"), add("l3"), add("s"), use("l1", "l2"), work("l3", "s"), use("s", "l2")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 150, 830, 96],
      l3: [220, 402, 600, 96],
      s: [880, 300, 170, 150],
    },
    reads: "l1 > l2, l3 - s, s > l2",
    lines: [
      "x-as-a-service interaction int_l1_l2: team_l1 provides to team_l2",
      "collaboration interaction int_l3_s: between team_l3 and team_s",
      "x-as-a-service interaction int_s_l2: team_s provides to team_l2",
      "widened team_l2 over team_s",
      "moved team_l1 down with the lanes",
      "placed team_l3 below team_l1",
      "placed team_s under team_l2",
      "seated int_l1_l2 on team_l2 and team_l1",
      "seated int_l3_s on team_l3 and team_s",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
});

refusalTests({
  "a lane cannot serve the one that a team of both has right below it": {
    from: drawn({ l1: L1 }),
    ops: [add("l2"), add("s"), use("s", "l1"), use("l1", "l2"), work("l2", "s")],
    message:
      "op 3 (connect): team_l1 sits above team_l2, so the x-as-a-service would read as team_l2 providing to team_l1; the provider sits below the team it serves; leave this connect out",
  },
  "a lane over a platform that works with the one beside it stays the lowest, and a new one goes over it":
    {
      from: drawn(
        {
          l1: [220, 276, 600, 96],
          l2: [220, 150, 1040, 96],
          p: [220, 426, 600, 110],
          p2: [880, 300, 380, 130],
        },
        {
          l1_p: ["collaboration", 520, 399],
          p2_l2: ["x-as-a-service", 1070, 273],
          p_p2: ["collaboration", 850, 428],
        },
      ),
      ops: [add("l3"), use("p", "l3")],
      message:
        "op 1 (connect): team_p would serve team_l2 too, as a platform serves every lane of the stack over it; connect team_p to team_l2 too, or leave this connect out",
    },
});
