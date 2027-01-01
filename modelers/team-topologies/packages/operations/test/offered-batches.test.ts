/**
 * What a refusal offers to send instead on lanes (src/engine/offered-batches.ts): never what is
 * refused in its turn, ends a service or takes a lane out of its stack.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, help, move, remove, retype, SIDES, THREE, use, work } from "./lane-batches.js";
import { drawn, LANES, P, SERVES, withFlow, withNote } from "./lane-fixtures.js";

const retyped = (id: string) => ({ op: "retype", id: `team_${id}`, kind: "enabling" });
const toWorkWith = { op: "set", id: "int_e1", set: { mode: "collaboration" } };
const toServe = { op: "set", id: "int_s", set: { mode: "x-as-a-service" } };
const besideL2 = { op: "move", ids: ["team_e"], rightOf: "team_l2" };
const besideL3 = { ...besideL2, rightOf: "team_l3" };
const besideL1 = { op: "move", ids: ["team_s"], rightOf: "team_l1" };
/** the triangle under the lanes lies on both platforms */
const LOOSE = drawn(
  { ...LANES, p1: [220, 552, 285, 110], p2: [535, 552, 285, 110], s: [880, 276, 170, 96] },
  { p1: ["x-as-a-service", 520, 525] },
);
/** a subsystem that works with the first lane from above it */
const ABOVE = drawn({ ...LANES, s: [435, -60, 170, 150] }, { s: ["collaboration", 520, 120] });
const belowL2 = { op: "move", ids: ["team_l5"], below: "team_l2" };
const belowL3 = { ...belowL2, below: "team_l3" };
/** a stack with a lane beside its platform, and others left, right and below */
const STACKS = drawn(
  {
    l1: LANES.l1,
    l2: LANES.l2,
    p: [220, 426, 600, 110],
    l5: [880, 433, 600, 96],
    l3: [1560, 310, 600, 96],
    p3: [1560, 460, 600, 110],
    l4: [-460, 320, 600, 96],
    p4: [-460, 470, 600, 110],
    l6: [220, 700, 600, 96],
    p6: [220, 850, 600, 110],
  },
  { p: ["x-as-a-service", 520, 399] },
);
/** a platform drawn inside the one that serves the lane, an enabling team beside them */
const INNER = drawn(
  { l1: LANES.l1, p: [220, 300, 600, 130], p2: [230, 310, 140, 40], e: [40, 305, 120, 120] },
  { p: ["x-as-a-service", 520, 273], e: ["facilitating", 190, 365] },
);
/** an enabling team at the first lane, which cannot help the third from there */
const FAR = [add("e", { leftOf: "team_l1" }), help("e", "l3")];

/** two stacks, each over a platform of its own, an enabling team beside the lower one */
const GROUPS = drawn(
  {
    l1: LANES.l1,
    l2: LANES.l2,
    p1: [220, 426, 600, 110],
    e: [40, 712, 120, 96],
    l3: [220, 712, 600, 96],
    l4: [220, 838, 600, 96],
    p2: [220, 988, 600, 110],
  },
  { p1: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 961] },
);
const toLowest = (...lanes: string[]): Ops[number] => move(lanes, "below", "l2");
/** a new platform hinted under a lane of one stack, for a new lane below the platform of another */
const APART = withFlow(
  drawn(
    { l1: LANES.l1, l2: LANES.l2, p: [220, 426, 600, 110], l3: [220, 712, 600, 96] },
    { p: ["x-as-a-service", 520, 399] },
  ),
  [220, 40, 600, 56],
);
const under = (platform: string, lane: string): Ops[number] => ({
  op: "move",
  ids: [`team_${platform}`],
  below: `team_${lane}`,
});
const overP = { op: "move", ids: ["team_l1"], above: "team_p" };
const again = (send: Ops[number]): string =>
  `send instead ${JSON.stringify(send)}, then this connect again`;

/** a batch, the op that its refusal offers and the words the refusal ends with */
type Case = readonly [
  name: string,
  from: string,
  ops: Ops,
  offer: Ops[number] | undefined,
  way: string,
];

/** two groups whose lower platform went, and the upper lanes in a grouping too */
const LATE_TEAMS = {
  l1: LANES.l1,
  l2: LANES.l2,
  p: [220, 426, 600, 110],
  l3: [220, 712, 600, 96],
  l4: [220, 838, 600, 96],
} as const;
const LATE = drawn(LATE_TEAMS, { p: ["x-as-a-service", 520, 399] });
const LATE_AREA = drawn(
  { l9: [200, 130, 640, 262], ...LATE_TEAMS },
  { p: ["x-as-a-service", 520, 399] },
);
/** a platform drawn around another one, a lane beside the stack over it */
const AROUND = drawn(
  { ...LANES, p: [220, 552, 600, 260], p2: [260, 702, 240, 90], l4: [880, 249, 600, 96] },
  { p: SERVES },
);

const LEAVE = "leave this connect out";
const INSTEAD = `send instead ${JSON.stringify(besideL3)}, then this connect again`;

const CASES: readonly Case[] = [
  [
    "a new team stands beside one new platform and runs on the other",
    drawn({ l1: LANES.l1, l2: LANES.l2 }),
    [add("p"), add("p2"), add("s"), work("s", "p"), use("p2", "s")],
    under("p2", "s"),
    again(under("p2", "s")),
  ],
  [
    "a lane goes to another platform, and its own stays",
    drawn(
      { l1: LANES.l1, p1: [220, 300, 600, 110], l3: [220, 530, 600, 96], p2: [220, 680, 600, 110] },
      { p1: ["x-as-a-service", 520, 273], p2: ["x-as-a-service", 520, 653] },
    ),
    [remove("int_p2"), use("p1", "l3")],
    { op: "move", ids: ["team_l3"], below: "team_l1" },
    again({ op: "move", ids: ["team_l3"], below: "team_l1" }),
  ],
  [
    "the pair works together in another way",
    SIDES,
    [work("e", "l1")],
    toWorkWith,
    `; send instead ${JSON.stringify(toWorkWith)}`,
  ],
  [
    "the batch goes on to a further offer",
    SIDES,
    [work("e", "l1"), work("e", "l2")],
    toWorkWith,
    `; send instead ${JSON.stringify(toWorkWith)}`,
  ],
  [
    "the team goes under its lane to serve it",
    SIDES,
    [use("s", "l2")],
    toServe,
    `; send instead ${JSON.stringify(toServe)}`,
  ],
  [
    "a lane would serve the team beside it",
    SIDES,
    [use("l2", "s")],
    undefined,
    "; it cannot become an x-as-a-service: team_l2 and team_s sit side by side, and an x-as-a-service needs " +
      "its provider below the team it serves; leave this connect out",
  ],
  [
    "the team would serve the lane below it",
    ABOVE,
    [use("s", "l1")],
    undefined,
    "; it cannot become an x-as-a-service from team_s to team_l1: team_s sits above team_l1, and the provider " +
      "sits below the team it serves; leave this connect out",
  ],
  [
    "a later op is refused with the offer too",
    SIDES,
    [work("e", "l1"), use("s", "p")],
    undefined,
    "int_e1 already connects team_e and team_l1; two teams have one interaction, and with its mode set instead " +
      "the batch is refused too; leave this connect out",
  ],
  ["a move before the connect", THREE, FAR, besideL3, INSTEAD],
  ["a later op is refused with the move too", THREE, [...FAR, use("e", "p")], undefined, LEAVE],
  [
    "a lane beside its platform goes below the lowest one over it, not one of another stack",
    STACKS,
    [use("p", "l5")],
    belowL2,
    `send instead ${JSON.stringify(belowL2)}, then this connect again`,
  ],
  [
    "it does so where another lane moves in the stack",
    drawn({ ...LANES, p: P, l5: [880, 559, 600, 96] }, { p: SERVES }),
    [move(["l3"], "above", "l2"), use("p", "l5")],
    belowL2,
    `send instead ${JSON.stringify(belowL2)}, then this connect again`,
  ],
  [
    "a new one beside a note goes below the lowest one, not below itself",
    withNote(
      drawn(
        { l1: LANES.l1, l2: LANES.l2, p: [220, 426, 600, 110] },
        { p: ["x-as-a-service", 520, 399] },
      ),
      [220, 255],
    ),
    [add("l5", { rightOf: "ann_n" }), use("p", "l5")],
    belowL2,
    `send instead ${JSON.stringify(belowL2)}, then this connect again`,
  ],
  [
    "a lane over the break of its stack goes beside none of the others",
    drawn({
      l1: LANES.l1,
      e: LANES.l2,
      l2: [220, 432, 600, 96],
      l3: [220, 558, 600, 96],
      p: [220, 708, 600, 110],
    }),
    [add("l4"), retyped("l1"), move(["l1"], "above", "l3")],
    undefined,
    "team_l2 lies above team_l3, where team_l1 would go; name another neighbour",
  ],
  [
    "it does so where the lane above the lowest one leaves",
    drawn({
      l1: LANES.l1,
      l2: LANES.l2,
      l3: [220, 462, 600, 96],
      p: [220, 612, 600, 110],
      l5: [220, 752, 600, 96],
    }),
    [use("p", "l5"), move(["l2"], "below", "p")],
    belowL3,
    `send instead ${JSON.stringify(belowL3)}, then this connect again`,
  ],
  [
    "it does not to be helped",
    INNER,
    [add("l2", { rightOf: "team_p" }), help("p2", "l2")],
    undefined,
    LEAVE,
  ],
  [
    "nor over a lane that is to serve it",
    drawn({ l1: LANES.l1, p: [220, 300, 600, 110] }, { p: ["x-as-a-service", 520, 273] }),
    [add("l2", { leftOf: "team_l1" }), use("p", "l2"), use("l1", "l2")],
    undefined,
    LEAVE,
  ],
  [
    "nor below a lane that becomes another team",
    THREE,
    [remove("int_p"), add("l4"), use("p", "l4"), retyped("l3")],
    undefined,
    `team_l3 lies between them; ${LEAVE}`,
  ],
  // the batch ends the service itself, or what is left of it goes on
  ["the triangle is removed", THREE, [remove("int_p"), ...FAR], besideL3, INSTEAD],
  [
    "the triangle is no service any more",
    THREE,
    [{ op: "set", id: "int_p", set: { mode: "facilitating" } }, ...FAR],
    besideL3,
    INSTEAD,
  ],
  ["the platform is removed", THREE, [remove("team_p"), ...FAR], besideL3, INSTEAD],
  [
    "the lowest lane is removed, and its triangle with it",
    THREE,
    [remove("team_l3"), add("e", { leftOf: "team_l1" }), help("e", "l2")],
    besideL2,
    `send instead ${JSON.stringify(besideL2)}, then this connect again`,
  ],
  [
    "the service to the lane that moves would end, as it becomes another type",
    THREE,
    [
      add("l4", { leftOf: "team_l3" }),
      work("l1", "l4"),
      { ...retyped("l1"), kind: "complicated-subsystem" },
    ],
    undefined,
    `team_l1 and team_l4 do not face each other; ${LEAVE}`,
  ],
  [
    "a triangle lies on three teams, and serves none",
    LOOSE,
    [move(["s"], "below", "l1")],
    besideL1,
    `send instead ${JSON.stringify(besideL1)}`,
  ],
  [
    "the move would take a lane out of its stack",
    SIDES,
    [retyped("l1"), move(["l1"], "leftOf", "l2")],
    undefined,
    "team_e lies left of team_l2, where team_l1 would go; name another neighbour",
  ],
  [
    "a lane drawn inside another team stays there, its platform moves",
    drawn({ l1: LANES.l1, p: [880, 210, 600, 110], s: [190, 120, 660, 156] }),
    [use("p", "l1")],
    under("p", "l1"),
    again(under("p", "l1")),
  ],
  [
    "a platform drawn inside another team stays there",
    drawn({
      l1: LANES.l1,
      p: [220, 696, 600, 110],
      p2: [220, 576, 600, 110],
      s: [190, 666, 660, 170],
    }),
    [use("p", "l1")],
    undefined,
    LEAVE,
  ],
  [
    "a lane that is the lowest over its platform does not move below itself",
    drawn({ l1: LANES.l1, e: [600, 400, 120, 90], p2: [540, 540, 280, 130] }),
    [add("l7", { below: "team_l1" }), use("p2", "l7")],
    undefined,
    LEAVE,
  ],
  [
    "a lane goes over a platform beside it before the platform goes under the lane",
    drawn({ l1: LANES.l1, p: [980, 210, 380, 110] }),
    [use("p", "l1")],
    overP,
    again(overP),
  ],
  [
    "a new platform under one lane is not to serve a new one above it",
    APART,
    [add("p3", { below: "team_l3" }), add("l5", { below: "team_p" }), use("p3", "l5")],
    belowL3,
    again(belowL3),
  ],
  [
    "a new platform right of a lane goes under the new one that a hint puts below the others",
    THREE,
    [
      add("l4", { below: "team_p" }),
      add("l5"),
      add("p2", { rightOf: "team_l2" }),
      use("p2", "l4"),
      use("p2", "l5"),
    ],
    under("p2", "l4"),
    again(under("p2", "l4")),
  ],
  [
    "the lanes of a platform that the batch removes go to the one that is to serve them, all with one move",
    GROUPS,
    [remove("team_p2"), use("p1", "l3"), use("p1", "l4")],
    toLowest("l3", "l4"),
    again(toLowest("l3", "l4")),
  ],
  [
    "one of them alone",
    GROUPS,
    [remove("team_p2"), use("p1", "l4")],
    toLowest("l4"),
    again(toLowest("l4")),
  ],
  [
    "but not from a platform that stays",
    GROUPS,
    [remove("team_e"), use("p1", "l3")],
    undefined,
    LEAVE,
  ],
  ["nor for what is no service", GROUPS, [remove("team_p2"), work("l1", "l4")], undefined, LEAVE],
  [
    "a team that becomes a lane goes next to the one it works with",
    SIDES,
    [retype("s", "stream-aligned"), use("p", "s")],
    { op: "move", ids: ["team_s"], below: "team_l2" },
    again({ op: "move", ids: ["team_s"], below: "team_l2" }),
  ],
  [
    "the lanes of a platform that went before go to another one",
    LATE,
    [use("p", "l3"), use("p", "l4")],
    toLowest("l3", "l4"),
    again(toLowest("l3", "l4")),
  ],
  [
    "below the lowest lane, which has a team in it",
    drawn(
      {
        l1: LANES.l1,
        l2: LANES.l2,
        e: [240, 290, 120, 60],
        p: [220, 426, 600, 110],
        l3: [220, 712, 600, 96],
      },
      { p: ["x-as-a-service", 520, 399] },
    ),
    [use("p", "l3")],
    under("l3", "l2"),
    again(under("l3", "l2")),
  ],
  [
    "below the lowest lane, not the grouping around it",
    LATE_AREA,
    [use("p", "l4")],
    toLowest("l4"),
    again(toLowest("l4")),
  ],
  [
    "a lane beside the stack goes into it where the platform cannot widen",
    AROUND,
    [use("p", "l4")],
    move(["l4"], "below", "l3"),
    again(move(["l4"], "below", "l3")),
  ],
  [
    "a platform beside the lowest lane goes below it, as that lane has no other stack to go to",
    drawn({ l1: LANES.l1, l2: LANES.l2, l4: [220, 426, 285, 110], p: [535, 426, 285, 110] }),
    [use("p", "l4")],
    under("p", "l4"),
    again(under("p", "l4")),
  ],
  [
    "a new platform for a lane that no other serves does not take it over the platform of others",
    drawn(
      {
        ...LANES,
        s: [220, 528, 600, 96],
        l4: [220, 654, 600, 96],
        p: [220, 804, 600, 110],
      },
      { p: ["x-as-a-service", 520, 777] },
    ),
    [add("p2"), use("p2", "l3")],
    undefined,
    `team_l4 lies between them; ${LEAVE}`,
  ],
];

for (const [name, from, ops, offer, way] of CASES)
  test(`the offer of a refusal: ${name}`, async () => {
    const { message, details } = await TOPOLOGY.refusal(from, ops);
    assert.deepEqual(details?.send, offer);
    assert.ok(message.endsWith(way), message);
  });
