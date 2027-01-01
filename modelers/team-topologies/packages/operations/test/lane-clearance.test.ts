/**
 * What stands at the lanes and in their way in a batch (src/engine/lane-clearance.ts, lane-
 * sides.ts, stack-drawing.ts, lane-pairs.ts): teams beside lanes of other sizes, a second
 * platform, teams that work with nobody, which make room for one that a connect names,
 * interactions that a person made higher.
 */
import { add, batchTests, help, remove, SIDES, THREE, use, work } from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES, withFlow, withNote } from "./lane-fixtures.js";

/** the three lanes with another one beside them that works with the second */
const BESIDE = drawn(
  { ...LANES, p: P, l4: [980, 150, 600, 348] },
  { p: SERVES, w: ["collaboration", 900, 324, [200, 72]] },
);

batchTests({
  "a team that serves its lane no longer makes room for the next one where both go down": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { p: ["x-as-a-service", 520, 273], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [remove("int_s"), add("s2"), use("s2", "l1"), add("l2")],
    teams: {
      l2: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s2: [880, 300, 170, 150],
      s: [1110, 426, 170, 150],
    },
    reads: "p > l1 l2, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "moved team_s right, out of the way of team_s2",
      "placed team_s2 under team_l1",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "the first lane over a platform further down stands clear of the group above": {
    from: drawn(
      { l1: L1, l2: L2, p1: [220, 426, 600, 110], p2: [220, 760, 600, 110] },
      { p1: ["x-as-a-service", 520, 399] },
    ),
    ops: [add("l3"), use("p2", "l3")],
    teams: { l3: [220, 656, 600, 96], p2: [220, 806, 600, 110] },
    reads: "p1 > l1 l2, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_l3 in a stack of its own",
      "moved team_p2 down with the lanes",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a platform with room for a lane over it stays where it is": {
    from: drawn(
      { l1: L1, l2: L2, p1: [220, 426, 600, 110], p2: [900.4, 1000.4, 600, 110] },
      { p1: ["x-as-a-service", 520, 399] },
    ),
    ops: [add("l3"), use("p2", "l3")],
    teams: { l3: [900, 850, 600, 96] },
    reads: "p1 > l1 l2, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_l3 in a stack of its own",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a platform goes where a team that is none stands under the lanes": {
    from: drawn({ l1: L1, l2: L2, s: [220, 426, 170, 150] }),
    ops: [add("p")],
    teams: { p: [220, 630, 380, 130] },
    reads: "",
    lines: ["placed team_p below the stream-aligned teams, further down where it was free"],
  },
  "a platform for lanes that all go": {
    from: drawn({ l1: L1, l2: L2 }),
    ops: [remove("team_l1", "team_l2"), add("p")],
    teams: { p: [220, 300, 600, 110] },
    reads: "",
    lines: ["placed team_p with room for the first lane above"],
  },
  "new lanes in place of all others": {
    from: drawn({ l1: L1, l2: L2, e: [40, 150, 120, 96] }, { e: ["facilitating", 190, 198] }),
    ops: [remove("team_l1", "team_l2"), add("l3"), add("l4")],
    teams: { l3: [220, 150, 600, 96], l4: [220, 276, 600, 96] },
    reads: "",
    lines: ["placed team_l3 above team_l4", "placed team_l4 below team_l3"],
  },
  "a lane gets wider, a team beside another one stays": {
    from: SIDES,
    ops: [add("s2"), use("s2", "l3")],
    teams: { l3: [220, 402, 830, 96], s2: [880, 552, 170, 150] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2, l2 - s, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "two subsystems as a service, and a team that helps, each for a lane": {
    from: THREE,
    ops: [add("s"), add("s2"), add("e"), use("s", "l1"), use("s2", "l3"), help("e", "l1")],
    teams: {
      e: [40, 138, 120, 120],
      l1: [220, 150, 1060, 96],
      l3: [220, 402, 830, 96],
      s: [1110, 300, 170, 150],
      s2: [880, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, e ~ l1, s > l1, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "placed team_e left of team_l1",
      "seated int_s_l1 on team_l1 and team_s",
      "seated int_s2_l3 on team_l3 and team_s2",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "a team beside narrow lanes stands beside no other than its own": {
    from: drawn({
      l1: [220, 150, 600, 60],
      l2: [220, 240, 600, 60],
      l3: [220, 330, 600, 60],
      p: [220, 444, 600, 110],
    }),
    ops: [add("s"), work("s", "l2")],
    teams: { s: [880, 220, 170, 100] },
    reads: "l2 - s",
    lines: [
      "collaboration interaction int_s_l2: between team_s and team_l2",
      "placed team_s right of team_l2",
      "seated int_s_l2 on team_l2 and team_s",
    ],
  },
  "an idle team beside one lane helps two": {
    from: drawn({ ...LANES, p: P, e: [40, 158, 120, 80] }, { p: SERVES }),
    ops: [help("e", "l1"), help("e", "l2")],
    teams: { e: [40, 150, 120, 222] },
    reads: "p > l1 l2 l3, e ~ l1, e ~ l2",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "moved team_e left of team_l1 and team_l2",
      "seated int_e_l1 on team_e and team_l1",
      "seated int_e_l2 on team_e and team_l2",
    ],
  },
  "an idle team beside two lanes helps one": {
    from: drawn({ ...LANES, p: P, e: [40, 150, 120, 222] }, { p: SERVES }),
    ops: [help("e", "l1")],
    teams: { e: [40, 138, 120, 120] },
    reads: "p > l1 l2 l3, e ~ l1",
    lines: [
      "facilitating interaction int_e_l1: between team_e and team_l1",
      "moved team_e left of team_l1",
      "seated int_e_l1 on team_e and team_l1",
    ],
  },
  "a new team for a lane that goes elsewhere is placed next to that": {
    from: THREE,
    ops: [add("l4", { rightOf: "team_l2" }), add("s"), work("s", "l4")],
    teams: { l4: [880, 276, 240, 96], s: [1180, 249, 170, 150] },
    reads: "p > l1 l2 l3, l4 - s",
    lines: [
      "collaboration interaction int_s_l4: between team_s and team_l4",
      "placed team_l4 right of team_l2",
      "placed team_s right of the stream-aligned teams",
      "seated int_s_l4 on team_l4 and team_s",
    ],
  },
  "a team whose lane goes helps another": {
    from: SIDES,
    ops: [remove("team_l2"), work("s", "l3")],
    teams: { e: [40, 138, 120, 120], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, e ~ l1, l3 - s",
    lines: [
      "collaboration interaction int_s_l3: between team_s and team_l3",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to the teams it works with",
      "moved int_p with team_l3 and team_p",
      "seated int_s_l3 on team_l3 and team_s",
    ],
  },
  "a lane that gets wider over a team that works with nobody moves it on": {
    from: drawn({ ...LANES, p: P, s2: [900, 402, 170, 96] }, { p: SERVES }),
    ops: [add("s"), use("s", "l3")],
    teams: { l3: [220, 402, 830, 96], s: [880, 552, 170, 150], s2: [1130, 402, 170, 96] },
    reads: "p > l1 l2 l3, s > l3",
    lines: [
      "x-as-a-service interaction int_s_l3: team_s provides to team_l3",
      "placed team_s under team_l3",
      "widened team_l3 over team_s",
      "moved team_s2 right, out of the way of team_l3",
      "seated int_s_l3 on team_l3 and team_s",
    ],
  },
  "an interaction that a person made higher keeps its height where the gap closes": {
    from: drawn(
      { l1: [220, 90, 600, 96], l2: L2, l3: L3, p: P },
      { p: SERVES, w: ["collaboration", 400, 231, [100, 180]] },
    ),
    ops: [use("p", "l1")],
    teams: { l2: [220, 216, 600, 96], l3: [220, 342, 600, 96], p: [220, 492, 600, 110] },
    reads: "p > l1 l2 l3, l1 - l2 (180)",
    lines: [
      "team_p serves team_l1 through int_p, the one triangle of its stack",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "re-seated int_w on team_l1 and team_l2",
    ],
  },
  "one as high as a gap with decimals needs gets whole numbers": {
    from: drawn(
      { l1: [220, 149.6, 600, 96], l2: [220, 275.8, 600, 96], l3: [220, 402.3, 600, 96], p: P },
      { w: ["collaboration", 400, 260.7] },
    ),
    ops: [use("p", "l2"), use("p", "l3")],
    teams: { l2: [220, 335.6, 600, 96], l3: [220, 462.1, 600, 96], p: [220, 611.8, 600, 110] },
    reads: "p > l2 l3, l1 - l2 (114)",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "re-seated int_w on team_l1 and team_l2, as high as the gap between them needs",
      "team_p serves team_l2 through int_p_l3, the one triangle of its stack",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "team_p serves team_l2 and team_l3 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a team that goes down with its lane moves one below it that works with nobody, out on its side":
    {
      from: drawn(
        { ...LANES, p: P, e: [40, 284, 120, 80], e2: [40, 410, 120, 80] },
        { p: SERVES, e: ["facilitating", 190, 324] },
      ),
      ops: [add("l4", { above: "team_l1" })],
      teams: {
        e: [40, 410, 120, 80],
        e2: [-140, 410, 120, 80],
        l1: [220, 276, 600, 96],
        l2: [220, 402, 600, 96],
        l3: [220, 528, 600, 96],
        l4: [220, 150, 600, 96],
        p: [220, 678, 600, 110],
      },
      reads: "p > l1 l2 l3 l4, e ~ l2",
      lines: [
        "team_p serves team_l4 too now, stacked over it",
        "placed team_l4 above team_l1",
        "moved team_l1 down with the lanes",
        "moved team_l2 down with the lanes",
        "moved team_l3 down with the lanes",
        "moved team_p down with the lanes",
        "moved team_e down with the lanes",
        "moved team_e2 left, out of the way of team_e",
        "moved int_e with team_e and team_l2",
        "moved int_p with team_l3 and team_p",
      ],
    },
  "a flow over the platform leaves the first lane less room": {
    from: withFlow(drawn({ l1: L1, l2: L2, l3: L3, p2: [900, 200, 600, 110] }), [900, 20, 600, 56]),
    ops: [add("l4"), use("p2", "l4")],
    teams: { l4: [900, 130, 600, 96], p2: [900, 280, 600, 110] },
    reads: "p2 > l4",
    lines: [
      "x-as-a-service interaction int_p2_l4: team_p2 provides to team_l4",
      "placed team_l4 in a stack of its own",
      "moved team_p2 down with the lanes",
      "seated int_p2_l4 on team_l4 and team_p2",
    ],
  },
  "a lane that a person made longer keeps its end over a second subsystem": {
    from: drawn(
      { l1: [220, 150, 1200, 96], l2: L2, l3: L3, p: P, s: [880, 300, 170, 100] },
      { p: SERVES, s: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("s2"), use("s2", "l1")],
    teams: { s2: [1110, 300, 170, 150] },
    reads: "p > l1 l2 l3, s > l1, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "placed team_s2 under team_l1",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "a lane beside the stack that works with one of its lanes stays where it is": {
    from: BESIDE,
    ops: [add("l5", { above: "team_l2" })],
    teams: {
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l5: [220, 276, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l5, l2 - l4",
    lines: [
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "re-seated int_w on team_l2 and team_l4",
    ],
  },
  "a platform under two stacks goes down for a lane of the one": {
    from: drawn(
      { l1: L1, l2: L2, l4: [900, 402, 600, 96], p: [220, 552, 1280, 110] },
      { p: ["x-as-a-service", 520, 462, [88, 204]], q: ["x-as-a-service", 1200, 525] },
    ),
    ops: [add("l6", { above: "team_l2" })],
    teams: {
      l2: [220, 402, 600, 96],
      l4: [900, 528, 600, 96],
      l6: [220, 276, 600, 96],
      p: [220, 678, 1280, 110],
    },
    reads: "p > l1 l2 l4 l6",
    lines: [
      "team_p serves team_l6 too now, stacked over it",
      "placed team_l6 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_l4 down with the lanes",
      "moved int_p with team_l2 and team_p",
      "moved int_q with team_l4 and team_p",
    ],
  },
  "a platform for the upper of two stacks goes under that alone": {
    from: withFlow(drawn({ l1: L1, l2: L2, l3: [220, 700, 600, 96] }), [220, 580, 600, 56]),
    ops: [add("p"), use("p", "l2")],
    teams: { l2: [220, 336, 600, 96], l3: [220, 760, 600, 96], p: [220, 486, 600, 110] },
    reads: "p > l2",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved flow_f down with the lanes",
      "placed team_p under team_l2",
      "team_p serves team_l2 only; team_l1 stands above the gap, connect it too if the platform serves it",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "a note goes along onto a team that works with nobody, and off it": {
    from: withNote(drawn({ ...LANES, p: P, s: [880, 390, 170, 100] }, { p: SERVES }), [900, 300]),
    ops: [add("l4", { above: "team_l1" })],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      l4: [220, 150, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved ann_n right, off its overlap with team_s",
    ],
  },
  "a hint puts a team that helps beside its lane": {
    from: THREE,
    ops: [add("e", { rightOf: "team_l2" }), help("e", "l2")],
    teams: { e: [880, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ l2",
    lines: [
      "facilitating interaction int_e_l2: between team_e and team_l2",
      "placed team_e right of team_l2",
      "seated int_e_l2 on team_l2 and team_e",
    ],
  },
  "a subsystem that nobody uses gives way, also where another one comes to lie on it": {
    from: drawn(
      {
        l1: [220, 150, 1060, 96],
        l2: L2,
        p: [220, 426, 600, 110],
        s: [880, 274, 170, 100],
        s2: [880, 426, 170, 150],
      },
      { p: ["x-as-a-service", 520, 399], s: ["collaboration", 850, 324] },
    ),
    ops: [add("l3", { above: "team_l1" }), add("l4")],
    teams: {
      l1: [220, 276, 1060, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 150, 1060, 96],
      l4: [220, 528, 1060, 96],
      p: [220, 678, 600, 110],
      s: [880, 400, 170, 100],
      s2: [1340, 426, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, l2 - s",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l3 and team_l4 too now, stacked over it",
      "placed team_l3 above team_l1",
      "moved team_l1 down with the lanes",
      "moved team_l2 down with the lanes",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved team_s2 right, out of the way of team_l4",
      "moved int_s with team_l2 and team_s",
    ],
  },
  "a platform that makes room for two lanes takes the teams inside it along": {
    from: drawn(
      {
        l1: L1,
        p: [220, 300, 600, 110],
        p2: [220, 530, 600, 260],
        p3: [260, 680, 240, 90],
        p4: [540, 680, 240, 90],
      },
      { p: ["x-as-a-service", 520, 273] },
    ),
    ops: [add("l2"), add("l3"), use("p2", "l2"), use("p2", "l3")],
    teams: {
      l2: [220, 530, 600, 96],
      l3: [220, 656, 600, 96],
      p2: [220, 806, 600, 260],
      p3: [260, 956, 240, 90],
      p4: [540, 956, 240, 90],
    },
    reads: "p > l1, p2 > l2 l3, p3 in p2, p4 in p2",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p2 serves team_l2 through int_p2_l3, the one triangle of its stack",
      "placed team_l2 above team_l3",
      "placed team_l3 below team_l2",
      "moved team_p2 down with the lanes",
      "moved team_p3 down with the lanes",
      "moved team_p4 down with the lanes",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "and those inside it when it comes up to its first lane": {
    from: drawn({ l1: L1, l2: L2, p: [220, 600, 600, 260], p3: [260, 750, 240, 90] }),
    ops: [use("p", "l1"), use("p", "l2")],
    teams: { p: [220, 426, 600, 260], p3: [260, 576, 240, 90] },
    reads: "p > l1 l2, p3 in p",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "moved team_p up with the lanes",
      "moved team_p3 up with the lanes",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
});

/** a subsystem that works with nobody, where the next one under the end of a lane goes */
const IDLE_UNDER = drawn({ ...LANES, p: P, s: [880, 552, 170, 150] }, { p: SERVES });
/** two teams that work with nobody, on both sides of the lanes */
const IDLE_BESIDE = drawn(
  { ...LANES, p: P, s: [880, 375, 170, 150], e: [40, 402, 120, 96] },
  { p: SERVES },
);
/** one that a person drew another one into, which stays with it */
const IDLE_AROUND = drawn(
  { ...LANES, p: P, s: [880, 352, 270, 170], e: [900, 412, 200, 90] },
  { p: SERVES },
);
batchTests({
  "a team that works with nobody makes room for a further platform": {
    from: IDLE_UNDER,
    ops: [add("p2"), use("p2", "l3")],
    teams: {
      l3: [220, 402, 860, 96],
      p2: [880, 552, 200, 110],
      s: [1140, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "placed team_p2 under team_l3",
      "widened team_l3 over team_p2",
      "moved team_s right, out of the way of team_p2",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a team that works with nobody makes room for a subsystem under the end of a lane": {
    from: IDLE_UNDER,
    ops: [add("s2"), use("s2", "l3")],
    teams: {
      l3: [220, 402, 830, 96],
      s: [1110, 552, 170, 150],
      s2: [880, 552, 170, 150],
    },
    reads: "p > l1 l2 l3, s2 > l3",
    lines: [
      "x-as-a-service interaction int_s2_l3: team_s2 provides to team_l3",
      "placed team_s2 under team_l3",
      "widened team_l3 over team_s2",
      "moved team_s right, out of the way of team_s2",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "a team that works with nobody makes room for one over the end of the platform": {
    from: IDLE_BESIDE,
    ops: [add("s2"), use("p", "s2")],
    teams: {
      p: [220, 552, 830, 110],
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s2",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "moved team_s right, out of the way of team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "a team that works with nobody makes room for one beside a lane": {
    from: IDLE_BESIDE,
    ops: [add("s2"), work("s2", "l3")],
    teams: {
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3, l3 - s2",
    lines: [
      "collaboration interaction int_s2_l3: between team_s2 and team_l3",
      "placed team_s2 right of team_l3",
      "moved team_s right, out of the way of team_s2",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "a team that works with nobody makes room for an enabling team": {
    from: IDLE_BESIDE,
    ops: [add("e2"), help("e2", "l3")],
    teams: {
      e: [-140, 402, 120, 96],
      e2: [40, 390, 120, 120],
    },
    reads: "p > l1 l2 l3, e2 ~ l3",
    lines: [
      "facilitating interaction int_e2_l3: between team_e2 and team_l3",
      "placed team_e2 left of team_l3",
      "moved team_e left, out of the way of team_e2",
      "seated int_e2_l3 on team_e2 and team_l3",
    ],
  },
  "one that works with nobody makes no room with another in it: a team goes past it": {
    from: IDLE_AROUND,
    ops: [add("s2"), use("p", "s2")],
    teams: {
      p: [220, 552, 1160, 110],
      s2: [1210, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s2, e in s",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "nor for one beside a lane, which goes to the other side then": {
    from: IDLE_AROUND,
    ops: [add("s2"), work("l3", "s2")],
    teams: {
      s2: [-10, 375, 170, 150],
    },
    reads: "p > l1 l2 l3, l3 - s2, e in s",
    lines: [
      "collaboration interaction int_l3_s2: between team_l3 and team_s2",
      "placed team_s2 left of team_l3",
      "seated int_l3_s2 on team_s2 and team_l3",
    ],
  },
});
