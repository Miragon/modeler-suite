/**
 * The triangle of a stack and the notes at the lanes in a batch (src/engine/triangles.ts, stand-
 * in.ts, notes-on.ts, lane-batch.ts): where they go, what they take over, what the report says.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";
import { Topology } from "@miragon/team-topologies-schema-model";

import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batch, batchTests, IDLE, move, remove, THREE, use, work } from "./lane-batches.js";
import { drawn, L1, L2, LANES, P, SERVES, withNote } from "./lane-fixtures.js";

/** where the interactions and the notes stand afterwards, by the middle of an interaction */
const placesOf = async (from: string, ops: Ops): Promise<Record<string, readonly number[]>> => {
  const { interactions, annotations } = parsed((await batch(from, ops)).text);
  return Object.fromEntries([
    ...interactions.map(({ id, position: { x, y }, size }) => [
      id,
      [x + size.width / 2, y + size.height / 2],
    ]),
    ...annotations.map(({ id, position: { x, y } }) => [id, [x, y]]),
  ]);
};

test("a triangle that a person moved along the platform keeps that place on another lane", async () => {
  const aside = drawn({ ...LANES, p: P }, { p: ["x-as-a-service", 300, 525] });
  assert.deepEqual(await placesOf(aside, [add("l4")]), { int_p: [300, 651] });
  assert.deepEqual(await placesOf(aside, [remove("team_l3")]), { int_p: [300, 399] });
  // under a lane that is shorter there is none for it
  const short = drawn(
    { l1: [220, 150, 300, 96], l2: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    { p: ["x-as-a-service", 700, 399] },
  );
  assert.deepEqual(await placesOf(short, [remove("team_l2")]), { int_p: [370, 273] });
  assert.deepEqual((await batch(short, [remove("team_l2")])).lines, [
    "re-seated int_p on team_l1, the lowest lane over team_p now",
    "moved team_p up with the lanes",
  ]);
});

test("a note goes with the lane it stands level with, once, also where that is under another stack", async () => {
  const groups = drawn(
    {
      l1: L1,
      l2: L2,
      p1: [220, 426, 600, 110],
      l3: [220, 656, 600, 96],
      l4: [220, 782, 600, 96],
      p2: [220, 932, 600, 110],
    },
    { p1: ["x-as-a-service", 520, 399], p2: ["x-as-a-service", 520, 905] },
  );
  const { ann_n } = await placesOf(withNote(groups, [700, 680]), [add("l5"), use("p1", "l5")]);
  assert.deepEqual(ann_n, [700, 806]);
});

test("a note that comes to lie on a team goes right of it, beside its lane", async () => {
  const from = withNote(
    drawn({ ...LANES, p: P, s: [880, 390, 170, 100] }, { p: SERVES }),
    [900, 300],
  );
  const { ann_n } = await placesOf(from, [add("l4", { above: "team_l1" })]);
  assert.deepEqual(ann_n, [1090, 426]);
});

test("one triangle stands for the connects of a batch, with a label, the aliases and the notes of the others", async () => {
  const { report, text } = await TOPOLOGY.apply(withNote(IDLE, [900, 700]), [
    use("p", "l1", { set: { label: "API" }, as: "$first" }),
    use("p", "l3", { as: "$last" }),
    { op: "set", id: "ann_n", set: { on: "$first" } },
    add("e", { as: "$e" }),
  ]);
  assert.deepEqual(report.aliases, { $first: "int_p_l3", $last: "int_p_l3", $e: "team_e" });
  assert.deepEqual(
    [report.created, report.changed, report.notes],
    [
      [
        "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
        'enabling team team_e "E"',
      ],
      ["annotation ann_n: on int_p_l1", "annotation ann_n: on int_p_l3"],
      [
        'x-as-a-service interaction int_p_l3: label "API"',
        "team_p serves team_l1 through int_p_l3, the one triangle of its stack",
      ],
    ],
  );
  assert.deepEqual(
    parsed(text).annotations.map((note) => note.attachedTo),
    ["int_p_l3"],
  );
});

test("what names one of two triangles that the topology had names the other once that is the platform's only one", async () => {
  const from = drawn(
    { l1: L1, l2: L2, l3: [220, 402, 400, 96], p: P },
    { p: ["x-as-a-service", 420, 525], q: ["x-as-a-service", 720, 462, [88, 204]] },
  );
  const note = { op: "add", kind: "annotation", text: "N", on: "team_p", rightOf: "int_p" };
  const { lines } = await batch(from, [move(["l3"], "above", "l2"), note]);
  assert.equal(lines.at(-1), "placed ann_p right of int_q, further along where it was free");
});

test("what names a connect that a later one stands for names that one: a note on it, a hint, a move", async () => {
  const [first, last] = [use("p", "l1", { as: "$first" }), use("p", "l3")];
  const note = (more: object): Ops[number] => ({
    op: "add",
    kind: "annotation",
    text: "N",
    ...more,
  });
  const set = { op: "set", id: "ann_n", set: { on: "$first" } };
  // a note on it, on another one's triangle later, and next to it
  const cases: readonly (readonly [Ops, string])[] = [
    [[first, note({ on: "$first" }), last], " on int_p_l3"],
    [[first, note({ on: "team_l2", id: "ann_n" }), set, last], " on int_p_l3"],
    [[first, note({ on: "team_l2", below: "$first" }), last], " below int_p_l3"],
  ];
  for (const [ops, words] of cases) {
    const { created, changed, format } = (await TOPOLOGY.apply(IDLE, ops)).report;
    const lines = [...created, ...changed, ...(format ?? [])];
    assert.ok(
      lines.some((line) => line.includes("ann_") && line.includes(words)),
      lines.join("\n"),
    );
  }
  const { message } = await TOPOLOGY.refusal(IDLE, [
    first,
    { op: "move", ids: ["$first"], below: "team_l2" },
    last,
  ]);
  assert.equal(
    message,
    "op 1 (move): the move would part int_p_l3 from team_l3 and team_p; remove int_p_l3 first",
  );
});

test("a remove of the last lane under which a triangle sits is refused where an earlier op places next to that", async () => {
  const note = { op: "add", kind: "annotation", text: "Every day", on: "team_p", rightOf: "int_p" };
  const ops = [note, remove("team_l1", "team_l2", "team_l3")];
  const { code, message } = await TOPOLOGY.refusal(THREE, ops);
  assert.deepEqual(
    [code, message],
    [
      "usage",
      "op 1 (remove): op 0 (add) places next to int_p; name another neighbour there, or remove int_p in an op before it",
    ],
  );
});

/** the three lanes, their triangle with a label */
const labelled = (): string => {
  const doc = parsed(THREE);
  const interactions = doc.interactions.map((i) => ({ ...i, label: "API" }));
  return Topology.of({ ...doc, interactions }).text();
};

test("the triangle keeps its label, and says so where the connect has another one", async () => {
  const says = "team_p serves team_l2 through int_p, the one triangle of its stack";
  for (const [set, line] of [
    [{}, says],
    [{ set: { label: "Other" } }, `${says}; it keeps its label "API" (not "Other")`],
  ] as const) {
    const { report } = await TOPOLOGY.apply(labelled(), [use("p", "l2", set)]);
    assert.deepEqual([report.changed, report.notes], [[], [line]]);
  }
});

test("a label that the triangle has already is nothing to say", async () => {
  const from = labelled();
  const ops = [add("l4"), use("p", "l4", { set: { label: "API" } })];
  const { report } = await TOPOLOGY.apply(from, ops);
  assert.deepEqual(report.notes, [
    "team_p serves team_l4 through int_p, the one triangle of its stack",
  ]);
  const { changed } = (await TOPOLOGY.apply(THREE, ops)).report;
  assert.deepEqual(changed, [
    "re-seated int_p on team_l4, the lowest lane over team_p now",
    'x-as-a-service interaction int_p: label "API"',
  ]);
});

test("a connect that the triangle stands for has no line of its own, also where the batch removes another lane", async () => {
  const ops = [add("l4"), use("p", "l4"), remove("team_l1")];
  const { created, changed, removed } = (await TOPOLOGY.apply(THREE, ops)).report;
  assert.deepEqual(
    [created, changed, removed],
    [
      ['stream-aligned team team_l4 "L4"'],
      ["re-seated int_p on team_l4, the lowest lane over team_p now"],
      ['stream-aligned team team_l1 "team_l1"'],
    ],
  );
});

test("an interaction with the platform that an op makes a service becomes the triangle", async () => {
  const from = drawn({ ...LANES, p: P }, { p: ["facilitating", 520, 525] });
  const service = { op: "set", id: "int_p", set: { mode: "x-as-a-service" } };
  const { report } = await TOPOLOGY.apply(from, [add("l4"), use("p", "l4"), service]);
  assert.deepEqual(report.format, [
    "moved team_l3 down with the lanes",
    "placed team_l4 below team_l3",
    "moved team_p down with the lanes",
    "team_p serves team_l3 and team_l4 only; team_l1 and team_l2 stand above the gap, connect them too if the platform serves them",
    "re-seated int_p on team_l4 and team_p",
  ]);
});

test("a platform that no lane is left over has no triangle: the placement refuses the service", async () => {
  const from = drawn({ l1: L1, p: [220, 300, 600, 110] });
  const { message } = await TOPOLOGY.refusal(from, [move(["l1"], "leftOf", "p"), use("p", "l1")]);
  assert.equal(
    message,
    "op 1 (connect): an x-as-a-service needs its provider below the team it serves, and team_p and team_l1 sit " +
      "side by side; leave this connect out",
  );
});

test("the triangle goes with the last lane that was served, and the report says so", async () => {
  const { report } = await TOPOLOGY.apply(THREE, [remove("team_l1", "team_l2", "team_l3")]);
  assert.equal(report.removed.at(-1), "x-as-a-service interaction int_p, with team_l3");
});

test("a triangle whose lane is replaced under its id is another one's now", async () => {
  const { report } = await TOPOLOGY.apply(THREE, [
    remove("team_l3"),
    add("l3", { above: "team_l1" }),
  ]);
  assert.deepEqual(
    [report.changed, report.format],
    [
      ["re-seated int_p on team_l2, the lowest lane over team_p now"],
      [
        "placed team_l3 above team_l1",
        "moved team_l1 down with the lanes",
        "moved team_l2 down with the lanes",
      ],
    ],
  );
});

test("a triangle that lies on two platforms and so connects no pair goes down with them", async () => {
  const from = drawn(
    {
      l1: [337, 150, 240, 96],
      l2: [337, 276, 240, 112],
      p1: [337, 442, 200, 130],
      p2: [567, 442, 200, 110],
    },
    { p1: ["x-as-a-service", 437, 415], p2: ["x-as-a-service", 572, 415] },
  );
  const { report, text } = await TOPOLOGY.apply(from, [add("l3")]);
  const { position } = parsed(text).interactions.find(({ id }) => id === "int_p2")!;
  assert.deepEqual(position, { x: 528, y: 502 });
  assert.deepEqual(report.format, [
    "placed team_l3 below team_l2",
    "moved team_p1 down with the lanes",
    "moved team_p2 down with the lanes",
    "moved int_p2 with team_p1",
  ]);
  // one that lies on the lanes alone stays where they do
  const between = drawn(
    { ...LANES, p: P, s: [830, 200, 170, 150] },
    { p: SERVES, w: ["collaboration", 820, 261] },
  );
  const stays = await TOPOLOGY.apply(between, [add("l4")]);
  assert.deepEqual(stays.report.format, [
    "placed team_l4 below team_l3",
    "moved team_p down with the lanes",
  ]);
});

test("the triangle of the only lane goes with it, whatever names it", async () => {
  const from = drawn({ l1: L1, p: [220, 276, 600, 110] }, { p: ["x-as-a-service", 520, 261] });
  const ops = [{ op: "move", ids: ["int_p"], leftOf: "int_p" }, remove("team_l1")];
  const { report } = await TOPOLOGY.apply(from, ops);
  assert.deepEqual(report.removed, [
    'stream-aligned team team_l1 "team_l1"',
    "x-as-a-service interaction int_p, with team_l1",
  ]);
});

/** a second triangle of the platform goes past the lowest lane into the one above, which is longer */
const PAST = drawn(
  { l1: L1, l2: [220, 276, 1000, 96], l3: LANES.l3, p: [220, 552, 1000, 110] },
  { p: SERVES, q: ["x-as-a-service", 1000, 462, [88, 204]] },
);

batchTests({
  "another triangle of the platform stays on its lane": {
    from: PAST,
    ops: [work("l1", "l2")],
    teams: {},
    reads: "p > l1 l2 l3, l1 - l2",
    lines: [
      "collaboration interaction int_l1_l2: between team_l1 and team_l2",
      "seated int_l1_l2 on team_l1 and team_l2",
    ],
  },
  "it gets as high as the way past one lane more": {
    from: PAST,
    ops: [move(["l1"], "below", "l3")],
    teams: { l1: [220, 402, 600, 96], l2: [220, 150, 1000, 96], l3: [220, 276, 600, 96] },
    reads: "p > l1 l2 l3",
    lines: [
      "re-seated int_p on team_l1, the lowest lane over team_p now",
      "re-seated int_q on team_l2 and team_p, as high as the gap between them needs",
      "moved team_l2 up with the lanes",
      "moved team_l3 up with the lanes",
      "moved team_l1 below team_l3",
    ],
  },
  "once its lane is the lowest it is the one that is left": {
    from: PAST,
    ops: [remove("team_l3")],
    teams: { p: [220, 426, 1000, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_q on team_l2 and team_p, as high as the gap between them needs",
      "moved team_p up with the lanes",
    ],
  },
  "one drawn higher than its gap gets as high as that too": {
    from: drawn(
      { l1: L1, l2: [220, 276, 1000, 96], l3: LANES.l3, p: [220, 552, 1000, 110] },
      { p: SERVES, q: ["x-as-a-service", 1000, 467, [88, 230]] },
    ),
    ops: [add("l4", { above: "team_l3" })],
    teams: { l3: [220, 528, 600, 96], l4: [220, 402, 600, 96], p: [220, 678, 1000, 110] },
    reads: "p > l1 l2 l3 l4",
    lines: [
      "re-seated int_q on team_l2 and team_p, as high as the gap between them needs",
      "team_p serves team_l4 too now, stacked over it",
      "placed team_l4 below team_l2",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
  "one on a new lane that took the id of another has the height of its own gap": {
    from: drawn(
      { l1: L1, l2: [220, 291, 600, 96], p: [220, 441, 600, 110] },
      { p: ["x-as-a-service", 520, 414] },
    ),
    ops: [remove("team_l2"), add("l2")],
    teams: { l2: [220, 276, 600, 96], p: [220, 426, 600, 110] },
    reads: "p > l1 l2",
    lines: [
      "re-seated int_p on team_l2, the lowest lane over team_p now",
      "team_p serves team_l2 too now, stacked over it",
      "placed team_l2 below team_l1",
      "moved team_p up with the lanes",
      "re-seated int_p on team_l2 and team_p",
    ],
  },
  "it goes with its lane": {
    from: PAST,
    ops: [remove("team_l2")],
    teams: { l3: [220, 276, 600, 96], p: [220, 426, 1000, 110] },
    reads: "p > l1 l3",
    lines: [
      "moved team_l3 up with the lanes",
      "moved team_p up with the lanes",
      "moved int_p with team_l3 and team_p",
    ],
  },
});

batchTests({
  "what else a platform does with a lane does not get as high as the way past another one": {
    from: drawn({ ...LANES, p: P }, { p: ["collaboration", 520, 525] }),
    ops: [use("p", "l2"), add("l4")],
    teams: {
      l2: [220, 462, 600, 96],
      l3: [220, 776, 600, 96],
      l4: [220, 276, 600, 96],
      p: [220, 612, 600, 110],
    },
    reads: "p > l2, l3 - p",
    lines: [
      "x-as-a-service interaction int_p_l2: team_p provides to team_l2",
      "re-seated int_p on team_p and team_l3",
      "placed team_l4 below team_l1",
      "moved team_l2 down with the lanes",
      "moved team_p down with the lanes",
      "moved team_l3 below team_p",
      "team_p serves team_l2 only; team_l1 and team_l4 stand above the gap, connect them too if the platform serves them",
      "seated int_p_l2 on team_l2 and team_p",
    ],
  },
});

test("the triangle that has another one's place is removed, and the report says so", async () => {
  const { report, text } = await TOPOLOGY.apply(PAST, [remove("team_l3")]);
  assert.deepEqual(report.removed, [
    'stream-aligned team team_l3 "team_l3"',
    "x-as-a-service interaction int_p, as int_q connects team_l2 and team_p",
  ]);
  const heights = (of: string) => parsed(of).interactions.map(({ id, size }) => [id, size.height]);
  assert.deepEqual(heights(text), [["int_q", 78]]);
  // no lower than any other, where a person left the platform closer than that
  const closer = drawn(
    { l1: L1, l2: [220, 276, 1000, 96], l3: LANES.l3, p: [220, 543, 1000, 110] },
    { p: ["x-as-a-service", 520, 520.5], q: ["x-as-a-service", 1000, 457.5, [88, 195]] },
  );
  assert.deepEqual(heights((await TOPOLOGY.apply(closer, [remove("team_l3")])).text), [
    ["int_q", 78],
  ]);
});
