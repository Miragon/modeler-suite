/**
 * Batches that are drawn in one of several ways (src/engine/batch-ways.ts), with teams that get
 * another place and more that the batch asks for: it comes out as it does call by call, in whatever
 * order the ops are.
 */
import {
  add,
  batchTests,
  BEYOND,
  help,
  move,
  ON_PLATFORM,
  refusalTests,
  remove,
  retype,
  set,
  SIDES,
  THREE,
  UNDER,
  use,
  work,
} from "./lane-batches.js";
import { drawn, LANES, P, SERVES } from "./lane-fixtures.js";

/** a subsystem that works with the lowest lane alone */
const LOWEST_SIDE = drawn(
  { ...LANES, p: P, s: [880, 375, 170, 150] },
  { p: SERVES, s: ["collaboration", 850, 450] },
);
/** an enabling team that helps the second lane alone */
const COACHED = drawn(
  { ...LANES, p: P, e: [40, 264, 120, 120] },
  { p: SERVES, e: ["facilitating", 190, 324] },
);
/** a subsystem that serves the first lane and runs on the platform */
const ON_BOTH = drawn(
  {
    l1: [220, 150, 830, 96],
    l2: LANES.l2,
    l3: LANES.l3,
    p: [220, 552, 830, 110],
    s: [880, 300, 170, 198],
  },
  { p: SERVES, s: ["x-as-a-service", 965, 273], sp: ["x-as-a-service", 965, 525] },
);
/** an enabling team drawn in the lowest lane */
const HOLDS = drawn({ ...LANES, p: P, e: [230, 412, 100, 76] }, { p: SERVES });
/** two platforms under one stack */
const TWO_P = drawn(
  { ...LANES, p: [220, 552, 285, 110], p2: [535, 552, 285, 110] },
  { p: ["x-as-a-service", 362.5, 525], p2: ["x-as-a-service", 677.5, 525] },
);
/** two of the lanes in a business area */
const AREA = drawn({ ...LANES, l9: [208, 138, 624, 246], p: P }, { p: SERVES });
/** an enabling team beside the lower two lanes, and one beside the upper two */
const LOWER_COACHED = drawn(
  { ...LANES, p: P, e: [40, 276, 120, 222] },
  { p: SERVES, e2: ["facilitating", 190, 324], e3: ["facilitating", 190, 450] },
);
const UPPER_COACHED = drawn(
  { ...LANES, p: P, e: [40, 150, 120, 222] },
  { p: SERVES, e1: ["facilitating", 190, 198], e2: ["facilitating", 190, 324] },
);
/** two stacks, each over its platform, and an enabling team beside three lanes of the upper one */
const TWO_STACKS = drawn(
  {
    ...{
      l1: LANES.l1,
      l2: LANES.l2,
      l3: LANES.l3,
      l4: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
    },
    ...{ l5: [220, 878, 600, 96], l6: [220, 1004, 600, 96], p2: [220, 1154, 600, 110] },
    e: [40, 150, 120, 348],
  },
  {
    p: ["x-as-a-service", 520, 651],
    p2: ["x-as-a-service", 520, 1127],
    e1: ["facilitating", 190, 198],
    e2: ["facilitating", 190, 324],
    e3: ["facilitating", 190, 450],
  },
);
/** a further platform under the end of the second lane */
const FURTHER = drawn(
  {
    l1: [220, 150, 860, 96],
    l2: [220, 276, 860, 96],
    l3: LANES.l3,
    p: P,
    p2: [880, 426, 200, 110],
  },
  { p: SERVES, p2: ["x-as-a-service", 980, 399] },
);
/** a subsystem that serves the only lane, and works with the platform beside it */
const PLATFORM_SIDE = drawn(
  { l1: [220, 150, 830, 96], p: [220, 300, 600, 110], s: [880, 300, 170, 150] },
  { s: ["x-as-a-service", 965, 273], sp: ["collaboration", 850, 355] },
);
/** a grouping drawn as a platform, around two of the lanes */
const PLATFORM_AREA = drawn({ ...LANES, p9: [208, 138, 624, 246], p: P }, { p: SERVES });

batchTests({
  "a lane with a team beside it is to serve another one": {
    from: COACHED,
    ops: [retype("l2", "complicated-subsystem"), use("l2", "l1")],
    teams: {
      e: [1110, 315, 120, 120],
      l1: [220, 150, 830, 96],
      l2: [880, 300, 170, 150],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3, e ~ l2, l2 > l1",
    lines: [
      "x-as-a-service interaction int_l2_l1: team_l2 provides to team_l1",
      "team team_l2: stream-aligned -> complicated-subsystem",
      "re-seated int_e on team_l2 and team_e",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "placed team_l2 under team_l1",
      "widened team_l1 over team_l2",
      "moved team_e right of team_l2",
      "moved int_p with team_l3 and team_p",
      "seated int_l2_l1 on team_l1 and team_l2",
    ],
  },
  "the lowest lane, with a team beside it, is to work with another one": {
    from: LOWEST_SIDE,
    ops: [work("l3", "l1"), retype("l3", "complicated-subsystem")],
    teams: { l3: [880, 123, 170, 150], p: [220, 426, 600, 110], s: [1110, 123, 170, 150] },
    reads: "p > l1 l2, l1 - l3, l3 - s",
    lines: [
      "collaboration interaction int_l3_l1: between team_l3 and team_l1",
      "team team_l3: stream-aligned -> complicated-subsystem",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_l3 right of team_l1",
      "moved team_s right of team_l3",
      "seated int_s on team_l3 and team_s",
      "seated int_l3_l1 on team_l1 and team_l3",
    ],
  },
  "the lowest lane comes under the end of the first, next to a team that runs on the platform": {
    from: ON_BOTH,
    ops: [retype("l3", "complicated-subsystem"), use("l3", "l1")],
    teams: {
      l1: [220, 150, 1060, 96],
      l2: [220, 306, 600, 96],
      l3: [1110, 300, 170, 150],
      p: [220, 456, 830, 110],
      s: [880, 300, 170, 102],
    },
    reads: "p > l1 l2 s, l3 > l1, s > l1",
    lines: [
      "x-as-a-service interaction int_l3_l1: team_l3 provides to team_l1",
      "team team_l3: stream-aligned -> complicated-subsystem",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_l2 down with the lanes",
      "moved team_p up with the lanes",
      "resized team_s to the room over team_p",
      "placed team_l3 under team_l1",
      "widened team_l1 over team_l3",
      "re-seated int_sp on team_s and team_p",
      "seated int_l3_l1 on team_l1 and team_l3",
    ],
  },
  "one leaves the lanes as another comes to them": {
    from: BEYOND,
    ops: [retype("l3", "enabling"), help("e2", "l2")],
    teams: { e2: [40, 264, 120, 120], l3: [-140, 150, 120, 200], p: [220, 426, 600, 110] },
    reads: "p > l1 l2, e ~ e2, e ~ l1, e2 ~ l2",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_ee on team_e and team_e2",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_e2 left of team_l2",
      "placed team_l3 left of the stream-aligned teams, further left where it was free",
      "seated int_e2_l2 on team_e2 and team_l2",
    ],
  },
  "of two lanes the one goes that can": {
    from: SIDES,
    ops: [retype("l2", "platform"), retype("l1", "enabling")],
    teams: { e: [40, 264, 120, 120], l1: [-140, 264, 120, 120] },
    reads: "p > l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team team_l2: stream-aligned -> platform",
      "team team_l1: stream-aligned -> enabling",
      "re-seated int_e1 on team_l1 and team_e",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "team_l2 stays in its stack, as this batch leaves no other place for all its interactions",
      "resized team_e to the teams it works with",
      "placed team_l1 left of team_e",
    ],
  },
  "of two lanes the one goes that can, as the other has a team in it": {
    from: HOLDS,
    ops: [retype("l3", "enabling"), retype("l1", "enabling")],
    teams: { l1: [40, 276, 120, 200] },
    reads: "p > l3, e in l3",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "team team_l1: stream-aligned -> enabling",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "team_l3 stays in its stack, as a team is drawn around it or in it",
      "placed team_l1 left of the stream-aligned teams",
    ],
  },
  "a triangle that goes on to another lane ends no service": {
    from: TWO_P,
    ops: [remove("int_p2"), retype("l3", "enabling")],
    teams: { l3: [40, 150, 120, 200], p: [220, 426, 285, 110], p2: [535, 426, 285, 110] },
    reads: "p > l1 l2",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "team_p2 no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "placed team_l3 left of the stream-aligned teams",
    ],
  },
  "one that the batch also moves beside its lane": {
    from: BEYOND,
    ops: [move(["e2"], "leftOf", "l2"), help("e2", "l2")],
    teams: { e2: [40, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ e2, e ~ l1, e2 ~ l2",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "re-seated int_ee on team_e and team_e2",
      "placed team_e2 left of team_l2",
      "seated int_e2_l2 on team_e2 and team_l2",
    ],
  },
  "the same with the connect first": {
    from: BEYOND,
    ops: [help("e2", "l2"), move(["e2"], "leftOf", "l2")],
    teams: { e2: [40, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ e2, e ~ l1, e2 ~ l2",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "re-seated int_ee on team_e and team_e2",
      "placed team_e2 left of team_l2",
      "seated int_e2_l2 on team_e2 and team_l2",
    ],
  },
  "the team under the end of a lane that leaves is to work with it otherwise": {
    from: UNDER,
    ops: [retype("l3", "enabling"), set("int_s", "collaboration")],
    teams: { l3: [1110, 401, 120, 200], p: [220, 426, 600, 110], s: [880, 426, 170, 150] },
    reads: "p > l1 l2, l3 - s (78)",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "re-seated int_s on team_s and team_l3",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_s up with the lanes",
      "placed team_l3 right of team_s",
    ],
  },
  "the same with the set first": {
    from: UNDER,
    ops: [set("int_s", "collaboration"), retype("l3", "enabling")],
    teams: { l3: [1110, 401, 120, 200], p: [220, 426, 600, 110], s: [880, 426, 170, 150] },
    reads: "p > l1 l2, l3 - s",
    lines: [
      "collaboration interaction int_s: mode x-as-a-service -> collaboration",
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_s up with the lanes",
      "placed team_l3 right of team_s",
      "seated int_s on team_s and team_l3",
    ],
  },
  "a lane goes above one that leaves, and stays in the stack": {
    from: THREE,
    ops: [move(["l3"], "above", "l2"), retype("l2", "enabling")],
    teams: { l2: [40, 150, 120, 200], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 below team_l1",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "placed team_l2 left of the stream-aligned teams",
    ],
  },
  "a new lane goes below one that leaves": {
    from: THREE,
    ops: [add("l4", { below: "team_l3" }), retype("l3", "enabling")],
    teams: { l3: [40, 150, 120, 200], l4: [220, 402, 600, 96] },
    reads: "p > l1 l2 l4",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "team_p no longer serves team_l3, stacked over it before",
      "placed team_l4 below team_l2",
      "placed team_l3 left of the stream-aligned teams",
    ],
  },
  "the service of a team ends as it becomes a lane, which the platform serves all the same": {
    from: ON_PLATFORM,
    ops: [remove("int_sp"), retype("s", "stream-aligned")],
    teams: { p: [220, 678, 830, 110], s: [220, 528, 600, 96] },
    reads: "p > l1 l2 l3 s, l3 - s",
    lines: [
      "team team_s: complicated-subsystem -> stream-aligned",
      "re-seated int_p on team_s, the lowest lane over team_p now",
      "team_p still serves team_s, stacked over it",
      "placed team_s below team_l3",
      "moved team_p down with the lanes",
      "seated int_s on team_l3 and team_s",
    ],
  },
  "the same with the retype first": {
    from: ON_PLATFORM,
    ops: [retype("s", "stream-aligned"), remove("int_sp")],
    teams: { p: [220, 678, 830, 110], s: [220, 528, 600, 96] },
    reads: "p > l1 l2 l3 s, l3 - s",
    lines: [
      "team team_s: complicated-subsystem -> stream-aligned",
      "re-seated int_p on team_s, the lowest lane over team_p now",
      "team_p still serves team_s, stacked over it",
      "placed team_s below team_l3",
      "moved team_p down with the lanes",
      "seated int_s on team_l3 and team_s",
    ],
  },
  "the lowest lane becomes a platform as the grouping of the others goes": {
    from: AREA,
    ops: [remove("team_l9"), retype("l3", "platform")],
    teams: { l3: [220, 590, 380, 130], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "team team_l3: stream-aligned -> platform",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l1 and team_l2 too now, stacked over it",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_l3 below the stream-aligned teams, further down where it was free",
    ],
  },
  "a lane that served the one over it becomes a platform, and serves it from under its end": {
    from: drawn({ ...LANES, p: P }, { p: SERVES, s: ["x-as-a-service", 520, 261] }),
    ops: [retype("l2", "platform")],
    teams: {
      l1: [220, 150, 860, 96],
      l2: [880, 300, 200, 110],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "l2 > l1, p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> platform",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "placed team_l2 under team_l1",
      "widened team_l1 over team_l2",
      "moved int_p with team_l3 and team_p",
      "seated int_s on team_l1 and team_l2",
    ],
  },
  "a platform that serves nobody becomes a lane again": {
    from: drawn(
      { l1: LANES.l1, l2: LANES.l2, p: [220, 426, 600, 110], p2: [220, 590, 380, 130] },
      { p: ["x-as-a-service", 520, 399] },
    ),
    ops: [retype("p2", "stream-aligned")],
    teams: { p: [220, 552, 600, 110], p2: [220, 402, 600, 96] },
    reads: "p > l1 l2 p2",
    lines: [
      "team team_p2: platform -> stream-aligned",
      "re-seated int_p on team_p2, the lowest lane over team_p now",
      "team_p serves team_p2 too now, stacked over it",
      "placed team_p2 below team_l2",
      "moved team_p down with the lanes",
    ],
  },
  "a lane goes beside another one, and both teams that it works with follow": {
    from: drawn(
      { ...LANES, p: P, e: [40, 138, 120, 120], e2: [880, 138, 120, 120] },
      { p: SERVES, e: ["facilitating", 190, 198], e2: ["facilitating", 850, 198] },
    ),
    ops: [retype("l1", "complicated-subsystem"), work("l1", "l2")],
    teams: { e: [1110, 189, 120, 120], e2: [1110, 339, 120, 120], l1: [880, 249, 170, 150] },
    reads: "p > l2 l3, e ~ l1, e2 ~ l1, l1 - l2",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "team team_l1: stream-aligned -> complicated-subsystem",
      "re-seated int_e on team_l1 and team_e",
      "team_p no longer serves team_l1, stacked over it before",
      "placed team_l1 right of team_l2",
      "moved team_e right of team_l1",
      "moved team_e2 right of team_l1",
      "seated int_e2 on team_l1 and team_e2",
      "seated int_l1_l2 on team_l2 and team_l1",
    ],
  },
  "a lane leaves the stack, and the platform is to serve it on": {
    from: THREE,
    ops: [retype("l3", "enabling"), use("p", "l3")],
    teams: { l3: [880, 264, 120, 120], p: [220, 426, 780, 110] },
    reads: "p > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "widened team_p under team_l3",
      "placed team_l3 right of team_l2, over the end of team_p",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
  "a lane that comes down where the one that leaves stood keeps the team beside it": {
    from: UPPER_COACHED,
    ops: [add("l4", { above: "team_l2" }), retype("l3", "enabling")],
    teams: {
      e: [40, 150, 120, 348],
      l2: [220, 402, 600, 96],
      l3: [-140, 150, 120, 200],
      l4: [220, 276, 600, 96],
    },
    reads: "p > l1 l2 l4, e ~ l1, e ~ l2",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      "team_p no longer serves team_l3, stacked over it before",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "resized team_e to the teams it works with",
      "team_e also stands beside team_l4, which it does not work with",
      "re-seated int_e2 on team_e and team_l2",
      "placed team_l3 left of the stream-aligned teams, further left where it was free",
    ],
  },
  "a platform further right goes along with the lane over it, and its triangle with that": {
    from: FURTHER,
    ops: [retype("l2", "complicated-subsystem"), work("l2", "l3")],
    teams: {
      l1: [220, 150, 1090, 96],
      l2: [880, 249, 170, 150],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      p2: [1110, 300, 200, 110],
    },
    reads: "p > l1 l3, p2 > l1, l2 - l3",
    lines: [
      "collaboration interaction int_l2_l3: between team_l2 and team_l3",
      "team team_l2: stream-aligned -> complicated-subsystem",
      "re-seated int_p2 on team_l1, the lowest lane over team_p2 now",
      "team_p no longer serves team_l2, stacked over it before",
      "team_p2 no longer serves team_l2, stacked over it before",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 under team_l1",
      "widened team_l1 over team_p2",
      "placed team_l2 right of team_l3",
      "moved int_p with team_l3 and team_p",
      "seated int_l2_l3 on team_l3 and team_l2",
    ],
  },
  "of three teams the two go that have to go together": {
    from: TWO_STACKS,
    ops: [retype("e", "stream-aligned"), retype("l4", "platform"), retype("l6", "platform")],
    teams: {
      l4: [40, 1250, 380, 130],
      l5: [220, 752, 600, 96],
      l6: [40, 1066, 380, 130],
      p: [220, 552, 600, 110],
      p2: [220, 902, 600, 110],
    },
    reads: "p > l1 l2 l3, p2 > l5, e ~ l1, e ~ l2, e ~ l3",
    lines: [
      "team team_e: enabling -> stream-aligned",
      "team team_l4: stream-aligned -> platform",
      "team team_l6: stream-aligned -> platform",
      "re-seated int_p on team_l3, the lowest lane over team_p now",
      "re-seated int_p2 on team_l5, the lowest lane over team_p2 now",
      "team_p no longer serves team_l4, stacked over it before",
      "team_p2 no longer serves team_l6, stacked over it before",
      "team_e stays beside the lanes, as this batch leaves no other place for all its interactions",
      "moved team_l5 up with the lanes",
      "moved team_p up with the lanes",
      "moved team_p2 up with the lanes",
      "placed team_l6 below the stream-aligned teams, further down where it was free",
      "placed team_l4 below the stream-aligned teams, further down where it was free",
    ],
  },
  "lanes that go next to one that leaves keep the order of the ops": {
    from: THREE,
    ops: [move(["l1"], "below", "l3"), move(["l3"], "above", "l2"), retype("l2", "enabling")],
    teams: {
      l1: [220, 276, 600, 96],
      l2: [40, 150, 120, 200],
      l3: [220, 150, 600, 96],
      p: [220, 426, 600, 110],
    },
    reads: "p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "team_p no longer serves team_l2, stacked over it before",
      "moved team_l3 above team_l1",
      "moved team_l1 below team_l3",
      "moved team_p up with the lanes",
      "placed team_l2 left of the stream-aligned teams",
    ],
  },
  "new lanes on both sides of one that leaves": {
    from: THREE,
    ops: [
      add("l5", { below: "team_l2" }),
      add("l4", { above: "team_l2" }),
      retype("l2", "enabling"),
    ],
    teams: {
      l2: [40, 150, 120, 200],
      l3: [220, 528, 600, 96],
      l4: [220, 276, 600, 96],
      l5: [220, 402, 600, 96],
      p: [220, 678, 600, 110],
    },
    reads: "p > l1 l3 l4 l5",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "team_p serves team_l4 and team_l5 too now, stacked over it",
      "team_p no longer serves team_l2, stacked over it before",
      "placed team_l4 below team_l1",
      "placed team_l5 below team_l4",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "placed team_l2 left of the stream-aligned teams",
    ],
  },
  "a lane above the gap leaves where a new one goes next to it": {
    from: drawn(
      { l0: [220, -36, 600, 96], l1: [220, 90, 600, 96], l2: LANES.l2, l3: LANES.l3, p: P },
      { p: SERVES },
    ),
    ops: [add("l4", { above: "team_l1" }), retype("l1", "enabling")],
    teams: { l1: [40, -36, 120, 200], l4: [220, 90, 600, 96] },
    reads: "p > l2 l3",
    lines: [
      "team team_l1: stream-aligned -> enabling",
      "placed team_l4 below team_l0",
      "placed team_l1 left of the stream-aligned teams",
    ],
  },
  "a lane leaves as the grouping around it goes": {
    from: AREA,
    ops: [remove("team_l9"), retype("l2", "enabling")],
    teams: { l2: [40, 150, 120, 200], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "team_p serves team_l1 too now, stacked over it",
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
      "placed team_l2 left of the stream-aligned teams",
    ],
  },
  "a platform becomes a lane as the lowest lane goes, and stays where it stands": {
    from: THREE,
    ops: [retype("p", "stream-aligned"), remove("team_l3")],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: [
      "team team_p: platform -> stream-aligned",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_p up with the lanes",
    ],
  },
  "the same with the remove first": {
    from: THREE,
    ops: [remove("team_l3"), retype("p", "stream-aligned")],
    teams: { p: [220, 426, 600, 110] },
    reads: "",
    lines: [
      "team team_p: platform -> stream-aligned",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_p up with the lanes",
    ],
  },
  "a grouping that becomes a lane stays around the others": {
    from: PLATFORM_AREA,
    ops: [retype("p9", "stream-aligned")],
    teams: {},
    reads: "p > l3 p9, l1 in p9, l2 in p9",
    lines: [
      "team team_p9: platform -> stream-aligned",
      "team_p serves team_p9 too now, stacked over it",
    ],
  },
  "a new lane with the id of a team that the platform served is one more": {
    from: ON_PLATFORM,
    ops: [remove("int_sp"), remove("team_s"), { ...add("s"), kind: "stream-aligned" }],
    teams: { p: [220, 678, 830, 110], s: [220, 528, 600, 96] },
    reads: "p > l1 l2 l3 s",
    lines: [
      "re-seated int_p on team_s, the lowest lane over team_p now",
      "team_p serves team_s too now, stacked over it",
      "placed team_s below team_l3",
      "moved team_p down with the lanes",
    ],
  },
});

refusalTests({
  "the reason is what is in the way where the lane goes, not that the platform serves it now": {
    from: drawn(
      { ...LANES, p: P, s: [880, 249, 170, 250] },
      { p: SERVES, s: ["collaboration", 850, 324] },
    ),
    ops: [retype("l3", "enabling"), use("p", "l3")],
    message:
      "op 1 (connect): no room for team_l3 over team_p: team_s is in the way; leave this connect out",
  },
  "a lane above the gap leaves no place there for one that the platform serves": {
    from: drawn(
      { l0: [220, -36, 600, 96], l1: [220, 90, 600, 96], l2: LANES.l2, l3: LANES.l3, p: P },
      { p: SERVES },
    ),
    ops: [move(["l2"], "above", "l1"), retype("l1", "enabling")],
    message:
      "op 0 (move): team_l0 lies above team_l1, where team_l2 would go; name another neighbour",
  },
  "two that are connected already: what to send, though the one of them would get another place": {
    from: PLATFORM_SIDE,
    ops: [retype("s", "stream-aligned"), help("s", "p")],
    message:
      'op 1 (connect): int_sp already connects team_p and team_s; send instead {"op":"set","id":"int_sp","set":{"mode":"facilitating"}}',
  },
  "a lane that has no place as a platform: the advice is not to end the service of the whole stack":
    {
      from: LOWER_COACHED,
      ops: [retype("l3", "platform")],
      message: "op 0 (retype): team_e and team_l3 do not face each other; leave this retype out",
    },
});
