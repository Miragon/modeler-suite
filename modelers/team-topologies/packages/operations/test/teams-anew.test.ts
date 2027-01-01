/**
 * Teams that a batch gives another place (src/engine/teams-anew.ts): a lane that becomes another
 * team leaves its stack, which closes, a team beside the lanes that becomes one joins them, and one
 * there that worked with none comes to the lane it is to work with. Each takes its interactions along.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import {
  add,
  batch,
  batchTests,
  help,
  move,
  refusalTests,
  remove,
  retype,
  set,
  SIDES,
  THREE,
  use,
  work,
} from "./lane-batches.js";
import { drawn, LANES, noted, notesAt, P, SERVES, teamsAt } from "./lane-fixtures.js";

/** a subsystem that works with the second lane alone */
const ONE_SIDE = drawn(
  { ...LANES, p: P, s: [880, 249, 170, 150] },
  { p: SERVES, s: ["collaboration", 850, 324] },
);
/** the lowest lane, extended over a subsystem that serves it */
const UNDER = drawn(
  { ...LANES, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
  { p: SERVES, s: ["x-as-a-service", 965, 525] },
);
/** a subsystem right of the lowest lane, over the end of the platform that it runs on */
const ON_PLATFORM = drawn(
  { ...LANES, p: [220, 552, 830, 110], s: [880, 375, 170, 150] },
  { p: SERVES, sp: ["x-as-a-service", 965, 538], s: ["collaboration", 850, 450] },
);
/** a lane over the platform, and over that a business area whose lowest team is none */
const AREA = drawn(
  { l1: LANES.l1, e: LANES.l2, l3: LANES.l3, l9: [208, 138, 624, 246], p: P },
  { p: SERVES },
);
const UP = [
  "moved team_l3 up with the lanes",
  "moved team_p up with the lanes",
  "moved int_p with team_l3 and team_p",
];
const LESS = "team_p no longer serves team_l2, stacked over it before";

batchTests({
  "a lane between two becomes an enabling team": {
    from: THREE,
    ops: [retype("l2", "enabling")],
    teams: { l2: [40, 150, 120, 200], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      LESS,
      ...UP,
      "placed team_l2 left of the stream-aligned teams",
    ],
  },
  "the lowest lane becomes a platform, and the triangle under it goes on to the next": {
    from: THREE,
    ops: [retype("l3", "platform")],
    teams: { l3: [220, 590, 380, 130], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "team team_l3: stream-aligned -> platform",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_l3 below the stream-aligned teams, further down where it was free",
    ],
  },
  "two lanes worked together, and one of them stands beside the other now": {
    from: drawn({ ...LANES, p: P }, { p: SERVES, a: ["collaboration", 520, 261] }),
    ops: [retype("l2", "complicated-subsystem")],
    teams: { l2: [880, 123, 170, 150], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, l1 - l2",
    lines: [
      "team team_l2: stream-aligned -> complicated-subsystem",
      LESS,
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "placed team_l2 right of team_l1",
      "moved int_p with team_l3 and team_p",
      "seated int_a on team_l1 and team_l2",
    ],
  },
  "a lane goes beyond a team that has another lane, and one that has none goes along": {
    from: SIDES,
    ops: [retype("l2", "enabling")],
    teams: {
      e: [40, 138, 120, 120],
      l2: [-140, 138, 120, 120],
      l3: [220, 276, 600, 96],
      p: [220, 426, 600, 110],
      s: [-370, 123, 170, 150],
    },
    reads: "p > l1 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "re-seated int_e2 on team_l2 and team_e",
      "re-seated int_s on team_s and team_l2",
      LESS,
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "resized team_e to the teams it works with",
      "moved team_s left of team_l2",
      "placed team_l2 left of team_e",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "a lane goes beyond the only team that it works with": {
    from: ONE_SIDE,
    ops: [retype("l2", "enabling")],
    teams: { l2: [1110, 224, 120, 200], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3, l2 - s",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "re-seated int_s on team_s and team_l2",
      LESS,
      ...UP,
      "placed team_l2 right of team_s",
    ],
  },
  "a team that serves the lane from under its end goes below it": {
    from: UNDER,
    ops: [retype("l3", "enabling")],
    teams: { l3: [40, 150, 120, 200], p: [220, 426, 600, 110], s: [15, 404, 170, 150] },
    reads: "p > l1 l2, s > l3",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p no longer serves team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_s up with the lanes",
      "placed team_l3 left of the stream-aligned teams",
      "moved team_s below team_l3",
      "seated int_s on team_l3 and team_s",
    ],
  },
  "a new lane comes in where the batch has the lane work with another one": {
    from: THREE,
    ops: [retype("l2", "complicated-subsystem"), work("l2", "l1"), add("l4")],
    teams: { l2: [880, 123, 170, 150], l3: [220, 276, 600, 96], l4: [220, 402, 600, 96] },
    reads: "p > l1 l3 l4, l1 - l2",
    lines: [
      "collaboration interaction int_l2_l1: between team_l2 and team_l1",
      "team team_l2: stream-aligned -> complicated-subsystem",
      "re-seated int_p on team_l4, the lowest lane over team_p now",
      "team_p serves team_l4 too now, stacked over it",
      LESS,
      "moved team_l3 up with the lanes",
      "placed team_l4 below team_l3",
      "placed team_l2 right of team_l1",
      "seated int_l2_l1 on team_l1 and team_l2",
    ],
  },
  "all lanes become other teams, and the last one stays over the platform": {
    from: THREE,
    ops: [retype("l1", "enabling"), retype("l2", "enabling"), retype("l3", "enabling")],
    teams: { l1: [-140, 150, 120, 200], l2: [40, 150, 120, 200] },
    reads: "p > l3",
    lines: [
      "team team_l1: stream-aligned -> enabling",
      "team team_l2: stream-aligned -> enabling",
      "team team_l3: stream-aligned -> enabling",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "placed team_l2 left of the stream-aligned teams",
      "placed team_l1 left of the stream-aligned teams, further left where it was free",
    ],
  },
  "a lane that becomes another team goes at last": {
    from: THREE,
    ops: [retype("l2", "enabling"), remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: ["team team_l2: stream-aligned -> enabling", ...UP],
  },
  "a lane becomes one team and then another, which says how large it is": {
    from: THREE,
    ops: [retype("l2", "enabling"), retype("l2", "complicated-subsystem")],
    teams: { l2: [880, 186, 170, 150], l3: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l3",
    lines: [
      "team team_l2: stream-aligned -> enabling",
      "team team_l2: enabling -> complicated-subsystem",
      LESS,
      ...UP,
      "placed team_l2 right of the stream-aligned teams",
    ],
  },
  // the same whichever op comes first: each of these goes once all are read
  "the lane over the platform goes, and takes the triangle that a set makes another interaction": {
    from: THREE,
    ops: [retype("l3", "enabling"), set("int_p", "facilitating")],
    teams: { l3: [40, 421, 120, 120], p: [220, 426, 600, 110] },
    reads: "l3 ~ p (78)",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "facilitating interaction int_p: mode x-as-a-service -> facilitating",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "placed team_l3 left of team_p",
      "seated int_p on team_l3 and team_p",
    ],
  },
  "a lane and the team that helps it change places": {
    from: SIDES,
    ops: [retype("e", "stream-aligned"), retype("l2", "enabling")],
    teams: {
      e: [220, 276, 600, 96],
      l2: [40, 264, 120, 120],
      s: [-190, 249, 170, 150],
    },
    reads: "p > e l1 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team team_e: enabling -> stream-aligned",
      "team team_l2: stream-aligned -> enabling",
      "re-seated int_e2 on team_l2 and team_e",
      "re-seated int_s on team_s and team_l2",
      "re-seated int_e1 on team_l1 and team_e",
      "team_p serves team_e too now, stacked over it",
      "team_p no longer serves team_l2, stacked over it before",
      "placed team_e below team_l1",
      "placed team_l2 left of team_e",
      "moved team_s left of team_l2",
    ],
  },
  "a lane that the ops leave alone over its platform stays there": {
    from: THREE,
    ops: [retype("l3", "enabling"), remove("team_l1", "team_l2")],
    teams: {},
    reads: "p > l3",
    lines: ["team team_l3: stream-aligned -> enabling"],
  },
  "a lane stays over the platform where no other one would take its triangle": {
    from: AREA,
    ops: [retype("l3", "complicated-subsystem")],
    teams: {},
    reads: "p > l3, e in l9, l1 in l9",
    lines: [
      "team team_l3: stream-aligned -> complicated-subsystem",
      "team_p no longer serves team_l9, stacked over it before",
      "team_l3 stays in its stack, as there is no other place for all its interactions",
    ],
  },
  "one that is a lane again in the end goes nowhere": {
    from: THREE,
    ops: [retype("l2", "enabling"), retype("l2", "stream-aligned")],
    teams: {},
    reads: "p > l1 l2 l3",
    lines: ["team team_l2: stream-aligned -> enabling", "team team_l2: enabling -> stream-aligned"],
  },
  "an enabling team becomes a lane between the two that it works with": {
    from: SIDES,
    ops: [retype("e", "stream-aligned")],
    teams: {
      e: [220, 276, 600, 96],
      l2: [220, 402, 600, 96],
      l3: [220, 528, 600, 96],
      p: [220, 678, 600, 110],
      s: [880, 375, 170, 150],
    },
    reads: "p > e l1 l2 l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team team_e: enabling -> stream-aligned",
      "re-seated int_e1 on team_l1 and team_e",
      "team_p serves team_e too now, stacked over it",
      "placed team_e below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_s down with the lanes",
      "moved int_p with team_l3 and team_p",
      "moved int_s with team_l2 and team_s",
      "seated int_e2 on team_e and team_l2",
    ],
  },
  "a subsystem becomes a lane that the platform is to serve": {
    from: ONE_SIDE,
    ops: [retype("s", "stream-aligned"), use("p", "s")],
    teams: { l3: [220, 528, 600, 96], p: [220, 678, 600, 110], s: [220, 402, 600, 96] },
    reads: "p > l1 l2 l3 s, l2 - s",
    lines: [
      "team team_s: complicated-subsystem -> stream-aligned",
      "team_p serves team_s through int_p, the one triangle of its stack",
      "placed team_s below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
      "seated int_s on team_l2 and team_s",
    ],
  },
  "a subsystem on the platform becomes a lane, and one triangle stands for them all": {
    from: ON_PLATFORM,
    ops: [retype("s", "stream-aligned")],
    teams: { p: [220, 678, 830, 110], s: [220, 528, 600, 96] },
    reads: "p > l1 l2 l3 s, l3 - s",
    lines: [
      "team team_s: complicated-subsystem -> stream-aligned",
      "re-seated int_p on team_s, the lowest lane over team_p now",
      "team_p serves team_s through int_p, the one triangle of its stack",
      "placed team_s below team_l3",
      "moved team_p down with the lanes",
      "seated int_s on team_l3 and team_s",
    ],
  },
  "a subsystem on the platform becomes a lane, and is the only one that it serves": {
    from: ON_PLATFORM,
    ops: [remove("int_p"), retype("s", "stream-aligned")],
    teams: { p: [220, 738, 830, 110], s: [220, 588, 600, 96] },
    reads: "p > s, l3 - s (114)",
    lines: [
      "team team_s: complicated-subsystem -> stream-aligned",
      "team_p no longer serves team_l1, team_l2 and team_l3, stacked over it before",
      "placed team_s below team_l3",
      "moved team_p down with the lanes",
      "seated int_s on team_l3 and team_s",
      "seated int_sp on team_s and team_p",
    ],
  },
  // a platform cannot stand beside the two that it works with, so nothing moves
  "a lane stays in its stack where its interactions have no other place": {
    from: SIDES,
    ops: [retype("l2", "platform")],
    teams: {},
    reads: "p > l3, e ~ l1, e ~ l2, l2 - s",
    lines: [
      "team team_l2: stream-aligned -> platform",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "team_l2 stays in its stack, as there is no other place for all its interactions",
    ],
  },
  // the set names no provider: that is the lower one, which neither is beside the lanes
  "a lane stays in its stack where a set makes a service of an interaction that stood for none": {
    from: drawn({ ...LANES, p: P }, { p: SERVES, a: ["collaboration", 520, 261] }),
    ops: [retype("l2", "complicated-subsystem"), set("int_a", "x-as-a-service")],
    teams: {},
    reads: "p > l3, l2 > l1 (72)",
    lines: [
      "team team_l2: stream-aligned -> complicated-subsystem",
      "x-as-a-service interaction int_a: mode collaboration -> x-as-a-service",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "team_l2 stays in its stack, as there is no other place for all its interactions",
    ],
  },
  "a lane goes under the end of another while a team stays under the end of a third that it works with":
    {
      from: drawn(
        { ...LANES, l3: [220, 402, 830, 96], p: P, s: [880, 552, 170, 150] },
        {
          p: SERVES,
          a: ["x-as-a-service", 520, 258],
          b: ["facilitating", 520, 387],
          s: ["x-as-a-service", 965, 525],
        },
      ),
      ops: [retype("l2", "complicated-subsystem"), set("int_s", "collaboration")],
      teams: {
        l1: [220, 150, 1060, 96],
        l2: [1110, 300, 170, 150],
        l3: [220, 276, 830, 96],
        p: [220, 426, 600, 110],
        s: [880, 426, 170, 150],
      },
      reads: "p > l1 l3, l2 > l1, l2 ~ l3, l3 - s",
      lines: [
        "team team_l2: stream-aligned -> complicated-subsystem",
        "collaboration interaction int_s: mode x-as-a-service -> collaboration",
        "re-seated int_b on team_l3 and team_l2",
        "team_p no longer serves team_l2, stacked over it before",
        "moved team_l3 up with the lanes",
        "moved team_s up with the lanes",
        "moved team_p up with the lanes",
        "placed team_l2 under team_l1",
        "widened team_l1 over team_l2",
        "moved int_p with team_l3 and team_p",
        "seated int_a on team_l1 and team_l2",
        "seated int_s on team_l3 and team_s",
      ],
    },
  "a lane with a team in it stays in its stack": {
    from: drawn({ ...LANES, p: P, e: [230, 412, 100, 76] }, { p: SERVES }),
    ops: [retype("l3", "enabling")],
    teams: {},
    reads: "p > l3, e in l3",
    lines: [
      "team team_l3: stream-aligned -> enabling",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "team_l3 stays in its stack, as a team is drawn around it or in it",
    ],
  },
  "the only lane stays over its platform": {
    from: drawn({ l3: LANES.l3, p: P }, { p: SERVES }),
    ops: [retype("l3", "complicated-subsystem")],
    teams: {},
    reads: "p > l3",
    lines: ["team team_l3: stream-aligned -> complicated-subsystem"],
  },
});

test("the notes on a lane that becomes another team, and on what it works with, go along", async () => {
  const from = noted(ONE_SIDE, {
    lane: [[1110, 300, 160, 48], "team_l2"],
    seat: [[1110, 360, 160, 48], "int_s"],
    other: [[40, 426, 160, 48], "team_l3"],
  });
  const { text, lines } = await batch(from, [retype("l2", "enabling")]);
  assert.deepEqual(teamsAt(text)["l2"], [1110, 224, 120, 200]);
  assert.deepEqual(notesAt(text), { lane: [1270, 300], seat: [1176, 464], other: [40, 300] });
  assert.deepEqual(lines.slice(-4), [
    "moved ann_other with team_l3",
    "placed team_l2 right of team_s",
    "placed ann_lane right of team_l2",
    "placed ann_seat right of int_s, further down where it was free",
  ]);
});

test("the others stand as they do where the lane goes, whatever it becomes and wherever a move puts it", async () => {
  const gone = teamsAt((await batch(THREE, [remove("team_l2")])).text);
  for (const ops of [
    [retype("l2", "enabling")],
    [retype("l2", "complicated-subsystem")],
    [retype("l2", "enabling"), move(["l2"], "leftOf", "l1")],
    [move(["l2"], "rightOf", "l3"), retype("l2", "complicated-subsystem")],
  ]) {
    const { l2: _, ...others } = teamsAt((await TOPOLOGY.apply(THREE, ops)).text);
    assert.deepEqual(others, gone);
  }
});

/** an enabling team beyond the one that helps the first lane, as a lane goes there that becomes one */
const BEYOND = drawn(
  { ...LANES, p: P, e: [40, 138, 120, 120], e2: [-140, 138, 120, 120] },
  { p: SERVES, e1: ["facilitating", 190, 198], ee: ["facilitating", 10, 198] },
);
/** the same, with a team that works with the outer one alone */
const PAIR = drawn(
  { ...LANES, p: P, e: [40, 138, 120, 120], e2: [-140, 138, 120, 120], s: [-370, 123, 170, 150] },
  {
    p: SERVES,
    e1: ["facilitating", 190, 198],
    ee: ["facilitating", 10, 198],
    s: ["collaboration", -170, 198],
  },
);

batchTests({
  "the lowest lane becomes the platform of the others, as the one that it served goes": {
    from: drawn({ ...LANES, l4: [220, 552, 600, 110] }, { s: ["x-as-a-service", 520, 525] }),
    ops: [retype("l4", "platform"), remove("team_l3")],
    teams: { l4: [220, 426, 600, 110] },
    reads: "l4 > l1 l2",
    lines: [
      "team team_l4: stream-aligned -> platform",
      "re-seated int_s on team_l2, the lowest lane over team_l4 now",
      "team_l4 serves team_l1 and team_l2 too now, stacked over it",
      "moved team_l4 up with the lanes",
    ],
  },
  "a lane becomes the platform of the one above, and a further lane goes there with that": {
    from: drawn(
      {
        l1: LANES.l1,
        l2: LANES.l2,
        l3: [220, 432, 600, 96],
        p: [220, 582, 600, 110],
        l4: [-440, 589, 600, 96],
      },
      { s: ["x-as-a-service", 520, 402], p: ["x-as-a-service", 520, 555] },
    ),
    ops: [move(["l4", "l2"], "below", "p"), retype("l3", "platform")],
    teams: {
      l2: [-440, 805, 600, 96],
      l3: [-440, 1081, 600, 110],
      l4: [-440, 931, 600, 96],
      p: [220, 300, 600, 110],
    },
    reads: "l3 > l2 l4, p > l1",
    lines: [
      "team team_l3: stream-aligned -> platform",
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "re-seated int_s on team_l4 and team_l3",
      "team_l3 serves team_l4 too now, stacked over it",
      "team_p no longer serves team_l2 and team_l3, stacked over it before",
      "moved team_p up with the lanes",
      "moved team_l2 below team_p",
      "moved team_l4 below team_p",
      "placed team_l3 under team_l4",
    ],
  },
  "a team beside the lanes comes to the one that it is to help": {
    from: BEYOND,
    ops: [help("e2", "l2")],
    teams: { e2: [40, 264, 120, 120] },
    reads: "p > l1 l2 l3, e ~ e2, e ~ l1, e2 ~ l2",
    lines: [
      "facilitating interaction int_e2_l2: between team_e2 and team_l2",
      "re-seated int_ee on team_e and team_e2",
      "placed team_e2 left of team_l2",
      "seated int_e2_l2 on team_e2 and team_l2",
    ],
  },
  "one comes under the end of its lane, and the team that serves it goes along": {
    from: drawn(
      { l1: LANES.l1, e: [220, 300, 830, 110], s: [880, 123, 170, 150] },
      { i3: ["x-as-a-service", 965, 287] },
    ),
    ops: [use("s", "l1")],
    teams: { e: [550, 504, 830, 110], l1: [220, 150, 830, 96], s: [880, 300, 170, 150] },
    reads: "e > s, s > l1",
    lines: [
      "x-as-a-service interaction int_s_l1: team_s provides to team_l1",
      "placed team_s under team_l1",
      "widened team_l1 over team_s",
      "moved team_e right, out of the way of team_s",
      "moved team_e below team_s",
      "seated int_i3 on team_s and team_e",
      "seated int_s_l1 on team_l1 and team_s",
    ],
  },
});

refusalTests({
  "one that has no place there for all its interactions, which says what is in the way": {
    from: PAIR,
    ops: [help("e2", "l2")],
    message:
      "op 0 (connect): int_ee already sits where int_s would sit between team_s and team_e2; remove int_ee first",
  },
  "of two refusals the one of the later op, as the ops before it are fine": {
    from: drawn(
      { ...LANES, l4: [220, 528, 600, 96], p: [220, 678, 600, 110] },
      { p: ["x-as-a-service", 520, 651] },
    ),
    ops: [retype("l4", "platform"), retype("l3", "platform"), use("l4", "l1"), use("l3", "l2")],
    message:
      "op 3 (connect): team_l3 would serve team_l1 too, as a platform serves every lane of the stack over it; connect team_l3 to team_l1 too, or leave this connect out",
  },
});
