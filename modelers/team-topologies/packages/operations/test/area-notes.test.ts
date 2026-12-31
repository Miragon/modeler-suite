/**
 * The notes beside the lanes that name an area of them (src/engine/area-notes.ts): in a batch and
 * in redraw each stands from the top of its first lane to the bottom of its last one, right of
 * all teams. Which lanes those are: area-lanes.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batch, help, move, remove, use, work } from "./lane-batches.js";
import {
  AREA_NOTES,
  AREA_SERVES,
  AREA_TEAMS,
  AREAS,
  drawn,
  LANES,
  noted,
  type Rect,
  teamsAt,
} from "./lane-fixtures.js";

const [[A], [B]] = [AREA_NOTES.a, AREA_NOTES.b];

/** the notes of a text, by id without `ann_` */
const notesOf = (text: string): Record<string, Rect> =>
  Object.fromEntries(
    parsed(text).annotations.map(({ id, position: { x, y }, size: { width, height } }) => [
      id.slice(4),
      [x, y, width, height],
    ]),
  );
/** the notes that a batch leaves, and what it says of them */
const after = async (from: string, ops: Ops) => {
  const { text, lines } = await batch(from, ops);
  return { text, notes: notesOf(text), lines: lines.filter((line) => line.includes("ann_")) };
};
const GROWS = "resized ann_a to the lanes of its area";
const B_WITH = "moved ann_b with team_l3";

/** a batch by what it does to the areas: the ops, the notes that are others now, the lines about them */
const CASES: Readonly<Record<string, readonly [Ops, Record<string, Rect>, readonly string[]]>> = {
  "a team left of the lanes": [[add("e"), help("e", "l1")], {}, []],
  "a new lane below the last one is in no area": [[add("l5"), use("p", "l5")], {}, []],
  "one between two lanes of an area is in it": [
    [add("l5", { below: "team_l1" })],
    { a: [844, 150, 160, 348], b: [844, 558, 160, 222] },
    [GROWS, B_WITH],
  ],
  "one that a hint puts at the end of an area": [
    [add("l5", { below: "team_l2" })],
    { a: [844, 150, 160, 348], b: [844, 558, 160, 222] },
    [GROWS, B_WITH],
  ],
  "one that a hint puts at the start of the next": [
    [add("l5", { above: "team_l3" })],
    { b: [844, 432, 160, 348] },
    ["resized ann_b to the lanes of its area"],
  ],
  "a lane that goes leaves its area": [
    [remove("team_l2")],
    { a: [844, 150, 160, 96], b: [844, 306, 160, 222] },
    [GROWS, B_WITH],
  ],
  "an area whose lanes all go stays, with a line": [
    [remove("team_l1", "team_l2")],
    {},
    ["ann_a names an area without lanes now"],
  ],
  "a move takes a lane to another area": [
    [move(["l1"], "below", "l3")],
    { a: [844, 558, 160, 96], b: [844, 150, 160, 348] },
    ["resized ann_b to the lanes of its area", GROWS],
  ],
  "one below the last lane of another area too": [
    [move(["l1"], "below", "l4")],
    { a: [844, 528, 160, 96], b: [844, 150, 160, 348] },
    ["resized ann_b to the lanes of its area", GROWS],
  ],
  "a move of all lanes of an area takes the area": [
    [move(["l1", "l2"], "below", "l4")],
    { a: [844, 432, 160, 222], b: [844, 150, 160, 222] },
    [B_WITH, "moved ann_a with team_l1"],
  ],
  "both areas lose their lanes": [
    [remove("team_l1", "team_l2", "team_l3", "team_l4")],
    {},
    ["ann_a names an area without lanes now", "ann_b names an area without lanes now"],
  ],
  "a move below the platform takes all lanes out of the area": [
    [move(["l1", "l2"], "below", "p")],
    {},
    ["ann_a names an area without lanes now"],
  ],
  "one takes a lane out, and no line says it stands beside the area": [
    [move(["l3"], "below", "p")],
    { b: [844, 432, 160, 96] },
    ["resized ann_b to the lanes of its area"],
  ],
  "a move to where the lane stands": [[move(["l4"], "above", "p")], {}, []],
  "one that names a lane of the next area takes it there from where it stands": [
    [move(["l2"], "above", "l3")],
    { a: [844, 150, 160, 96], b: [844, 276, 160, 378] },
    [GROWS, "resized ann_b to the lanes of its area"],
  ],
  "a lane beside the stack is in no area": [[add("l5", { rightOf: "team_l1" })], {}, []],
  "an area that goes into another one, with a new lane at its end": [
    [move(["l1", "l2"], "below", "l3"), add("l5", { below: "team_l2" })],
    { a: [1028, 306, 160, 348], b: [844, 150, 160, 660] },
    [
      "ann_b also stands beside team_l1 and team_l2, which its area did not have",
      "resized ann_b to the lanes of its area",
      "resized ann_a to the lanes of its area, right out of the way of ann_b",
    ],
  ],
  "one that the batch puts on a lane is its area's no more": [
    [{ op: "set", id: "ann_a", set: { on: "team_l1" } }, add("l5", { below: "team_l1" })],
    { b: [844, 558, 160, 222] },
    ["annotation ann_a: on team_l1", B_WITH],
  ],
  "a team right of the lanes: both notes go right of it": [
    [add("s"), work("s", "l1")],
    { a: [1074, 150, 160, 222], b: [1074, 432, 160, 222] },
    ["moved ann_a right, out of the way of team_s", "moved ann_b right, with the end of the teams"],
  ],
};
for (const [name, [ops, notes, lines]] of Object.entries(CASES))
  test(`the notes of areas: ${name}`, async () => {
    const out = await after(AREAS, ops);
    assert.deepEqual(out.notes, { a: A, b: B, ...notes });
    assert.deepEqual(out.lines, lines);
  });

test("a note on a team names no area, however high it is: it keeps no lanes together", async () => {
  const lanesIn = async (...on: readonly [string?]): Promise<string> => {
    const from = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), { a: [A, ...on], b: [B] });
    const { l1, l2, l3, l4 } = teamsAt((await batch(from, [work("l1", "l4")])).text);
    return [l1, l2, l3, l4].map((lane) => lane![1]).join(" ");
  };
  assert.equal(await lanesIn(), "432 558 150 276");
  assert.equal(await lanesIn("team_p"), "150 528 402 276");
});

test("a batch and its undo leave the file as it was, the notes of areas included", async () => {
  const cases: readonly Ops[] = [
    [add("e"), help("e", "l1")],
    [add("s"), work("s", "l1")],
    [add("s"), work("s", "l4")],
    [add("l5", { below: "team_l1" })],
    [add("l5", { below: "team_l2" })],
    [add("l5", { above: "team_l3" })],
  ];
  const { text: before } = await batch(AREAS, []);
  for (const ops of cases) {
    const { text } = await batch(AREAS, ops);
    const undone = await batch(text, [remove(String(ops[0]!.id))]);
    assert.equal(undone.text, before, JSON.stringify(ops));
  }
});

test("lanes of two areas that are to work together go to the ends that face each other", async () => {
  const lanesAfter = async (ops: Ops): Promise<string> => {
    const { l1, l2, l3, l4 } = teamsAt((await after(AREAS, ops)).text);
    return [l1, l2, l3, l4].map((lane) => lane![1]).join(" ");
  };
  assert.equal(await lanesAfter([work("l1", "l3")]), "276 150 432 558");
  assert.equal(await lanesAfter([work("l1", "l4")]), "432 558 150 276", "the areas change places");
  assert.equal(await lanesAfter([work("l2", "l3")]), "150 276 432 558", "they do already");
});

test("a line names the lanes that no order keeps out of an area", async () => {
  const { notes, lines } = await after(AREAS, [work("l1", "l3"), work("l2", "l4")]);
  assert.deepEqual(notes, { a: [1028, 306, 160, 222], b: [844, 150, 160, 534] });
  assert.deepEqual(lines, [
    "ann_b also stands beside team_l1 and team_l2, which its area did not have",
    "resized ann_b to the lanes of its area",
    "moved ann_a right, out of the way of ann_b",
  ]);
});

test("an area of one lane: a line names the lane in another area, and its note keeps its place without it", async () => {
  const one = (y: number): string =>
    noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), { a: [[844, y, 160, 96]], b: [B] });
  const into = await after(one(150), [move(["l1"], "below", "l3")]);
  assert.deepEqual(into.notes, { a: [1028, 432, 160, 96], b: [844, 306, 160, 348] });
  assert.deepEqual(into.lines, [
    "ann_b also stands beside team_l1, which its area did not have",
    "resized ann_b to the lanes of its area",
    "moved ann_a right, out of the way of ann_b",
  ]);
  const without = await after(one(276), [remove("team_l2")]);
  assert.deepEqual(without.notes, { a: [844, 276, 160, 96], b: [1028, 306, 160, 222] });
  assert.deepEqual(without.lines, [
    "ann_a names an area without lanes now",
    "moved ann_b right, out of the way of ann_a",
  ]);
});

test("a lane that leaves the middle of an area, and a subsystem under the end of a lane, are not beside it", async () => {
  const all: Rect = [844, 150, 160, 504];
  const from = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), { a: [all] });
  const left = await after(from, [move(["l2"], "below", "p")]);
  assert.deepEqual(left.notes, { a: [844, 150, 160, 348] });
  assert.deepEqual(left.lines, ["resized ann_a to the lanes of its area"]);
  const under = drawn(
    { ...LANES, l1: [220, 150, 830, 96], s: [880, 300, 170, 150] },
    { s: ["x-as-a-service", 965, 273] },
  );
  const lanes: Rect = [1074, 150, 160, 348];
  const beside = await after(noted(under, { a: [lanes] }), [add("l4")]);
  assert.deepEqual(beside.notes, { a: lanes });
  assert.deepEqual(beside.lines, []);
  // a stream-aligned team beside the stack that ends lower than the area
  const more = drawn({ ...AREA_TEAMS, l9: [1200, 270, 300, 110] }, { p: AREA_SERVES });
  const next = await after(noted(more, AREA_NOTES), [add("l5", { below: "team_l4" })]);
  assert.deepEqual(next.notes, { a: A, b: [844, 432, 160, 348] });
  assert.deepEqual(next.lines, ["resized ann_b to the lanes of its area"]);
});

test("two areas that get lanes of each other are named one after the other", async () => {
  const from = noted(
    drawn(
      { ...LANES, l4: [220, 558, 600, 96], l5: [220, 684, 600, 96] },
      { w: ["collaboration", 520, 528] },
    ),
    { a: [[844, 150, 160, 348]], b: [[844, 558, 160, 222]] },
  );
  const { lines } = await after(from, [use("l2", "l4")]);
  assert.deepEqual(lines, [
    "ann_a also stands beside team_l4, which its area did not have",
    "ann_b also stands beside team_l2, which its area did not have",
    "resized ann_a to the lanes of its area",
    "resized ann_b to the lanes of its area, right out of the way of ann_a",
  ]);
});

test("a note of an area that lay on a team stays there, and one as near as a hand puts it stays too", async () => {
  const s: Rect = [880, 405, 170, 150];
  const on = noted(
    drawn({ ...AREA_TEAMS, s }, { p: AREA_SERVES, s: ["collaboration", 850, 480] }),
    { b: [[1000, 432, 160, 222]] },
  );
  const { notes } = await after(on, [add("l5", { below: "team_l3" })]);
  assert.deepEqual(notes, { b: [1000, 432, 160, 348] });
  // without the first lane the teams end 3 further left
  const teams = { ...AREA_TEAMS, l1: [223, 150, 600, 96] as Rect };
  const near = await after(noted(drawn(teams, { p: AREA_SERVES }), AREA_NOTES), [
    remove("team_l1"),
  ]);
  assert.deepEqual(near.notes, { a: [844, 276, 160, 96], b: B });
});

test("a note that has no room before the engine's bound stays, and a line says what lies on it", async () => {
  // the teams end 170 before the bound once the new one stands there
  const from = noted(drawn({ l1: [999000, 150, 600, 96] }), { a: [[999624, 150, 160, 96]] });
  const { notes, lines } = await after(from, [add("s"), work("s", "l1")]);
  assert.deepEqual(notes, { a: [999624, 150, 160, 96] });
  assert.deepEqual(lines, ["ann_a and team_s overlap now, which they did not before"]);
});

test("the notes of areas stand in hundredths", async () => {
  const teams = {
    l1: [220, 150.1, 600, 96.1],
    l2: [220, 276.3, 600, 96.1],
    l3: [220, 402.7, 600, 96.1],
  } as const;
  const from = noted(drawn(teams), { a: [[844, 148.2, 160, 226.3]], b: [[844, 402.8, 160, 96]] });
  const { notes } = await after(from, [add("l5", { below: "team_l1" })]);
  assert.deepEqual(notes, { a: [844, 148.2, 160, 352.2], b: [844, 528.7, 160, 96] });
});

test("what a person's hand was off stays in a batch and goes in a redraw", async () => {
  const from = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), {
    a: [[846, 147, 160, 226]],
    b: [[900, 433, 160, 220]],
  });
  const { notes } = await after(from, [add("l5", { below: "team_l1" })]);
  assert.deepEqual(notes, { a: [846, 147, 160, 352], b: [900, 559, 160, 220] });
  const apart = await after(from, [add("s"), work("s", "l1")]);
  assert.deepEqual(apart.notes, { a: [1076, 147, 160, 226], b: [900, 433, 160, 220] });
  // one further right goes no further than beside the teams
  const below = await after(from, [add("s"), work("s", "l4")]);
  assert.deepEqual(below.notes, { a: [846, 147, 160, 226], b: [1074, 433, 160, 220] });
  const { text, report } = await TOPOLOGY.layout(from, "redraw");
  assert.deepEqual(notesOf(text), { a: A, b: [900, 432, 160, 222] });
  assert.deepEqual(report.format, [
    "resized ann_a to the lanes of its area, left with the end of the teams",
    "resized ann_b to the lanes of its area",
  ]);
});

test("a redraw puts the note of an area beside lanes that take other places", async () => {
  // the platform serves the first area only, so the other one goes above it
  const from = noted(
    drawn(
      { ...AREA_TEAMS, p: [220, 402, 600, 110], l3: [220, 566, 600, 96], l4: [220, 692, 600, 96] },
      {
        p: ["x-as-a-service", 520, 387],
      },
    ),
    { a: [A], b: [[844, 566, 160, 222]] },
  );
  const { text } = await TOPOLOGY.layout(from, "redraw");
  const { l1, l3 } = teamsAt(text);
  assert.deepEqual([l1![1], l3![1]], [462, 150]);
  assert.deepEqual(notesOf(text), { a: [844, 462, 160, 222], b: A });
});

test("a redraw says what an area's note goes right of, and which lanes it has now that it had not", async () => {
  const near = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), { a: [[842, 147, 160, 226]] });
  const { report } = await TOPOLOGY.layout(near, "redraw");
  assert.deepEqual(report.format, [
    "resized ann_a to the lanes of its area, right with the end of the teams",
  ]);
  // over the platform and under it, where the redraw changes the places of the two
  const teams = {
    ...AREA_TEAMS,
    p: [220, 402, 600, 110],
    l3: [220, 566, 600, 96],
    l4: [220, 692, 600, 96],
  } as const;
  const across = noted(drawn(teams, { p: ["x-as-a-service", 520, 387] }), {
    a: [[844, 276, 160, 386]],
  });
  const drawnAnew = await TOPOLOGY.layout(across, "redraw");
  assert.deepEqual(notesOf(drawnAnew.text), { a: [844, 150, 160, 534] });
  assert.ok(
    drawnAnew.report.notes.includes(
      "ann_a also stands beside team_l4 and team_l1, which its area did not have",
    ),
  );
});

test("a redraw puts any other note off the notes of areas", async () => {
  const s: Rect = [1064, 120, 170, 150];
  const from = noted(drawn({ ...AREA_TEAMS, s }, { p: AREA_SERVES }), {
    ...AREA_NOTES,
    s: [[1274, 170, 200, 64], "team_s"],
  });
  const { text, report } = await TOPOLOGY.layout(from, "redraw");
  assert.deepEqual(notesOf(text), {
    a: [1074, 150, 160, 222],
    b: [1074, 432, 160, 222],
    s: [1090, 694, 200, 64],
  });
  assert.ok(report.format?.includes("moved ann_s down, off its overlap with ann_a"));
});
