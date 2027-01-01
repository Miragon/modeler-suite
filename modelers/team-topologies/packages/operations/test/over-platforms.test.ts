/**
 * The teams that a platform serves and that are no lanes (src/engine/over-platforms.ts): each
 * stands right of the lowest lane, over the end of the platform, which is as wide as that needs.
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
import { drawn, L1, L2, L3, LANES, P, SERVES } from "./lane-fixtures.js";

/** the subsystem that runs on the platform, and two of them */
const OVER = drawn(
  { ...LANES, p: [220, 552, 830, 110], s: [880, 375, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 538.5] },
);
const TWO = drawn(
  { ...LANES, p: [220, 552, 1060, 110], s: [880, 375, 170, 150], s2: [1110, 375, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 538.5], s2: ["x-as-a-service", 1195, 538.5] },
);

batchTests({
  "one becomes a lane and goes in the same batch": {
    from: OVER,
    ops: [retype("s", "stream-aligned"), remove("team_s")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: ["team team_s: complicated-subsystem -> stream-aligned"],
  },
  "a new one stands level with what reaches furthest down over its platform": {
    from: drawn(
      { l1: [220, 170, 600, 60], p2: [880, 150, 300, 96], p: [220, 296, 960, 110] },
      { p: ["x-as-a-service", 520, 263] },
    ),
    ops: [add("s"), use("p", "s")],
    teams: { p: [220, 296, 1190, 110], s: [1240, 123, 170, 150] },
    reads: "p > l1 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_p2, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one that works with a platform runs on the next one below that": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        p: [220, 426, 600, 110],
        p2: [220, 590, 380, 130],
        s: [880, 406, 170, 150],
      },
      { p: ["x-as-a-service", 520, 399], s: ["collaboration", 850, 481] },
    ),
    ops: [use("p2", "s")],
    teams: { p2: [220, 590, 830, 130] },
    reads: "p > l1 l2, p2 > s, p - s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "widened team_p2 under team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
  "one stands right of the lowest lane, and the platform reaches under it": {
    from: THREE,
    ops: [add("s"), use("p", "s")],
    teams: {
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "it goes down with a new lowest lane": {
    from: OVER,
    ops: [add("l4"), use("p", "l4")],
    teams: {
      l4: [220, 528, 600, 96],
      p: [220, 678, 830, 110],
      s: [880, 501, 170, 150],
    },
    reads: "p > l1 l2 l3 l4 s",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved int_s with team_s and team_p",
    ],
  },
  "it goes up where the lowest lane went": {
    from: OVER,
    ops: [remove("team_l3")],
    teams: {
      p: [220, 426, 830, 110],
      s: [880, 249, 170, 150],
    },
    reads: "p > l1 l2 s",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "moved team_p up with the lanes",
      "moved team_s up with the lanes",
      "moved int_s with team_s and team_p",
    ],
  },
  "it gives way to a team that works with the lane": {
    from: OVER,
    ops: [add("s2"), work("s2", "l3")],
    teams: {
      p: [220, 552, 1060, 110],
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, l3 - s2",
    lines: [
      "collaboration interaction int_s2_l3: between team_s2 and team_l3",
      "placed team_s2 right of team_l3",
      "moved team_s right over the end of team_p",
      "widened team_p under team_s",
      "re-seated int_s on team_s and team_p",
      "seated int_s2_l3 on team_l3 and team_s2",
    ],
  },
  "a second one stands right of the first": {
    from: OVER,
    ops: [add("s2"), use("p", "s2")],
    teams: {
      p: [220, 552, 1060, 110],
      s2: [1110, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s s2",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "the platform keeps its end once the last one went": {
    from: OVER,
    ops: [remove("team_s")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: [],
  },
  "the platform stays as wide where the first one went": {
    from: TWO,
    ops: [remove("team_s")],
    teams: {},
    reads: "p > l1 l2 l3 s2",
    lines: [],
  },
  "teams that work with nobody make room for it and for the platform": {
    from: drawn(
      { ...LANES, p: P, e: [880, 400, 120, 120], e2: [900, 560, 120, 120] },
      { p: SERVES },
    ),
    ops: [add("s"), use("p", "s")],
    teams: {
      e: [1110, 400, 120, 120],
      e2: [1110, 560, 120, 120],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "moved team_e right, out of the way of team_s",
      "moved team_e2 right, out of the way of team_p",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one that worked with nobody comes there, as high as its type is": {
    from: drawn({ ...LANES, p: P, s: [880, 150, 170, 220] }, { p: SERVES }),
    ops: [use("p", "s")],
    teams: {
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "moved team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one that stands over the platform already stays": {
    from: drawn({ ...LANES, p: [220, 552, 900, 110], s: [900, 360, 170, 150] }, { p: SERVES }),
    ops: [use("p", "s")],
    teams: {},
    reads: "p > l1 l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one on the second platform stands right of the first": {
    from: drawn({ ...LANES, p: P, p2: [220, 716, 380, 130] }, { p: SERVES }),
    ops: [add("s"), use("p2", "s")],
    teams: {
      p2: [220, 716, 830, 130],
      s: [880, 532, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "placed team_s right of team_p, over the end of team_p2",
      "widened team_p2 under team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
  "a team right of the platform goes with its end": {
    from: drawn(
      { ...LANES, p: P, e: [880, 547, 120, 120] },
      { p: SERVES, e: ["facilitating", 850, 607] },
    ),
    ops: [add("s"), use("p", "s")],
    teams: {
      e: [1110, 547, 120, 120],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, e ~ p",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "moved team_e right with the end of team_p",
      "re-seated int_e on team_p and team_e",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "a team under the end of an upper lane stays, and the platform reaches further": {
    from: drawn(
      { l1: [220, 150, 830, 96], l2: L2, l3: L3, p: P, s: [880, 300, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("s2"), use("p", "s2")],
    teams: {
      p: [220, 552, 1060, 110],
      s2: [1110, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s2, s > l1",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "hints that name its place are kept": {
    from: THREE,
    ops: [
      add("s", { above: "team_p" }),
      use("p", "s"),
      add("s2", { rightOf: "team_l3" }),
      use("p", "s2"),
    ],
    teams: {
      p: [220, 552, 1060, 110],
      s: [880, 375, 170, 150],
      s2: [1110, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s s2",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s right of team_l3, over the end of team_p",
      "placed team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "seated int_p_s on team_s and team_p",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "one that stands on a subsystem gives a new one its place by the lane": {
    from: drawn(
      { l1: [220, 150, 830, 96], e: [880, 300, 170, 100], s: [920, 457, 110, 100] },
      { i1: ["x-as-a-service", 965, 427], i2: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("s2"), use("s2", "l1")],
    teams: {
      l1: [220, 150, 1060, 96],
      s2: [1110, 300, 170, 150],
    },
    reads: "e > l1, s > e, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "placed team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
  "the second of two that work with each other comes over the end, and the first makes room": {
    from: drawn(
      { ...LANES, p: P, s: [880, 440, 170, 150], s2: [1110, 440, 170, 150] },
      { p: SERVES, s: ["collaboration", 1080, 515] },
    ),
    ops: [use("p", "s2")],
    teams: {
      p: [220, 552, 830, 110],
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s2, s - s2",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "re-seated int_s on team_s2 and team_s",
      "moved team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "moved team_s right of team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
});

refusalTests({
  "a team right of a lane works with no platform below that of the lane": {
    from: drawn(
      { l1: L1, p: [220, 300, 830, 110], p2: [220, 464, 380, 130], s: [880, 123, 170, 150] },
      { e: ["collaboration", 850, 198], s: ["x-as-a-service", 965, 287] },
    ),
    ops: [help("s", "p2")],
    message: "op 0 (connect): team_s and team_p2 do not face each other; leave this connect out",
  },
  "a team right of the platform and of a lane is in the way": {
    from: drawn(
      { ...LANES, p: P, e: [880, 402, 120, 260] },
      { p: SERVES, e: ["facilitating", 850, 607], e2: ["facilitating", 850, 450] },
    ),
    ops: [add("s"), use("p", "s")],
    message:
      "op 1 (connect): no room for team_s over team_p: team_e is in the way; leave this connect out",
  },
  "a team under the end of the lowest lane is in the way": {
    from: drawn(
      { ...LANES, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 525] },
    ),
    ops: [add("s2"), use("p", "s2")],
    message:
      "op 1 (connect): no room for team_s2 over team_p: team_s is in the way; leave this connect out",
  },
  "a hint puts it elsewhere": {
    from: THREE,
    ops: [add("s", { leftOf: "team_l1" }), use("p", "s")],
    message: "op 1 (connect): team_p and team_s do not face each other; leave this connect out",
  },
  "one beside a lane below the platform too is not over that": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], l2: [220, 470, 600, 96], s: [880, 123, 170, 150] },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [work("s", "l2"), use("p", "s")],
    message:
      "op 1 (connect): an x-as-a-service needs its provider below the team it serves, and team_p and team_s sit side by side; leave this connect out",
  },
  "a new team stands over one of two new platforms": {
    from: drawn({}),
    ops: [add("l1"), add("p"), add("p2"), add("s"), use("p", "s"), work("s", "p2")],
    message:
      'op 5 (connect): team_s and team_p2 do not face each other: team_p lies between them; send instead {"op":"move","ids":["team_p2"],"rightOf":"team_s"}, then this connect again',
  },
  "a new one under the lane of one that stands over the platform's end": {
    from: drawn(
      { l3: [220, 462, 600, 96], p: [220, 612, 830, 110], s: [880, 460, 170, 100] },
      { i5: ["collaboration", 850, 510], i7: ["x-as-a-service", 965, 586] },
    ),
    ops: [add("s2"), use("s2", "l3")],
    message: "no room for team_s over team_p: team_s2 is in the way",
  },
  "a new one for the lane and its platform, over which another stands": {
    from: drawn(
      { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
      { i5: ["x-as-a-service", 965, 273] },
    ),
    ops: [add("s2"), use("p", "s2"), work("l1", "s2")],
    message:
      "op 1 (connect): no room for team_s2 over team_p: team_s is in the way; leave this connect out",
  },
});

/** the lower two lanes are served by a further platform as well */
const LOWER = drawn(
  { l1: L1, l2: [220, 276, 860, 96], l3: [220, 402, 860, 96], p: P, p2: [880, 552, 200, 110] },
  { p: SERVES, p2: ["x-as-a-service", 980, 525] },
);
/** the subsystem runs on the further platform, which reaches under it */
const ON_FURTHER = drawn(
  {
    l1: L1,
    l2: [220, 276, 860, 96],
    l3: [220, 402, 860, 96],
    p: P,
    p2: [880, 552, 430, 110],
    s: [1140, 375, 170, 150],
  },
  { p: SERVES, p2: ["x-as-a-service", 980, 525], s: ["x-as-a-service", 1225, 538.5] },
);
batchTests({
  "one on a further platform stands right of that one's lanes": {
    from: LOWER,
    ops: [add("s"), use("p2", "s")],
    teams: {
      p2: [880, 552, 430, 110],
      s: [1140, 375, 170, 150],
    },
    reads: "p > l1 l2 l3, p2 > l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "placed team_s right of team_l3, over the end of team_p2",
      "widened team_p2 under team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
  "a new lane comes below those of the further platform": {
    from: ON_FURTHER,
    ops: [add("l4", { below: "team_l3" }), use("p", "l4")],
    teams: {
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l2 l3 l4, p2 > l2 l3 s",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "placed team_l4 below team_l3",
      "moved team_p down with the lanes",
    ],
  },
  "the further platform goes": {
    from: ON_FURTHER,
    ops: [remove("team_p2")],
    teams: {
      l2: [220, 276, 600, 96],
      l3: [220, 402, 600, 96],
    },
    reads: "p > l1 l2 l3",
    lines: [
      "narrowed team_l3, as team_p2 no longer stands under its end",
      "narrowed team_l2, as team_p2 no longer stands under its end",
    ],
  },
  "its lowest lane goes": {
    from: ON_FURTHER,
    ops: [remove("team_l3")],
    teams: {
      p: [220, 426, 600, 110],
      p2: [880, 426, 430, 110],
      s: [1140, 249, 170, 150],
    },
    reads: "p > l1 l2, p2 > l2 s",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_p2 on team_l2, the lowest lane over team_p2 now",
      "moved team_p up with the lanes",
      "moved team_p2 under team_l2",
      "moved team_s up with the lanes",
      "moved int_s with team_s and team_p2",
    ],
  },
  "one more lane of the further platform goes below the others": {
    from: ON_FURTHER,
    ops: [add("l4"), use("p", "l4"), use("p2", "l4")],
    teams: {
      l4: [220, 528, 860, 96],
      p: [220, 678, 600, 110],
      p2: [880, 678, 430, 110],
      s: [1140, 501, 170, 150],
    },
    reads: "p > l1 l2 l3 l4, p2 > l2 l3 l4 s",
    lines: [
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "re-seated int_p2 on team_l4, the lowest lane over team_p2 now",
      "team_p serves team_l4 through int_p, the one triangle of its stack",
      "team_p2 serves team_l4 through int_p2, the one triangle of its stack",
      "widened team_l4 over team_p2",
      "moved team_p down with the lanes",
      "moved team_p2 under team_l4",
      "moved team_s down with the lanes",
      "moved int_s with team_s and team_p2",
    ],
  },
});

refusalTests({
  "one on the first platform, where a further one stands right of that": {
    from: LOWER,
    ops: [add("s"), use("p", "s")],
    message:
      "op 1 (connect): no room for team_s over team_p: team_p2 is in the way; leave this connect out",
  },
});

const BESIDE = drawn(
  { l1: L1, p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
  { p: ["x-as-a-service", 965, 287], l1_s: ["collaboration", 850, 198] },
);
const ALONE = drawn(
  { l1: L1, l2: L2, p: [220, 590, 830, 130], s: [880, 406, 170, 150], s2: [880, 186, 170, 150] },
  { s: ["x-as-a-service", 965, 573] },
);
batchTests({
  "a connect says again what it runs on": {
    from: drawn(
      { l1: L1, p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { p: ["x-as-a-service", 965, 287] },
    ),
    ops: [remove("int_p"), use("p", "s")],
    teams: {},
    reads: "p > s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "one that works with a lane beside it stays with that": {
    from: BESIDE,
    ops: [add("l2")],
    teams: {
      l2: [220, 276, 600, 96],
      p: [220, 426, 830, 110],
    },
    reads: "p > s, l1 - s",
    lines: [
      "re-seated int_p on team_s and team_p, as high as the gap between them needs",
      "placed team_l2 below team_l1",
      "moved team_p down with the lanes",
    ],
  },
  "one over a platform that stands under no lane is in the way": {
    from: ALONE,
    ops: [use("s2", "l1")],
    teams: {
      l1: [220, 150, 1060, 96],
      s2: [1110, 300, 170, 150],
    },
    reads: "p > s, s2 > l1",
    lines: [
      "x-as-a-service interaction int_s2_l1: team_s2 provides to team_l1",
      "moved team_s2 under team_l1",
      "widened team_l1 over team_s2",
      "seated int_s2_l1 on team_l1 and team_s2",
    ],
  },
});

const WITH_SUBSYSTEM = drawn(
  { l1: L1, p: [220, 300, 600, 110], s: [880, 123, 170, 150] },
  { p: ["x-as-a-service", 520, 273], l1_s: ["collaboration", 850, 198] },
);
batchTests({
  "a lane that is one no longer goes over the end, with a subsystem that it works with": {
    from: WITH_SUBSYSTEM,
    ops: [{ op: "retype", id: "team_l1", kind: "enabling" }, add("l2"), use("p", "l2")],
    teams: {
      l1: [880, 150, 600, 96],
      l2: [220, 150, 600, 96],
      p: [220, 300, 1260, 110],
      s: [1540, 123, 170, 150],
    },
    reads: "p > l1 l2, l1 - s",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "team team_l1: stream-aligned -> enabling",
      "placed team_l2 as the first lane",
      "moved team_l1 right over the end of team_p",
      "widened team_p under team_l1",
      "moved team_s right with the lanes",
      "moved int_l1_s with team_l1 and team_s",
      "re-seated int_p on team_l1 and team_p",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
});

const OVER_NEXT = drawn(
  { l1: L1, p: [220, 300, 830, 110], p2: [220, 464, 380, 130], s: [880, 123, 170, 150] },
  { s: ["x-as-a-service", 965, 287] },
);
batchTests({
  "one that goes over the end of the next platform below": {
    from: OVER_NEXT,
    ops: [remove("int_s"), use("p2", "s")],
    teams: { p2: [220, 464, 1060, 130], s: [1110, 280, 170, 150] },
    reads: "p2 > s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "moved team_s right of team_p, over the end of team_p2",
      "widened team_p2 under team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
  "one that is served no more gets out of the way of a lane that comes to work with another platform":
    {
      from: drawn(
        { l1: L1, p: [220, 300, 830, 110], p2: [220, 464, 380, 130], s: [880, 123, 170, 150] },
        { l1: ["collaboration", 520, 273], s: ["x-as-a-service", 965, 287] },
      ),
      ops: [remove("int_s"), work("l1", "p2")],
      teams: {
        l1: [220, 150, 1270, 96],
        p2: [1110, 300, 380, 130],
        s: [1550, 123, 170, 150],
      },
      reads: "l1 - p, l1 - p2",
      lines: [
        "collaboration interaction int_l1_p2: between team_l1 and team_p2",
        "moved team_p2 under team_l1",
        "widened team_l1 over team_p2",
        "moved team_s right, out of the way of team_l1",
        "seated int_l1_p2 on team_l1 and team_p2",
      ],
    },
  "one that works with the platform instead stands beside it": {
    from: drawn(
      { l1: L1, p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { s: ["x-as-a-service", 965, 287] },
    ),
    ops: [remove("int_s"), work("s", "p")],
    teams: { s: [1110, 280, 170, 150] },
    reads: "p - s",
    lines: [
      "collaboration interaction int_s_p: between team_s and team_p",
      "moved team_s right of team_p",
      "seated int_s_p on team_p and team_s",
    ],
  },
  "and a new enabling team works with the platform": {
    from: drawn({ l1: L1 }),
    ops: [add("p"), add("e"), add("s"), use("p", "s"), help("e", "p")],
    teams: { e: [40, 295, 120, 120], p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
    reads: "p > s, e ~ p",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "facilitating interaction int_e_p: between team_e and team_p",
      "widened team_p under team_s",
      "placed team_e left of team_p",
      "placed team_s right of team_l1, over the end of team_p",
      "seated int_p_s on team_s and team_p",
      "seated int_e_p on team_e and team_p",
    ],
  },
  "a lane comes to work with a new platform, and the first one ends under its team": {
    from: drawn(
      { l1: L1, l2: L2, p: [220, 426, 1060, 110], s: [1110, 249, 170, 150] },
      { s: ["x-as-a-service", 1195, 413] },
    ),
    ops: [add("p2"), work("l1", "p2")],
    teams: {
      l1: [220, 150, 860, 96],
      p2: [880, 300, 200, 110],
    },
    reads: "p > s, l1 - p2",
    lines: [
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "seated int_l1_p2 on team_l1 and team_p2",
    ],
  },
  "one on a further platform that comes to a lane with it": {
    from: drawn({
      l1: [220, 150, 830, 96],
      p: [220, 300, 600, 110],
      p2: [220, 464, 380, 130],
      s: [1110, 186, 170, 150],
    }),
    ops: [use("p2", "s"), work("l1", "p2")],
    teams: {
      l1: [220, 150, 1270, 96],
      p2: [1110, 300, 610, 130],
      s: [1550, 123, 170, 150],
    },
    reads: "p2 > s, l1 - p2",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "collaboration interaction int_l1_p2: between team_l1 and team_p2",
      "widened team_p2 under team_s",
      "widened team_l1 over team_p2",
      "moved team_s right of team_l1, over the end of team_p2",
      "seated int_p2_s on team_s and team_p2",
      "seated int_l1_p2 on team_l1 and team_p2",
    ],
  },
});

refusalTests({
  "one on a new platform that comes to stand under a lane right of an idle one": {
    from: drawn({ l1: L1, p: [220, 300, 380, 130], s: [880, 123, 170, 150] }),
    ops: [add("p2"), use("p2", "s"), use("p2", "l1")],
    message: "op 1 (connect): team_p2 and team_s do not face each other; leave this connect out",
  },
  "two that stand over the end of a platform where a new one is to serve its lane": {
    from: drawn(
      { l1: L1, p: [220, 300, 1060, 110], s: [880, 123, 170, 150], s2: [1110, 123, 170, 150] },
      { s: ["x-as-a-service", 965, 287], s2: ["x-as-a-service", 1195, 287] },
    ),
    ops: [add("p2"), use("p2", "l1")],
    message:
      "op 1 (connect): no room for team_s2 over team_p: team_p2 is in the way; leave this connect out",
  },
  "a new one that a hint has below the platform": {
    from: drawn({ l1: L1, p: [220, 300, 380, 130] }),
    ops: [add("s", { below: "team_p" }), use("p", "s")],
    message:
      "op 1 (connect): the platform team_p sits above team_s, so the x-as-a-service would read as team_s providing to a platform; a platform provides from below the team it serves; leave this connect out",
  },
  "a new one that is to serve the lane, where one stands over the platform": {
    from: drawn(
      { l1: L1, p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { s: ["x-as-a-service", 965, 287] },
    ),
    ops: [add("s2"), use("s2", "l1")],
    message: "no room for team_s over team_p: team_s2 is in the way",
  },
  "one that is to serve another subsystem": {
    from: drawn({
      l1: L1,
      p: [220, 300, 830, 110],
      s: [880, 300, 170, 150],
      s2: [880, 123, 170, 150],
    }),
    ops: [use("s2", "s"), use("p", "s")],
    message:
      "op 0 (connect): an x-as-a-service needs its provider below the team it serves, and team_s2 and team_s sit side by side; leave this connect out",
  },
});

batchTests({
  "a team beside the platform reaches up to it, and goes with the end": {
    from: drawn(
      { ...LANES, p: P, e: [880, 507, 120, 200] },
      { p: SERVES, e: ["facilitating", 850, 607] },
    ),
    ops: [add("s"), use("p", "s")],
    teams: {
      e: [1110, 507, 120, 200],
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, e ~ p",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "moved team_e right with the end of team_p",
      "re-seated int_e on team_p and team_e",
      "seated int_p_s on team_s and team_p",
    ],
  },
});

const ENDED = drawn(
  { ...LANES, p: [220, 552, 830, 110], s: [880, 375, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 538.5] },
);
batchTests({
  "another comes in the place of one that it serves no longer": {
    from: ENDED,
    ops: [remove("int_s"), add("s2"), use("p", "s2")],
    teams: {
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s2",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "placed team_s2 right of team_l3, over the end of team_p",
      "moved team_s right, out of the way of team_s2",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
  "one with the id of another that goes comes after a third": {
    from: ENDED,
    ops: [remove("team_s"), add("s"), add("s2"), use("p", "s2"), use("p", "s")],
    teams: {
      p: [220, 552, 1060, 110],
      s: [1110, 375, 170, 150],
      s2: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s s2",
    lines: [
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s2 right of team_l3, over the end of team_p",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s2 on team_s2 and team_p",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "the second of two idle ones stands where the first is to go": {
    from: drawn(
      { ...LANES, p: P, s: [1200, 375, 170, 150], s2: [880, 375, 170, 150] },
      { p: SERVES },
    ),
    ops: [use("p", "s"), use("p", "s2")],
    teams: {
      p: [220, 552, 1060, 110],
      s: [880, 375, 170, 150],
      s2: [1110, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s s2",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "x-as-a-service interaction int_p_s2: team_p provides to team_s2",
      "moved team_s right of team_l3, over the end of team_p",
      "moved team_s2 right of team_l3, over the end of team_p",
      "widened team_p under team_s2",
      "seated int_p_s on team_s and team_p",
      "seated int_p_s2 on team_s2 and team_p",
    ],
  },
});

batchTests({
  "one beside the lane that a new platform serves too, over an idle one far below": {
    from: drawn({ l1: L1, p: [220, 464, 380, 130], s: [880, 123, 170, 150] }),
    ops: [add("p2"), use("p2", "s"), use("p2", "l1")],
    teams: { p2: [220, 300, 830, 110] },
    reads: "p2 > l1 s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "widened team_p2 under team_s",
      "seated int_p2_s on team_s and team_p2",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
  "lanes and platform are in a grouping that has some room": {
    from: drawn({ ...LANES, p: P, p9: [190, 100, 810, 600] }, { p: SERVES }),
    ops: [add("s"), use("p", "s")],
    teams: {
      p: [220, 552, 830, 110],
      p9: [190, 100, 890, 600],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, l1 in p9, l2 in p9, l3 in p9, p in p9, s in p9",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "resized team_p9 to the lanes in it",
      "team_p9 is drawn around team_s too now",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "the lanes are in a grouping, and the platform is not": {
    from: drawn({ ...LANES, p: P, p9: [190, 100, 660, 422] }, { p: SERVES }),
    ops: [add("s"), use("p", "s")],
    teams: {
      p: [220, 552, 830, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > l1 l2 l3 s, l1 in p9, l2 in p9, l3 in p9",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "placed team_s right of team_l3, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
  "the one over its end goes, and an op gives another that stands there anew": {
    from: drawn(
      { ...LANES, p: [220, 552, 1060, 110], s: [880, 375, 170, 150], s2: [1110, 375, 170, 150] },
      { p: SERVES, s: ["x-as-a-service", 965, 538.5], s2: ["x-as-a-service", 1195, 538.5] },
    ),
    ops: [remove("team_s2"), remove("int_s"), use("p", "s")],
    teams: {},
    reads: "p > l1 l2 l3 s",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "seated int_p_s on team_s and team_p",
    ],
  },
});

refusalTests({
  "an idle team in a grouping stands where the end of the platform is to go": {
    from: drawn({ ...LANES, p: P, e: [890, 575, 60, 60], p9: [850, 562, 230, 205] }, { p: SERVES }),
    ops: [add("s"), use("p", "s")],
    message:
      "op 1 (connect): no room for team_s over team_p: team_e and team_p9 are in the way; leave this connect out",
  },
});

batchTests({
  "a further platform serves the one over it alone, and works with its lane no longer": {
    from: drawn(
      {
        l1: [220, 150, 1040, 96],
        l2: L2,
        l3: L3,
        p: P,
        p2: [880, 300, 610, 130],
        s: [1320, 123, 170, 150],
      },
      { p2: ["collaboration", 1070, 273], s: ["x-as-a-service", 1405, 287] },
    ),
    ops: [remove("int_p2")],
    teams: {
      l1: [220, 150, 600, 96],
    },
    reads: "p2 > s",
    lines: ["narrowed team_l1, as team_p2 no longer stands under its end"],
  },
  "a platform further down comes to serve one, and keeps its end": {
    from: drawn(
      { l1: L1, p: [220, 300, 600, 110], p2: [775, 464, 380, 130], s: [880, 123, 170, 150] },
      { s: ["collaboration", 850, 198] },
    ),
    ops: [remove("int_s"), use("p2", "s")],
    teams: {
      s: [880, 280, 170, 150],
    },
    reads: "p2 > s",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "moved team_s right of team_p, over the end of team_p2",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
});

batchTests({
  "a drawing in hundredths stays in them": {
    from: drawn(
      {
        l1: [220.1, 150.13, 600.37, 96],
        l2: [220.1, 276.13, 600.37, 96],
        p: [220.1, 426.13, 600.37, 110.07],
      },
      { p: ["x-as-a-service", 520, 399.13] },
    ),
    ops: [add("s"), use("p", "s"), add("p2"), use("p2", "l1")],
    teams: {
      l1: [220.1, 150.13, 859.9, 96],
      p: [220.1, 426.13, 1089.9, 110.07],
      p2: [880, 300, 200, 110],
      s: [1140, 249, 170, 150],
    },
    reads: "p > l1 l2 s, p2 > l1",
    lines: [
      "x-as-a-service interaction int_p_s: team_p provides to team_s",
      "x-as-a-service interaction int_p2_l1: team_p2 provides to team_l1",
      "placed team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "placed team_s right of team_l2, over the end of team_p",
      "widened team_p under team_s",
      "seated int_p_s on team_s and team_p",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
});

/** a team under the end of the lowest lane, beside the platform */
const BELOW = drawn(
  { l1: L1, l2: [220, 276, 830, 96], p: [220, 426, 600, 110], s: [880, 426, 170, 150] },
  { p: ["x-as-a-service", 520, 399], s: ["x-as-a-service", 965, 399] },
);
batchTests({
  "one under the end of the lowest lane runs on a new platform below it": {
    from: BELOW,
    ops: [add("p2", { below: "team_s" }), use("p2", "s")],
    teams: { p2: [775, 630, 380, 130] },
    reads: "p > l1 l2, p2 > s, s > l2",
    lines: [
      "x-as-a-service interaction int_p2_s: team_p2 provides to team_s",
      "placed team_p2 below team_s",
      "seated int_p2_s on team_s and team_p2",
    ],
  },
  "a second platform that works with the lane and with the team stands between the two": {
    from: drawn(
      { l1: L1, p: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { s: ["x-as-a-service", 965, 287] },
    ),
    ops: [add("p2"), work("p2", "s"), work("p2", "l1")],
    teams: { p: [220, 300, 1270, 110], p2: [880, 133, 380, 130], s: [1320, 123, 170, 150] },
    reads: "p > s, l1 - p2, p2 - s",
    lines: [
      "collaboration interaction int_p2_s: between team_p2 and team_s",
      "collaboration interaction int_p2_l1: between team_p2 and team_l1",
      "placed team_p2 right of team_l1",
      "moved team_s right of team_p2",
      "widened team_p under team_s",
      "re-seated int_s on team_s and team_p",
      "seated int_p2_s on team_p2 and team_s",
      "seated int_p2_l1 on team_l1 and team_p2",
    ],
  },
});

refusalTests({
  "one under the end of the lowest lane is to run on a new platform": {
    from: BELOW,
    ops: [add("p2"), use("p2", "s")],
    message:
      'op 1 (connect): team_p2 and team_s do not face each other; send instead {"op":"move","ids":["team_p2"],"below":"team_s"}, then this connect again',
  },
});
