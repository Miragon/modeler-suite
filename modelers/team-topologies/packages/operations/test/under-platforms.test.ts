/**
 * The lanes that go below a platform (src/engine/under-platforms.ts): one that works with a
 * platform which serves others, and the lanes that hang on it.
 */
import {
  add,
  batchTests,
  IDLE,
  move,
  ONE_OFF,
  refusalTests,
  remove,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** the fourth lane works with the platform from below it, and a second group stands under that */
const LOWER = drawn(
  { ...LANES, p: P, l4: [220, 716, 600, 96] },
  { p: SERVES, l4: ["collaboration", 520, 689] },
);
const GROUPS = drawn(
  { ...LANES, p: P, l8: [220, 782, 600, 96], p8: [220, 932, 600, 110] },
  { p: SERVES, p8: ["x-as-a-service", 520, 905] },
);

batchTests({
  "a lane goes over an idle platform, and the one there up with what is under its end": {
    from: drawn(
      {
        l1: [220, 150, 600, 96],
        l2: [220, 402, 1040, 96],
        l3: [220, 276, 600, 96],
        p: [220, 552, 600, 110],
        p2: [880, 552, 380, 130],
      },
      { l2_p2: ["collaboration", 1070, 525], l3_l1: ["x-as-a-service", 520, 261] },
    ),
    ops: [work("l3", "p")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 150, 1040, 96],
      l3: [220, 402, 600, 96],
      p2: [880, 300, 380, 130],
    },
    reads: "l2 - p2, l3 - p, l3 > l1",
    lines: [
      "collaboration interaction int_l3_p: between team_l3 and team_p",
      "moved team_l2 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved int_l2_p2 with team_l2 and team_p2",
      "moved int_l3_l1 with team_l1 and team_l3",
      "seated int_l3_p on team_l3 and team_p",
    ],
  },
  "a lane goes below its platform with the subsystem under its end, and a new one gets its place": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { p: ["collaboration", 520, 273], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("l2"), use("p", "l2")],
    teams: { l1: [220, 464, 830, 96], l2: [220, 150, 600, 96], s: [880, 614, 170, 150] },
    reads: "p > l2, l1 - p, s > l1",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "re-seated int_p on team_p and team_l1",
      "placed team_l2 in a stack of its own",
      "moved team_l1 below team_p",
      "moved team_s down with the lanes",
      "moved int_s with team_l1 and team_s",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "a new lane works with a new platform that works with the one under the lanes": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [220, 530, 380, 130] },
      { p: ["x-as-a-service", 520, 273] },
    ),
    ops: [add("p3"), work("p3", "p"), add("l9"), work("l9", "p3")],
    teams: { l9: [220, 648, 600, 96], p2: [220, 864, 380, 130], p3: [220, 464, 380, 130] },
    reads: "p > l1, l9 - p3, p - p3",
    lines: [
      "collaboration interaction int_p3_p: between team_p3 and team_p",
      "collaboration interaction int_l9_p3: between team_l9 and team_p3",
      "placed team_p3 below team_p",
      "placed team_l9 below team_p3",
      "moved team_p2 down with the lanes",
      "seated int_p3_p on team_p and team_p3",
      "seated int_l9_p3 on team_p3 and team_l9",
    ],
  },
  "a lane for a platform that works with the one over it goes below that": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [220, 464, 380, 130] },
      { p: ["x-as-a-service", 520, 273], i: ["collaboration", 410, 437] },
    ),
    ops: [add("l9"), work("p2", "l9")],
    teams: { l9: [220, 648, 600, 96] },
    reads: "p > l1, l9 - p2, p - p2",
    lines: [
      "collaboration interaction int_p2_l9: between team_p2 and team_l9",
      "placed team_l9 below team_p2",
      "seated int_p2_l9 on team_p2 and team_l9",
    ],
  },
  "a lane for a platform goes below that where another one works with the lane over it": {
    from: drawn(
      { l1: [220, 150, 1040, 96], p: [220, 300, 600, 110], p2: [880, 300, 380, 130] },
      { i: ["collaboration", 1070, 273] },
    ),
    ops: [add("l9"), work("p", "l9")],
    teams: { l9: [220, 464, 1040, 96] },
    reads: "l1 - p2, l9 - p",
    lines: [
      "collaboration interaction int_p_l9: between team_p and team_l9",
      "placed team_l9 below team_p",
      "seated int_p_l9 on team_p and team_l9",
    ],
  },
  "a lane for a platform goes below that where a team under the end of a lane works with it": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { i: ["collaboration", 850, 355], s: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("l9"), work("p", "l9")],
    teams: { l9: [220, 464, 600, 96] },
    reads: "l9 - p, p - s, s > l1",
    lines: [
      "collaboration interaction int_p_l9: between team_p and team_l9",
      "placed team_l9 below team_p",
      "seated int_p_l9 on team_p and team_l9",
    ],
  },
  "a new one stands below it, on the lanes' grid": {
    from: THREE,
    ops: [add("l4"), work("l4", "p")],
    teams: {
      l4: [220, 716, 600, 96],
    },
    reads: "p > l1 l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "what stands under the platform goes down by the room": {
    from: GROUPS,
    ops: [add("l4"), work("l4", "p")],
    teams: {
      l4: [220, 716, 600, 96],
      l8: [220, 932, 600, 96],
      p8: [220, 1082, 600, 110],
    },
    reads: "p > l1 l2 l3, p8 > l8, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "moved team_l8 down with the lanes",
      "moved team_p8 down with the lanes",
      "moved int_p8 with team_l8 and team_p8",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "one over the break goes below it": {
    from: ONE_OFF,
    ops: [work("p", "l1")],
    teams: {
      l1: [220, 716, 600, 96],
    },
    reads: "p > l2 l3, l1 - p",
    lines: [
      "collaboration interaction int_p_l1: between team_p and team_l1",
      "moved team_l1 below team_p",
      "seated int_p_l1 on team_p and team_l1",
    ],
  },
  "one that worked with it from over it does once it serves another": {
    from: drawn({ ...LANES, p: P }, { l3: ["collaboration", 520, 525] }),
    ops: [use("p", "l1"), use("p", "l2")],
    teams: {
      l3: [220, 590, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l2, l3 - p",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "re-seated int_l3 on team_p and team_l3",
      "team_p serves team_l1 through int_p_l2, the one triangle of its stack",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
  "the second one that works with it does, though it serves nobody": {
    from: drawn({ ...LANES, p: P }, { l3: ["collaboration", 520, 525] }),
    ops: [work("l1", "p")],
    teams: {
      l1: [220, 716, 600, 96],
    },
    reads: "l1 - p, l3 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l1 below team_p",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "of two new ones the last": {
    from: IDLE,
    ops: [work("l1", "p"), work("l2", "p")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [220, 590, 600, 96],
      l3: [220, 150, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "l1 - p, l2 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "moved team_l3 up with the lanes",
      "moved team_l1 down with the lanes",
      "moved team_p up with the lanes",
      "moved team_l2 below team_p",
      "seated int_l1_p on team_l1 and team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
  "lanes that work with it go along": {
    from: drawn(
      { l1: [220, 90, 600, 96], l2: [220, 216, 600, 96], l3: L3, p: P },
      { p: SERVES, l12: ["collaboration", 520, 201] },
    ),
    ops: [work("l2", "p")],
    teams: {
      l1: [220, 842, 600, 96],
      l2: [220, 716, 600, 96],
    },
    reads: "p > l3, l1 - l2, l2 - p",
    lines: [
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "re-seated int_l12 on team_l2 and team_l1",
      "moved team_l2 below team_p",
      "moved team_l1 below team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
  "new ones too, in the order that their work needs": {
    from: THREE,
    ops: [add("l4"), add("l5"), add("l6"), work("l4", "l5"), use("l6", "l5"), work("p", "l4")],
    teams: {
      l4: [220, 716, 600, 96],
      l5: [220, 842, 600, 96],
      l6: [220, 968, 600, 96],
    },
    reads: "p > l1 l2 l3, l4 - l5, l4 - p, l6 > l5",
    lines: [
      "collaboration interaction int_l4_l5: between team_l4 and team_l5",
      "x-as-a-service interaction int_l6_l5: team_l6 provides to team_l5",
      "collaboration interaction int_p_l4: between team_p and team_l4",
      "placed team_l4 below team_p",
      "placed team_l5 below team_l4",
      "placed team_l6 below team_l5",
      "seated int_l4_l5 on team_l4 and team_l5",
      "seated int_l6_l5 on team_l5 and team_l6",
      "seated int_p_l4 on team_p and team_l4",
    ],
  },
  "a provider takes the lane it serves below": {
    from: drawn({ l1: L1, l2: L2, l3: L3, p: P }, { l12: ["x-as-a-service", 520, 261] }),
    ops: [work("l1", "p")],
    teams: {
      l1: [220, 716, 600, 96],
      l2: [220, 842, 600, 96],
    },
    reads: "l1 - p, l2 > l1",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l1 below team_p",
      "moved team_l2 below team_p",
      "moved int_l12 with team_l1 and team_l2",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "with the teams beside it": {
    from: drawn(
      { ...LANES, l1: [220, 90, 600, 96], p: P, e: [40, 78, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 138] },
    ),
    ops: [work("l1", "p")],
    teams: {
      e: [40, 704, 120, 120],
      l1: [220, 716, 600, 96],
    },
    reads: "p > l2 l3, e ~ l1, l1 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l1 below team_p",
      "moved team_e down with the lanes",
      "moved int_e with team_e and team_l1",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "a new lane goes to the lanes over the platform": {
    from: LOWER,
    ops: [add("l5")],
    teams: {
      l4: [220, 842, 600, 96],
      l5: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l5, l4 - p",
    lines: [
      "re-seated int_p on team_l5, the lowest lane over team_p now",
      "team_p serves team_l5 too now, stacked over it",
      "placed team_l5 below team_l3",
      "moved team_l4 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_l4 with team_p and team_l4",
    ],
  },
  "one that a move puts below it": {
    from: THREE,
    ops: [move(["l3"], "below", "p"), work("l3", "p")],
    teams: {
      l3: [220, 590, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l2, l3 - p",
    lines: [
      "collaboration interaction int_l3_p: between team_l3 and team_p",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "seated int_l3_p on team_p and team_l3",
    ],
  },
  "one with a hint below it, on one that serves nobody": {
    from: drawn({ l1: L1, l2: L2, p: [220, 426, 600, 110] }),
    ops: [add("l4", { below: "team_p" }), work("l4", "p")],
    teams: {
      l4: [220, 590, 600, 96],
    },
    reads: "l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "one that a set has work with it instead": {
    from: THREE,
    ops: [{ op: "set", id: "int_p", set: { mode: "collaboration" } }, add("l4"), use("p", "l4")],
    teams: {
      l3: [220, 776, 600, 96],
      l4: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l4, l3 - p (78)",
    lines: [
      "x-as-a-service interaction int_p_l4: team_p provides to team_l4",
      "collaboration interaction int_p: mode x-as-a-service -> collaboration",
      "re-seated int_p on team_p and team_l3",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "placed team_l4 below team_l2",
      "moved team_p down with the lanes",
      "moved team_l3 below team_p",
      "seated int_p_l4 on team_l4 and team_p",
    ],
  },
  "one that gets a provider takes that below": {
    from: drawn({ ...LANES, p: P }, { l3: ["collaboration", 520, 525] }),
    ops: [use("l2", "l3")],
    teams: {
      l2: [220, 590, 600, 96],
      l3: [220, 464, 600, 96],
      p: [220, 300, 600, 110],
    },
    reads: "l2 > l3, l3 - p",
    lines: [
      "x-as-a-service interaction int_l2_l3: team_l2 provides to team_l3",
      "re-seated int_l3 on team_p and team_l3",
      "moved team_p up with the lanes",
      "moved team_l3 below team_p",
      "moved team_l2 below team_p",
      "seated int_l2_l3 on team_l3 and team_l2",
    ],
  },
  "so does one further from the platform": {
    from: drawn(
      { ...LANES, p: P },
      { l3: ["collaboration", 520, 525], l2: ["collaboration", 520, 387] },
    ),
    ops: [use("l1", "l2")],
    teams: {
      l1: [220, 968, 600, 96],
      l2: [220, 842, 600, 96],
      l3: [220, 716, 600, 96],
    },
    reads: "l1 > l2, l2 - l3, l3 - p",
    lines: [
      "x-as-a-service interaction int_l1_l2: team_l1 provides to team_l2",
      "re-seated int_l2 on team_l3 and team_l2",
      "re-seated int_l3 on team_p and team_l3",
      "moved team_l3 below team_p",
      "moved team_l2 below team_p",
      "moved team_l1 below team_p",
      "seated int_l1_l2 on team_l2 and team_l1",
    ],
  },
});

refusalTests({
  "one that the platform serves is put elsewhere by a later op": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], s: [880, 123, 170, 150] },
      { p: ["x-as-a-service", 520, 273] },
    ),
    ops: [work("l1", "p"), { op: "move", ids: ["team_l1"], leftOf: "team_s" }],
    message:
      'op 0 (connect): team_l1 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"remove","ids":["int_p"]} before this connect: team_p no longer serves team_l1 then',
  },
  "of two new ones the one that no platform serves": {
    from: IDLE,
    ops: [work("l1", "p"), work("l2", "p"), work("l2", "l3"), work("l3", "p")],
    message:
      "op 3 (connect): no place next to team_p for team_l3: team_l1 stands over it, and team_l2 below it; leave this connect out",
  },
  "a second one has no place": {
    from: LOWER,
    ops: [add("l5"), work("l5", "p")],
    message:
      "op 1 (connect): no place next to team_p for team_l5: the lanes it serves stand over it, and team_l4 below it; leave this connect out",
  },
  "a third one of a platform that serves nobody has none": {
    from: IDLE,
    ops: [work("l1", "p"), work("l2", "p"), work("l3", "p")],
    message:
      "op 2 (connect): no place next to team_p for team_l3: team_l1 stands over it, and team_l2 below it; leave this connect out",
  },
  "one works with a lane that the platform serves": {
    from: THREE,
    ops: [add("l4"), work("l4", "l2"), work("l4", "p")],
    message:
      "op 2 (connect): no place next to team_p for team_l4: the lanes it serves stand over it, and below it team_p would no longer serve team_l2; leave this connect out",
  },
  "one that is served": {
    from: THREE,
    ops: [work("l2", "p")],
    message:
      'op 0 (connect): team_l2 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"move","ids":["team_l2"],"below":"team_p"} before this connect: team_p no longer serves team_l2 then',
  },
  "one that alone is served": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] }),
    ops: [work("l1", "p")],
    message:
      'op 0 (connect): team_l1 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"remove","ids":["int_p"]} before this connect: team_p no longer serves team_l1 then',
  },
  "one works with two lanes": {
    from: ONE_OFF,
    ops: [add("l4"), add("l5"), work("l4", "l1"), work("l5", "l1"), work("l1", "p")],
    message:
      "op 4 (connect): no place next to team_p for team_l1: the lanes it serves stand over it, and below it team_l1 would not stand next to all the lanes it works with; leave this connect out",
  },
  "the lowest works with it and with another one that is to be served": {
    from: drawn(
      { ...LANES, p: P },
      { l3: ["collaboration", 520, 525], l2: ["collaboration", 520, 387] },
    ),
    ops: [use("p", "l2")],
    message:
      "op 0 (connect): int_l3 already sits where int_p_l2 would sit between team_p and team_l2; remove int_l3 first",
  },
});

/** two stacks, each with a platform that serves its lane */
const TWO = drawn(
  { l1: L1, p: [220, 300, 600, 110], l2: [220, 640, 600, 96], p2: [220, 790, 600, 110] },
  { p: ["x-as-a-service", 520, 273], p2: ["x-as-a-service", 520, 763] },
);
batchTests({
  "it goes below the platform of its own stack, and another new one to the last": {
    from: TWO,
    ops: [add("l3"), add("l4"), work("l4", "p")],
    teams: {
      l2: [220, 790, 600, 96],
      l3: [220, 916, 600, 96],
      l4: [220, 464, 600, 96],
      p2: [220, 1066, 600, 110],
    },
    reads: "p > l1, p2 > l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "re-seated int_p2 on team_l3, the lowest lane over team_p2 now",
      "team_p2 serves team_l3 too now, stacked over it",
      "placed team_l4 below team_p",
      "moved team_l2 down with the lanes",
      "moved team_p2 down with the lanes",
      "placed team_l3 below team_l2",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "a new one stands on the grid of the lanes over it, whatever stands further left": {
    from: drawn(
      { l1: [-80, 276, 240, 96], l2: L3, l3: [220, 528, 600, 96], p: [220, 678, 600, 110] },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [add("l4"), work("l4", "p")],
    teams: {
      l4: [220, 842, 600, 96],
    },
    reads: "p > l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "a new lane that serves it goes along": {
    from: drawn({ l1: L1 }),
    ops: [add("l2"), add("p"), use("l2", "l1"), work("l1", "p")],
    teams: { l1: [220, 464, 600, 96], l2: [220, 590, 600, 96], p: [220, 300, 600, 110] },
    reads: "l1 - p, l2 > l1",
    lines: [
      "x-as-a-service interaction int_l2_l1: team_l2 provides to team_l1",
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "placed team_p with room for the first lane above",
      "moved team_l1 below team_p",
      "placed team_l2 below team_l1",
      "seated int_l2_l1 on team_l1 and team_l2",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "a move puts it below an idle one that stands beside it": {
    from: drawn({ l1: L3, p: [880, 300, 380, 130] }),
    ops: [move(["l1"], "below", "p"), work("l1", "p")],
    teams: {
      l1: [880, 484, 600, 96],
    },
    reads: "l1 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l1 below team_p",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "a move puts it below the second of two idle ones": {
    from: drawn({ l1: [220, 588, 600, 96], p: [220, 738, 600, 110], p2: [220, 902, 380, 130] }),
    ops: [move(["l1"], "below", "p2"), work("l1", "p2")],
    teams: {
      l1: [110, 1086, 600, 96],
    },
    reads: "l1 - p2",
    lines: [
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "moved team_l1 below team_p2",
      "seated int_l1_p2 on team_p2 and team_l1",
    ],
  },
  "a new one, and a move among the lanes that the platform serves": {
    from: THREE,
    ops: [add("l4"), work("l4", "p"), move(["l2"], "above", "l3")],
    teams: {
      l4: [220, 716, 600, 96],
    },
    reads: "p > l1 l2 l3, l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 below team_p",
      "seated int_l4_p on team_p and team_l4",
    ],
  },
  "a new one, and another new one among those that the platform serves": {
    from: drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] }),
    ops: [add("l2", { below: "team_l1" }), add("l3"), work("l3", "p")],
    teams: {
      l2: [220, 276, 600, 96],
      l3: [220, 590, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l2, l3 - p",
    lines: [
      "collaboration interaction int_l3_p: between team_l3 and team_p",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
      "placed team_l3 below team_p",
      "seated int_l3_p on team_p and team_l3",
    ],
  },
  "a move takes those along that work with it, in their order": {
    from: drawn(
      { l1: L1, l2: L2, l3: [220, 402, 830, 96], p: P },
      { l2: ["collaboration", 520, 261], l3: ["x-as-a-service", 520, 387] },
    ),
    ops: [move(["l1"], "below", "p"), work("l1", "p")],
    teams: {
      l1: [220, 716, 830, 96],
      l2: [220, 842, 830, 96],
      l3: [220, 968, 830, 96],
    },
    reads: "l1 - l2, l1 - p, l3 > l2",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "moved team_l1 below team_p",
      "moved team_l2 below team_p",
      "moved team_l3 below team_p",
      "moved int_l2 with team_l1 and team_l2",
      "moved int_l3 with team_l2 and team_l3",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
  "an enabling team beside the platform goes up with it": {
    from: drawn({ l1: L1, p: P, e: [40, 402, 120, 260] }, { e: ["facilitating", 190, 607] }),
    ops: [use("p", "l1"), add("l2"), work("l2", "p")],
    teams: {
      e: [40, 150, 120, 260],
      l2: [220, 464, 600, 96],
      p: [220, 300, 600, 110],
    },
    reads: "p > l1, e ~ p, l2 - p",
    lines: [
      "x-as-a-service interaction int_p_l1: team_p provides to team_l1",
      "collaboration interaction int_l2_p: between team_l2 and team_p",
      "moved team_p up with the lanes",
      "placed team_l2 below team_p",
      "moved team_e up with the lanes",
      "team_e also stands beside team_l1, which it does not work with",
      "moved int_e with team_e and team_p",
      "seated int_p_l1 on team_l1 and team_p",
      "seated int_l2_p on team_p and team_l2",
    ],
  },
});

refusalTests({
  "one that hangs on another lane is no neighbour of an idle platform far below": {
    from: drawn({ l1: L2, l2: L3, p: P, p2: [220, 932, 380, 130] }),
    ops: [add("l3", { above: "team_l1" }), work("l3", "p2")],
    message:
      "op 1 (connect): team_l3 and team_p2 do not face each other: team_p lies between them; leave this connect out",
  },
  "one that it is to serve as well": {
    from: drawn({ l1: L1, p: [220, 590, 380, 130] }),
    ops: [work("l1", "p"), use("p", "l1")],
    message:
      "op 1 (connect): team_p serves the lanes over it through the lowest, team_l1, which int_l1_p connects with it as collaboration, and two teams have one interaction; remove int_l1_p first",
  },
  "the one over it serves nobody, and the lanes stand over another platform too": {
    from: drawn(
      { l1: L1, l2: [220, 336, 600, 96], p: [220, 486, 285, 110], p2: [535, 486, 285, 110] },
      { p: ["x-as-a-service", 362, 459], p2: ["x-as-a-service", 678, 459] },
    ),
    ops: [work("l2", "p2")],
    message:
      'op 0 (connect): team_l2 stands over team_p2, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"remove","ids":["int_p2"]} before this connect: team_p2 no longer serves team_l2 then',
  },
  "one that no triangle of its own seats on the platform": {
    from: drawn({ l1: L1, l2: L2, l3: L3, p: P }, { l2: ["x-as-a-service", 520, 261], p: SERVES }),
    ops: [work("l1", "p")],
    message:
      "op 0 (connect): team_l1 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; leave this connect out",
  },
  "one between others that work with each other": {
    from: drawn(
      { l1: L1, l2: L2, l3: L3, p: P },
      { l2: ["x-as-a-service", 520, 261], l3: ["x-as-a-service", 520, 387] },
    ),
    ops: [work("l2", "p")],
    message:
      "op 0 (connect): team_l2 and team_p do not face each other: team_l3 lies between them; leave this connect out",
  },
  "one that serves it beside another, where a lane further up ends over the first": {
    from: drawn(
      {
        l1: [220, 150, 89, 96],
        l2: [220, 256, 240, 96],
        l3: [220, 382, 161, 96],
        p: [220, 532, 105, 110],
        p2: [355, 532, 105, 110],
      },
      { p: ["x-as-a-service", 280, 505], p2: ["x-as-a-service", 400, 505] },
    ),
    ops: [work("p", "l2")],
    message:
      'op 0 (connect): team_l2 stands over team_p, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"move","ids":["team_l2"],"below":"team_p"} before this connect: team_p no longer serves team_l2 then',
  },
  "the platform has a team over it that is no lane": {
    from: drawn({ e: L1, p: [220, 300, 600, 110] }, { e: ["collaboration", 520, 273] }),
    ops: [add("l1"), work("l1", "p")],
    message:
      'op 1 (connect): team_l1 and team_p do not face each other; send instead {"op":"move","ids":["team_p"],"below":"team_l1"}, then this connect again',
  },
  "the platform serves it through the second triangle under it": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        p: [220, 300, 600, 110],
        p2: [880, 300, 610, 130],
        s: [1320, 123, 170, 150],
      },
      {
        a: ["x-as-a-service", 520, 273],
        b: ["x-as-a-service", 1070, 273],
        s: ["x-as-a-service", 1405, 287],
      },
    ),
    ops: [work("l1", "p2")],
    message:
      'op 0 (connect): team_l1 stands over team_p2, which serves it; two teams have one interaction, and another mode would end the service; for the two to work together instead, send {"op":"remove","ids":["int_b"]} before this connect: team_p2 no longer serves team_l1 then',
  },
});

refusalTests({
  "another lane has its place there, which a move takes away": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], l3: [220, 590, 600, 96] },
      { p: ["x-as-a-service", 520, 399], l3: ["collaboration", 520, 563] },
    ),
    ops: [{ op: "move", ids: ["team_l3"], leftOf: "team_l1" }, add("l4"), work("l4", "p")],
    message: "op 0 (move): the move would part int_l3 from team_p and team_l3; remove int_l3 first",
  },
  "another lane has its place there": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 600, 110], l3: [220, 590, 600, 96] },
      { p: ["x-as-a-service", 520, 399], l3: ["collaboration", 520, 563] },
    ),
    ops: [add("l4"), work("l4", "p")],
    message:
      "op 1 (connect): no place next to team_p for team_l4: the lanes it serves stand over it, and team_l3 below it; leave this connect out",
  },
});

const SERVED = drawn({ l1: L1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] });
batchTests({
  "the one that it serves goes, and a new one comes to work with it": {
    from: SERVED,
    ops: [remove("team_l1"), add("l4"), work("l4", "p")],
    teams: {
      l4: [220, 150, 600, 96],
    },
    reads: "l4 - p",
    lines: [
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "placed team_l4 as the first lane",
      "seated int_l4_p on team_l4 and team_p",
    ],
  },
  "the one that it serves goes below it, and a new one works with it too": {
    from: SERVED,
    ops: [remove("int_p"), move(["l1"], "below", "p"), work("l1", "p"), add("l4"), work("l4", "p")],
    teams: {
      l1: [220, 464, 600, 96],
      l4: [220, 150, 600, 96],
    },
    reads: "l1 - p, l4 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "collaboration interaction int_l4_p: between team_l4 and team_p",
      "team_p no longer serves team_l1, stacked over it before",
      "placed team_l4 in a stack of its own",
      "moved team_l1 below team_p",
      "seated int_l1_p on team_p and team_l1",
      "seated int_l4_p on team_l4 and team_p",
    ],
  },
  "two move below it, and one of them works with it": {
    from: THREE,
    ops: [move(["l1", "l2"], "below", "p"), work("l1", "p")],
    teams: {
      l1: [220, 716, 600, 96],
      l2: [220, 842, 600, 96],
    },
    reads: "p > l3, l1 - p",
    lines: [
      "collaboration interaction int_l1_p: between team_l1 and team_p",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l1 below team_p",
      "moved team_l2 below team_p",
      "seated int_l1_p on team_p and team_l1",
    ],
  },
});

refusalTests({
  "the one that it serves is to go below it, and a new one works with it too": {
    from: SERVED,
    ops: [move(["l1"], "below", "p"), work("l1", "p"), add("l4"), work("l4", "p")],
    message:
      "op 1 (connect): team_l1 stands over team_p, which serves it through int_p; two teams have one interaction, and another mode would end the service",
  },
  "a new one that takes the id of the one that it serves is to work with it, and another": {
    from: SERVED,
    ops: [remove("team_l1"), add("l1"), work("l1", "p"), add("l5"), work("l5", "p")],
    message:
      "op 2 (connect): team_l1 stands over team_p, which serves it through int_p; two teams have one interaction, and another mode would end the service",
  },
  "one that it is to serve again leaves by a move, and a new one works with it": {
    from: SERVED,
    ops: [
      remove("int_p"),
      use("p", "l1"),
      { op: "move", ids: ["team_l1"], leftOf: "team_p" },
      add("l4"),
      work("l4", "p"),
    ],
    message:
      "op 1 (connect): team_p and team_l1 do not face each other: team_l4 lies between them; leave this connect out",
  },
});

batchTests({
  "a lane that works with one over it is to serve the one over the platform": {
    from: drawn(
      { ...LANES, p: P },
      { p: ["collaboration", 520, 525], l2: ["collaboration", 520, 261] },
    ),
    ops: [use("l1", "l3")],
    teams: {
      l1: [220, 842, 600, 96],
      l2: [220, 968, 600, 96],
      l3: [220, 716, 600, 96],
    },
    reads: "l1 - l2, l1 > l3, l3 - p",
    lines: [
      "x-as-a-service interaction int_l1_l3: team_l1 provides to team_l3",
      "re-seated int_p on team_p and team_l3",
      "moved team_l3 below team_p",
      "moved team_l1 below team_p",
      "moved team_l2 below team_p",
      "moved int_l2 with team_l1 and team_l2",
      "seated int_l1_l3 on team_l3 and team_l1",
    ],
  },
});

/** the platform works with the grouping around the lanes over it */
const AROUND = drawn(
  { l9: [200, 130, 640, 262], l1: L1, l2: L2, p: [220, 456, 600, 110] },
  { p: ["collaboration", 520, 424] },
);
refusalTests({
  "one in the grouping that the platform works with": {
    from: AROUND,
    ops: [use("p", "l2")],
    message:
      "op 0 (connect): int_p already sits where int_p_l2 would sit between team_p and team_l2; remove int_p first",
  },
  "one in the grouping around the platform over it": {
    from: drawn(
      { l9: [20, 130, 820, 552], ...LANES, p: P, p2: [20, 736, 380, 130] },
      { p: SERVES, p2: ["collaboration", 210, 709] },
    ),
    ops: [work("p2", "l3")],
    message:
      "op 0 (connect): team_p2 and team_l3 do not face each other: team_p lies between them; leave this connect out",
  },
  "a new one for the platform that works with a grouping": {
    from: AROUND,
    ops: [add("l3"), use("p", "l3")],
    message:
      "op 1 (connect): int_p already sits where int_p_l3 would sit between team_p and team_l3; remove int_p first",
  },
  "one that works with the grouping over it": {
    from: drawn(
      {
        l9: [200, 130, 640, 262],
        l1: L1,
        l2: L2,
        l3: [220, 432, 600, 96],
        p: [220, 582, 600, 110],
      },
      { p: ["x-as-a-service", 520, 555], l3: ["collaboration", 520, 412] },
    ),
    ops: [remove("int_p"), work("l3", "p"), use("p", "l2")],
    message:
      "op 1 (connect): no place next to team_p for team_l3: the lanes it serves stand over it, and below it team_l3 would not stand next to all the lanes it works with; leave this connect out",
  },
});
