/**
 * What a refusal on lanes names instead (src/engine/service-rules.ts, parted-pair.ts,
 * connects.ts, triangles.ts, moves.ts): a way that a batch can go, and that way works.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, help, move, remove, SIDES, THREE, use, work } from "./lane-batches.js";
import { drawn, LANES, P, SERVES } from "./lane-fixtures.js";

/** a set of the mode */
const set = (id: string, mode: string): Ops[number] => ({ op: "set", id, set: { mode } });
const retype = (id: string, kind: string): Ops[number] => ({ op: "retype", id, kind });

/** a platform drawn around another one */
const AROUND = drawn({ ...LANES, p: [220, 552, 600, 240], p2: [240, 640, 200, 110] });
/** the drawing, the ops, the end of the refusal, and the ops that do what it says */
const CASES: readonly (readonly [from: string, ops: Ops, way: string, then: Ops])[] = [
  [
    THREE,
    [retype("team_l3", "platform")],
    "a platform provides from below the team it serves, so set int_p to another mode first",
    [set("int_p", "collaboration"), retype("team_l3", "platform")],
  ],
  [
    SIDES,
    [move(["s"], "rightOf", "l3")],
    "the move would part int_s from team_l2 and team_s; remove int_s first",
    [remove("int_s"), move(["s"], "rightOf", "l3")],
  ],
  [
    drawn({ ...LANES, p: P }, { p: ["collaboration", 520, 525] }),
    [add("l4"), use("p", "l4")],
    "two teams have one interaction; remove int_p first",
    [remove("int_p"), add("l4"), use("p", "l1"), use("p", "l2"), use("p", "l3"), use("p", "l4")],
  ],
  [
    AROUND,
    [move(["p"], "rightOf", "l3")],
    "team_p is drawn around team_p2, and the move would leave it behind; name it in the move too",
    [move(["p", "p2"], "rightOf", "l3")],
  ],
  [
    THREE,
    [add("p2"), use("p2", "l3")],
    "a person makes team_p narrower in the Team Topology modeler, or team_p2 serves lanes of its own",
    [add("p2"), add("l4"), use("p2", "l4")],
  ],
  [
    drawn({ ...LANES, p: P }, { p: SERVES, x: ["collaboration", 850, 198] }),
    [add("s"), work("s", "l1")],
    "int_x already sits where int_s_l1 would sit between team_s and team_l1; remove int_x first",
    [remove("int_x"), add("s"), work("s", "l1")],
  ],
  [
    // the triangle reads as that of the platform inside
    drawn(
      {
        l1: [220, 194, 240, 96],
        l2: [220, 320, 240, 96],
        p: [220, 470, 240, 110],
        p2: [230, 480, 140, 40],
      },
      { p: ["x-as-a-service", 340, 443] },
    ),
    [work("l2", "p")],
    "int_p already sits where int_l2_p would sit between team_l2 and team_p; leave this connect out",
    [add("l3")],
  ],
  [
    drawn(LANES, { a: ["x-as-a-service", 520, 387] }),
    [move(["l3"], "above", "l2")],
    "would part int_a from team_l2 and team_l3; remove int_a first",
    [remove("int_a"), move(["l3"], "above", "l2")],
  ],
  [
    drawn(LANES, { a: ["x-as-a-service", 520, 261], b: ["x-as-a-service", 520, 387] }),
    [move(["l2"], "below", "l3")],
    "would part int_a from team_l1 and team_l2; remove int_a first",
    [remove("int_a"), remove("int_b"), move(["l2"], "below", "l3")],
  ],
  [
    drawn(
      { ...LANES, p: P, e: [880, 547, 120, 120] },
      { p: SERVES, e: ["facilitating", 850, 607] },
    ),
    [set("int_e", "x-as-a-service"), add("l4")],
    "int_e sits between team_p and team_e side by side, and an x-as-a-service needs its provider below the team it serves; leave this set out",
    [add("l4")],
  ],
  [
    drawn(
      { ...LANES, p: P, s: [435, 716, 170, 150] },
      { p: SERVES, s: ["collaboration", 520, 689] },
    ),
    [set("int_s", "x-as-a-service"), add("l4")],
    "a platform provides from below the team it serves; leave this set out",
    [add("l4")],
  ],
  [
    SIDES,
    [set("int_e1", "x-as-a-service"), help("e", "l3")],
    "leave this set out",
    [help("e", "l3")],
  ],
];

test("on lanes a refusal names a way that works", async () => {
  for (const [from, ops, way, then] of CASES) {
    const { message } = await TOPOLOGY.refusal(from, ops);
    assert.equal(message.slice(-way.length), way, message);
    await TOPOLOGY.apply(from, then);
  }
});

/** two columns over a platform that has two others inside it */
const COLUMNS = drawn(
  {
    l1: [240, 200, 240, 96],
    l2: [560, 200, 240, 96],
    p: [240, 350, 560, 200],
    p2: [260, 420, 170, 100],
    p3: [500, 420, 170, 100],
  },
  {
    a: ["collaboration", 465, 470],
    p1: ["collaboration", 330, 323],
    p2: ["x-as-a-service", 680, 323],
  },
);

test("in columns two teams inside another one are not said to move together", async () => {
  assert.equal(
    (await TOPOLOGY.refusal(COLUMNS, [move(["p3"], "leftOf", "p2")])).message,
    "op 0 (move): the move would part int_a from team_p2 and team_p3; remove int_a first",
  );
});

test("in columns what a set makes a service stays where it is", async () => {
  const { text } = await TOPOLOGY.apply(COLUMNS, [set("int_p1", "x-as-a-service")]);
  const [was, is] = [COLUMNS, text].map((t) =>
    parsed(t).interactions.find((i) => i.id === "int_p1"),
  );
  assert.deepEqual(is, { ...was, mode: "x-as-a-service" });
});
