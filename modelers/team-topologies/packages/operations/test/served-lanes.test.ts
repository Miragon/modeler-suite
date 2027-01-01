/**
 * Who a platform serves before and after a layout mode (src/engine/served-lanes.ts): the
 * lanes stacked over the one its triangle is on, which is where the teams stand. Redraw
 * refuses to change that, and so does tidy for a lane that would no longer be served; in
 * columns a note says so, and one of a batch says it too.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { ModelLayoutMode } from "@miragon/modeler-operations";
import type { Ops } from "@miragon/modeler-operations/conformance";

import { Topology } from "@miragon/team-topologies-schema-model";

import { PairEnds } from "../src/engine/ends.js";
import { LaneBatch } from "../src/engine/lane-batch.js";
import { BatchParts } from "../src/engine/parts.js";
import { ServedLanes } from "../src/engine/served-lanes.js";
import { parsed, TOPOLOGY } from "./engine-team-topology-fixtures.js";
import { add, batchTests, move, refusalTests, remove, retype, THREE, use } from "./lane-batches.js";
import { drawn, LANES, P, type Rect, servedIn, SERVES, teamsAt } from "./lane-fixtures.js";

const refusal = async (text: string, mode: ModelLayoutMode) => {
  const { code, message, details } = await TOPOLOGY.refusal(text, { kind: "layout", mode });
  return { code, message, details };
};

/** four lanes of 240 over the first of two platforms, on a fifth that both serve */
const upper = (y: number): Rect => [220, y, 240, 96];
const SHARED = drawn(
  {
    l1: upper(150),
    l2: upper(276),
    l3: upper(402),
    l4: upper(528),
    l5: [220, 654, 600, 96],
    p1: [220, 804, 270, 110],
    p2: [550, 804, 270, 110],
  },
  { p1: ["x-as-a-service", 355, 777], p2: ["x-as-a-service", 685, 777] },
);

test("redraw refuses where one width for all lanes would have a platform serve others than it does", async () => {
  // both stand past the end of the first lane, so none is the one under all
  const steps = drawn(
    {
      l0: [220, 24, 240, 96],
      ...Object.fromEntries([150, 276, 402, 528].map((y, i) => [`l${i + 1}`, [220, y, 400, 96]])),
      l5: [220, 654, 1000, 96],
      p1: [480, 804, 200, 110],
      p2: [740, 804, 270, 110],
    },
    { p1: ["x-as-a-service", 550, 777], p2: ["x-as-a-service", 875, 777] },
  );
  const byFirst = ["p1 > l1", "p1 > l2", "p1 > l3", "p1 > l4", "p1 > l5"];
  assert.deepEqual(servedIn(steps), [...byFirst, "p2 > l5"]);
  assert.deepEqual(await refusal(steps, "redraw"), {
    code: "pair-broken",
    message:
      "redraw would have team_p2 serve team_l1, team_l2, team_l3 and 1 more, which it does not; tidy keeps the drawing instead",
    details: { ids: ["team_p2", "team_l1", "team_l2", "team_l3"] },
  });
});

test("redraw answers where each platform serves the same lanes after it", async () => {
  const wide = drawn(
    {
      l1: [220, 150, 600, 96],
      l2: [231, 283, 580, 96],
      p1: [220, 432, 270, 110],
      p2: [550, 432, 270, 110],
    },
    { p1: ["x-as-a-service", 355, 405], p2: ["x-as-a-service", 685, 405] },
  );
  const { text } = await TOPOLOGY.layout(wide, "redraw");
  assert.deepEqual(servedIn(text), ["p1 > l1", "p1 > l2", "p2 > l1", "p2 > l2"]);
  assert.deepEqual(servedIn(text), servedIn(wide));
});

test("tidy refuses to take a lane out of the stack a platform serves", async () => {
  const text = drawn({ ...LANES, p: P, e: [300, 50, 500, 150] }, { p: SERVES });
  assert.deepEqual(servedIn(text), ["p > l1", "p > l2", "p > l3"]);
  assert.deepEqual(await refusal(text, "tidy"), {
    code: "pair-broken",
    message:
      "tidy: separating the teams would have team_p no longer serve team_l1; a person moves them apart in the Team Topology modeler",
    details: { ids: ["team_p", "team_l1"] },
  });
});

test("a refusal names the first platform by id, and the lanes by id, whatever the order of the file", async () => {
  // e lies on both upper lanes: off it, neither stands in the stack over the two platforms
  const text = drawn(
    {
      l1: [220, 150, 290, 96],
      l2: [530, 151, 290, 96],
      l3: LANES.l2,
      l4: LANES.l3,
      p1: [220, 552, 400, 110],
      p2: [680, 552, 200, 110],
      e: [230, 50, 580, 150],
    },
    { p1: ["x-as-a-service", 355, 525], p2: ["x-as-a-service", 685, 525] },
  );
  const doc = parsed(text);
  const reversed = JSON.stringify({ ...doc, nodes: doc.nodes.toReversed() });
  const { message, details } = await refusal(reversed, "tidy");
  assert.equal(
    message,
    "tidy: separating the teams would have team_p1 no longer serve team_l1 and team_l2; a person moves them apart in the Team Topology modeler",
  );
  assert.deepEqual(details, { ids: ["team_p1", "team_l1", "team_l2"] });
});

test("tidy says which lanes a platform serves again once a team is off them", async () => {
  // s was dragged onto the ends of l2 and l3, and lies in the gap between them
  const text = drawn({ ...LANES, p: P, s: [800, 300, 170, 150] }, { p: SERVES });
  assert.deepEqual(servedIn(text), ["p > l3"]);
  const out = await TOPOLOGY.layout(text, "tidy");
  assert.deepEqual(out.report.format, ["moved team_s right, off its overlap with team_l2"]);
  assert.deepEqual(out.report.notes, [
    "team_p serves team_l1 and team_l2 too now, stacked over it",
  ]);
  assert.deepEqual(teamsAt(out.text), { ...LANES, p: P, s: [880, 300, 170, 150] });
  assert.deepEqual(servedIn(out.text), ["p > l1", "p > l2", "p > l3"]);
});

/** two columns over a platform that serves both, and two rows of them */
const ROW = { l3: [0, 126, 240, 96], l4: [320, 126, 240, 96], p: [0, 276, 560, 110] } as const;
const EACH = { p3: ["x-as-a-service", 120, 249], p4: ["x-as-a-service", 440, 249] } as const;
const COLUMNS = drawn(ROW, EACH);
const ROWS = drawn({ l1: [0, 0, 240, 96], l2: [320, 0, 240, 96], ...ROW }, EACH);
/** the same, where one of the upper ones reaches past the lower one and has a triangle of its own */
const OWN = drawn(
  { l1: [0, 0, 240, 96], l2: [320, 0, 560, 96], ...ROW, p: [0, 276, 880, 110] },
  { ...EACH, p2: ["x-as-a-service", 760, 186, [88, 200]] },
);

test("in columns a batch says who is served as one stands over another, and who no longer is", async () => {
  const cases: readonly [string, Ops, readonly string[]][] = [
    [
      COLUMNS,
      [add("l1", { above: "team_l3" })],
      ["team_p serves team_l1 too now, stacked over it"],
    ],
    [COLUMNS, [add("l1", { rightOf: "team_l4" })], []],
    [
      drawn({ l1: [0, 0, 240, 96], ...ROW }, { p4: EACH.p4 }),
      [use("p", "l3")],
      ["team_p serves team_l1 too now, stacked over it"],
    ],
    [
      ROWS,
      [move(["l1"], "rightOf", "l4")],
      ["team_p no longer serves team_l1, stacked over it before"],
    ],
    [ROWS, [remove("int_p3")], ["team_p no longer serves team_l1, stacked over it before"]],
    [ROWS, [remove("team_l1")], []],
    [ROWS, [retype("l1", "enabling")], ["team_p no longer serves team_l1, stacked over it before"]],
    [
      ROWS,
      [retype("p", "enabling")],
      ["team_p no longer serves team_l1 and team_l2, stacked over it before"],
    ],
    [OWN, [remove("int_p2")], ["team_p still serves team_l2, stacked over it"]],
  ];
  for (const [from, ops, notes] of cases)
    assert.deepEqual((await TOPOLOGY.apply(from, ops)).report.notes, notes, JSON.stringify(ops));
});

test("in columns tidy and redraw say who is no longer served, and who is served again", async () => {
  // the rows of a two by two: p serves the upper ones too, through the lower ones
  const text = drawn(
    {
      l1: [0, 0, 240, 96],
      l2: [320, 0, 240, 96],
      l3: [0, 126, 240, 96],
      l4: [320, 126, 240, 96],
      p: [0, 276, 560, 110],
    },
    { p3: ["x-as-a-service", 120, 249], p4: ["x-as-a-service", 440, 249] },
  );
  assert.deepEqual(servedIn(text), ["p > l1", "p > l2", "p > l3", "p > l4"]);
  assert.equal((await TOPOLOGY.layout(text, "tidy")).unchanged, true);
  // s was dragged onto the ends of the right ones, and lies in the gap between them
  const { nodes, ...rest } = parsed(text);
  const [s] = parsed(drawn({ s: [550, 60, 170, 100] })).nodes;
  const dragged = Topology.of({ ...rest, nodes: [...nodes, s!] }).text();
  assert.deepEqual(servedIn(dragged), ["p > l1", "p > l3", "p > l4"]);
  const tidied = await TOPOLOGY.layout(dragged, "tidy");
  assert.deepEqual(tidied.report.format, ["moved team_s right, off its overlap with team_l2"]);
  assert.deepEqual(tidied.report.notes, ["team_p serves team_l2 too now, stacked over it"]);
  // one row of them: the upper ones stand over no other any more
  const redrawn = await TOPOLOGY.layout(text, "redraw");
  assert.deepEqual(servedIn(redrawn.text), ["p > l3", "p > l4"]);
  assert.deepEqual(redrawn.report.notes, [
    "team_p no longer serves team_l1 and team_l2, stacked over it before",
  ]);
  // crooked, as less than half of the one stands over the other; e lies on the upper one
  const crooked = drawn(
    {
      l1: [0, 0, 240, 96],
      l2: [150, 126, 240, 96],
      p: [150, 276, 240, 110],
      e: [-400, 0, 500, 120],
    },
    { p: ["x-as-a-service", 270, 249] },
  );
  assert.deepEqual(servedIn(crooked), ["p > l1", "p > l2"]);
  const apart = await TOPOLOGY.layout(crooked, "tidy");
  assert.deepEqual(apart.report.format, ["moved team_l1 up, off its overlap with team_e"]);
  assert.deepEqual(apart.report.notes, ["team_p no longer serves team_l1, stacked over it before"]);
});

test("redraw refuses several stacks as such, each over a platform of its own, not lanes over two platforms", async () => {
  const stacks = {
    l1: [220, 150, 600, 96],
    p2: [220, 300, 600, 110],
    l2: [220, 500, 600, 96],
    p1: [220, 650, 600, 110],
  } as const;
  const two = drawn(stacks, { a: ["x-as-a-service", 520, 273], b: ["x-as-a-service", 520, 623] });
  assert.deepEqual(await refusal(two, "redraw"), {
    code: "pair-broken",
    message:
      "redraw draws one stack of lanes, and this diagram has several, one over team_p1 and one over team_p2; tidy keeps the drawing instead",
    details: { ids: ["team_p1", "team_p2"] },
  });
  // columns stand over platforms of their own as a rule
  const columns = drawn(
    {
      l1: [220, 150, 240, 96],
      e: [520, 138, 120, 120],
      l2: [700, 150, 240, 96],
      p1: [220, 300, 240, 110],
      p2: [700, 300, 240, 110],
    },
    {
      p1: ["x-as-a-service", 340, 273],
      p2: ["x-as-a-service", 820, 273],
      e1: ["facilitating", 490, 198],
      e2: ["facilitating", 670, 198],
    },
  );
  const { message } = await refusal(columns, "redraw");
  assert.equal(
    message,
    "redraw cannot seat int_e1 on team_l1 and team_e in the columns it draws; so would int_e2; tidy keeps the drawing instead",
  );
});

test("the lanes of a platform are those over it, a subsystem that it serves is none", () => {
  const over = (text: string): ServedLanes => {
    const doc = parsed(text);
    return new ServedLanes(doc, new PairEnds(doc));
  };
  const shared = over(SHARED);
  assert.deepEqual([...shared.lanesOf("team_p2")], ["team_l5"]);
  assert.equal(shared.lanesOf("team_p1").size, 5);
  assert.equal(shared.lanesOf("team_l1").size, 0);
  assert.equal(shared.twoStacks(), undefined, "both serve l5");
  assert.equal(shared.areTogether("team_l1", "team_l2"), true, "over one of the two");
  assert.equal(shared.areTogether("team_l1", "team_p2"), false);
  const idle = over(
    drawn(
      { ...LANES, p1: P, s: [880, 300, 170, 198], p2: [880, 552, 270, 110] },
      { p1: SERVES, s: ["x-as-a-service", 965, 525] },
    ),
  );
  assert.equal(idle.lanesOf("team_p2").size, 0);
  assert.equal(idle.isServed("team_s"), false);
  assert.equal(idle.twoStacks(), undefined);
});

test("where the ops add and connect alone, a drawing that ends a service is refused", () => {
  const parts = new BatchParts(parsed(THREE));
  const lanes = new LaneBatch(parts);
  assert.deepEqual(lanes.check(true), []);
  parts.draft.elements.get("team_l1")!.shape.position.y -= 100;
  assert.throws(() => lanes.check(true), {
    code: "pair-broken",
    message:
      "the lanes that this batch asks for would have team_p no longer serve team_l1; no op ends that",
  });
  // one that takes something away says so in a line
  assert.deepEqual(lanes.check(false), ["team_p no longer serves team_l1, stacked over it before"]);
});

test("past the bound of the stack rule redraw answers as below it", async () => {
  const [lanes, platforms] = [300, 600];
  const teams: Record<string, Rect> = {};
  const services: Record<string, readonly ["x-as-a-service", number, number]> = {};
  const [width, bottom] = [platforms * 160, 150 + lanes * 126 - 30];
  for (let i = 0; i < lanes; i++) teams[`l${i}`] = [220, 150 + i * 126, width, 96];
  for (let k = 0; k < platforms; k++) {
    teams[`p${k}`] = [220 + k * 160, bottom + 54, 100, 110];
    services[`p${k}`] = ["x-as-a-service", 270 + k * 160, bottom + 27];
  }
  const text = drawn(teams, services);
  assert.ok(servedIn(text).length < lanes * platforms, "the rule names only a part of them");
  const { unchanged } = await TOPOLOGY.layout(text, "redraw");
  assert.equal(unchanged, true);
});

const HALVES: Readonly<Record<string, Rect>> = {
  ...LANES,
  p1: [220, 552, 285, 110],
  p2: [535, 552, 285, 110],
};
/** the first serves the three lanes, the second stands beside it */
const FIRST = drawn(HALVES, { p1: ["x-as-a-service", 360, 525] });

batchTests({
  "a lane above the break that goes below theirs is served by the one that an op names": {
    from: drawn(
      { ...HALVES, l0: [220, -36, 600, 96] },
      { p1: ["x-as-a-service", 360, 525], p2: ["x-as-a-service", 677, 525] },
    ),
    ops: [use("p1", "l0"), move(["l0"], "below", "l3")],
    teams: {
      l0: [220, 342, 600, 96],
      l1: [220, -36, 945, 96],
      l2: [220, 90, 945, 96],
      l3: [220, 216, 945, 96],
      p1: [220, 492, 285, 110],
      p2: [880, 366, 285, 110],
    },
    reads: "p1 > l0 l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "re-seated int_p1 on team_l0, the lowest lane over team_p1 now",
      "team_p1 serves team_l0 through int_p1, the one triangle of its stack",
      "widened team_l1 over team_p2",
      "widened team_l2 over team_p2",
      "widened team_l3 over team_p2",
      "moved team_l0 below team_l3",
      "moved team_p1 up with the lanes",
      "moved team_p2 under team_l3",
      "re-seated int_p2 on team_l3 and team_p2",
    ],
  },
  "a second platform comes to serve the lanes of the first": {
    from: FIRST,
    ops: [use("p2", "l1"), use("p2", "l2"), use("p2", "l3")],
    teams: {},
    reads: "p1 > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "x-as-a-service interaction int_p2_l3: team_p2 provides to team_l3",
      "team_p2 serves team_l1 and team_l2 through int_p2_l3, the one triangle of its stack",
      "seated int_p2_l3 on team_l3 and team_p2",
    ],
  },
  "a lane that goes among those of two platforms is served by both, though an op names one": {
    from: drawn(
      { ...HALVES, l1: [220, 90, 600, 96] },
      { p1: ["x-as-a-service", 360, 525], p2: ["x-as-a-service", 677, 525] },
    ),
    ops: [use("p1", "l2"), move(["l1"], "below", "l2")],
    teams: {
      l1: [220, 216, 600, 96],
      l2: [220, 90, 600, 96],
      l3: [220, 342, 600, 96],
      p1: [220, 492, 285, 110],
      p2: [535, 492, 285, 110],
    },
    reads: "p1 > l1 l2 l3, p2 > l1 l2 l3",
    lines: [
      "team_p1 serves team_l2 through int_p1, the one triangle of its stack",
      "team_p1 serves team_l1 too now, stacked over it",
      "team_p2 serves team_l1 too now, stacked over it",
      "moved team_l2 up with the lanes",
      "moved team_l1 below team_l2",
      "moved team_l3 up with the lanes",
      "moved team_p1 up with the lanes",
      "moved team_p2 up with the lanes",
      "moved int_p1 with team_l3 and team_p1",
      "moved int_p2 with team_l3 and team_p2",
    ],
  },
  "a lane that a platform serves alone stands below the others, whatever a move says": {
    from: THREE,
    ops: [remove("int_p"), move(["l3"], "above", "l2"), use("p", "l3")],
    teams: { l3: [220, 462, 600, 96], p: [220, 612, 600, 110] },
    reads: "p > l3",
    lines: [
      "x-as-a-service interaction int_p_l3: team_p provides to team_l3",
      "team_p no longer serves team_l1 and team_l2, stacked over it before",
      "moved team_l3 down with the lanes",
      "moved team_p down with the lanes",
      "seated int_p_l3 on team_l3 and team_p",
    ],
  },
});

/** the lowest lane is extended over a further platform that serves it alone */
const FURTHER = drawn(
  { ...LANES, l3: [220, 402, 860, 96], p: P, p2: [880, 552, 200, 110] },
  { p: SERVES, p2: ["x-as-a-service", 980, 525] },
);

refusalTests({
  "a platform would serve another lane through two connects, which both bring it some": {
    from: drawn(
      { ...LANES, l4: [220, 528, 600, 96], l5: [220, 654, 600, 96], p: [220, 804, 600, 110] },
      { p: ["x-as-a-service", 520, 777] },
    ),
    ops: [
      ...[retype("l5", "platform"), retype("l4", "platform")],
      ...[use("l5", "l1"), use("l4", "l2"), use("l4", "l3")],
    ],
    message:
      "op 3 (connect): team_l4 would serve team_l1 too, as a platform serves every lane of the stack over it; connect team_l4 to team_l1 too, or leave the connects of team_l4 out",
  },
  "a connect that says again whom the platform serves is not named": {
    from: FURTHER,
    ops: [use("p2", "l3"), add("p3"), use("p3", "l2")],
    message:
      "team_p2 would serve team_l2 too, as a platform serves every lane of the stack over it; connect team_p2 to team_l2 too",
  },
});
