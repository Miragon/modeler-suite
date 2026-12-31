/**
 * The flow of change over the teams (src/engine/flow-spans.ts, flow-span.ts): which arrow
 * counts as one that reaches over all of them, that it still does after a batch and tidy,
 * only grows and covers nothing it did not, what a new one gets as its place, what becomes
 * of the notes on it, and that redraw draws every one exactly over the teams.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { type EngineOutput, isEngineRefusal } from "@miragon/modeler-operations";
import type { Ops } from "@miragon/modeler-operations/conformance";
import { type TeamType, Topology } from "@miragon/team-topologies-schema-model";

import {
  boxes,
  EVERY_OP_WALK,
  parsed,
  rectOf,
  TOPOLOGY,
  topology,
  walkBatches,
} from "./engine-team-topology-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

type Rect = readonly [x: number, y: number, width: number, height: number];
type Team = readonly [id: string, type: TeamType, ...Rect];
type Note = readonly [id: string, x: number, y: number, on?: string];

/** a topology of teams with arrows and notes (200 by 64) */
function drawn(
  teams: readonly Team[],
  flows: Readonly<Record<string, Rect>>,
  notes: readonly Note[] = [],
): string {
  const doc = parsed(
    topology(teams.map(([id, type, x, y, width, height]) => ({ id, type, x, y, width, height }))),
  );
  return Topology.of({
    ...doc,
    flows: Object.entries(flows).map(([id, [x, y, width, height]]) => ({
      id,
      label: id,
      position: { x, y },
      size: { width, height },
    })),
    annotations: notes.map(([id, x, y, on]) => ({
      id,
      text: id,
      position: { x, y },
      size: { width: 200, height: 64 },
      ...(on === undefined ? {} : { attachedTo: on }),
    })),
  }).text();
}

const at = (text: string, id: string): Rect => {
  const { x, y, width, height } = boxes(text).find((b) => b.id === id)!;
  return [x, y, width, height];
};

const apply = (text: string, ops: Ops): Promise<EngineOutput> => TOPOLOGY.apply(text, ops);

/** the format lines that name a flow or a note */
const lines = ({ report }: EngineOutput): string[] =>
  (report.format ?? []).filter((line) => /flow_|ann_/.test(line));

/** two columns from 0 to 560, 202 to 298 */
const COLUMNS: readonly Team[] = [
  ["team_a", "stream-aligned", 0, 202, 240, 96],
  ["team_b", "stream-aligned", 320, 202, 240, 96],
];
/** a third column, to 880 */
const THIRD: Ops = [{ op: "add", kind: "stream-aligned", name: "C" }];

test("an arrow that starts and ends at most 40 inside the outermost teams reaches over them all, and grows to the new end", async () => {
  const cases: readonly (readonly [string, Rect, Rect])[] = [
    ["over exactly the teams", [0, 60, 560, 56], [0, 60, 880, 56]],
    ["40 short at both ends", [40, 60, 480, 56], [40, 60, 840, 56]],
    ["longer than the teams", [-50, 60, 700, 56], [-50, 60, 930, 56]],
    ["below the teams", [0, 420, 560, 56], [0, 420, 880, 56]],
    ["with decimals", [0.25, 60, 559.5, 56], [0.25, 60, 879.75, 56]],
  ];
  for (const [name, was, is] of cases) {
    const out = await apply(drawn(COLUMNS, { flow_a: was }), THIRD);
    assert.deepEqual(at(out.text, "flow_a"), is, name);
    assert.deepEqual(out.report.format, [
      "placed team_c as the next column",
      "widened flow_a over all teams",
    ]);
  }
  for (const [name, was] of [
    ["41 short at its end", [0, 60, 519, 56]],
    ["41 short at its start", [41, 60, 519, 56]],
    ["over the first column alone", [0, 60, 240, 56]],
    ["longer than the new end already", [0, 60, 900, 56]],
    ["to the new end already, 879.9999999999999 as a sum", [-199.87, 60, 1079.87, 56]],
  ] as const) {
    const out = await apply(drawn(COLUMNS, { flow_a: was }), THIRD);
    assert.deepEqual(at(out.text, "flow_a"), was, name);
    assert.deepEqual(out.report.format, ["placed team_c as the next column"], name);
  }
});

test("an arrow over the stream-aligned teams alone grows with those, not with a team beside them", async () => {
  const text = drawn([...COLUMNS, ["team_e", "enabling", -180, 150, 120, 200]], {
    flow_a: [0, 60, 560, 56],
  });
  const column = await apply(text, THIRD);
  assert.deepEqual(at(column.text, "flow_a"), [0, 60, 880, 56]);
  assert.deepEqual(lines(column), ["widened flow_a over all stream-aligned teams"]);
  const beside = await apply(text, [{ op: "add", kind: "complicated-subsystem", name: "S" }]);
  assert.deepEqual(at(beside.text, "flow_a"), [0, 60, 560, 56]);
});

test("of several arrows each is held to the teams by itself", async () => {
  const out = await apply(
    drawn(COLUMNS, {
      flow_a: [0, 60, 560, 56],
      flow_b: [0, -50, 240, 56],
      flow_c: [0, 700, 560, 56],
    }),
    THIRD,
  );
  assert.deepEqual(at(out.text, "flow_a"), [0, 60, 880, 56]);
  assert.deepEqual(at(out.text, "flow_b"), [0, -50, 240, 56], "the short one stays");
  assert.deepEqual(at(out.text, "flow_c"), [0, 700, 880, 56]);
});

test("an arrow never gets shorter: a team that goes or moves in leaves it as it is", async () => {
  const text = drawn([...COLUMNS, ["team_s", "complicated-subsystem", 700, 175, 170, 150]], {
    flow_a: [0, 60, 870, 56],
  });
  for (const op of [
    { op: "remove", ids: ["team_s"] },
    { op: "move", ids: ["team_s"], below: "team_a" },
  ])
    assert.deepEqual(at((await apply(text, [op])).text, "flow_a"), [0, 60, 870, 56], op.op);
});

test("an arrow grows with a move, a push and a team left of the others", async () => {
  const text = drawn([...COLUMNS, ["team_s", "complicated-subsystem", 620, 175, 170, 150]], {
    flow_a: [0, 60, 790, 56],
  });
  const pushed = await apply(text, THIRD);
  assert.deepEqual(pushed.report.format, [
    "placed team_c as the next column",
    "pushed team_s right of team_c",
    "widened flow_a over all teams",
  ]);
  assert.deepEqual(at(pushed.text, "flow_a"), [0, 60, 920 + 170, 56]);
  const moved = await apply(text, [{ op: "move", ids: ["team_s"], leftOf: "team_a" }]);
  assert.deepEqual(at(moved.text, "flow_a"), [-230, 60, 230 + 790, 56]);
});

test("a longer arrow covers nothing it did not cover: it goes on away from the teams", async () => {
  // a note where the arrow would end, above the teams and below them
  const above = await apply(
    drawn(COLUMNS, { flow_a: [0, 60, 560, 56] }, [["ann_q", 620, 70]]),
    THIRD,
  );
  assert.deepEqual(at(above.text, "flow_a"), [0, 70 - 54 - 56, 880, 56]);
  assert.deepEqual(lines(above), ["widened flow_a over all teams, further up where it was free"]);
  const below = await apply(
    drawn(COLUMNS, { flow_a: [0, 420, 560, 56] }, [["ann_q", 620, 400]]),
    THIRD,
  );
  assert.deepEqual(at(below.text, "flow_a"), [0, 464 + 54, 880, 56]);
  // the arrow of the lower of two groups has teams on both sides: it stays over its own
  const second = [...COLUMNS, ["team_p", "platform", 0, 600, 560, 110]] as const;
  const between = await apply(
    drawn(second, { flow_a: [0, 420, 560, 56] }, [["ann_q", 620, 400]]),
    THIRD,
  );
  assert.deepEqual(at(between.text, "flow_a"), [0, 420, 560, 56]);
  assert.deepEqual(lines(between), [
    "flow_a does not reach over all teams now: ann_q lies in its way",
  ]);
  // what it lies on already is not in its way
  const on = await apply(drawn(COLUMNS, { flow_a: [0, 60, 560, 56] }, [["ann_q", 500, 70]]), THIRD);
  assert.deepEqual(at(on.text, "flow_a"), [0, 60, 880, 56]);
});

test("a longer arrow stays level with what it only meets, and goes past what it met with its end, at every hundredth of the canvas", async () => {
  // which way the arrow goes, and whether the note goes with its end
  const beside = async (note: Note): Promise<string[]> => {
    const text = drawn(COLUMNS, { flow_a: [0, 60, 560.7, 56.7] }, [note]);
    return answersEverywhere(text, async (moved) => {
      const { text: grown } = await apply(moved, THIRD);
      const isLevel = at(moved, "flow_a")[1] === at(grown, "flow_a")[1];
      const isCarried = at(moved, note[0])[0] !== at(grown, note[0])[0];
      return `${isLevel ? "level" : "up"}, the note ${isCarried ? "goes" : "stays"}`;
    });
  };
  assert.deepEqual(await beside(["ann_below", 600, 116.7]), ["level, the note stays"]);
  assert.deepEqual(await beside(["ann_end", 560.7, 60]), ["up, the note stays"]);
  assert.deepEqual(await beside(["ann_own", 560.7, 60, "flow_a"]), ["level, the note goes"]);
});

test("at the engine's bound there is no way on: the arrow keeps its length, its note goes with its end onto what lies there", async () => {
  const low: readonly Team[] = COLUMNS.map(([id, type, x, , w, h]) => [id, type, x, 999_600, w, h]);
  const flows = { flow_a: [0, 999_880, 560, 56] } as const;
  const kept = await apply(drawn(low, flows, [["ann_q", 620, 999_876]]), THIRD);
  assert.deepEqual(at(kept.text, "flow_a"), [0, 999_880, 560, 56]);
  assert.deepEqual(lines(kept), [
    "flow_a does not reach over all teams now: ann_q lies in its way",
  ]);
  const grown = await apply(
    drawn(low, flows, [
      ["ann_end", 600, 999_876, "flow_a"],
      ["ann_q", 930, 999_870],
    ]),
    THIRD,
  );
  assert.deepEqual(at(grown.text, "flow_a"), [0, 999_880, 880, 56]);
  assert.deepEqual(at(grown.text, "ann_end"), [920, 999_876, 200, 64]);
});

test("an arrow over the stream-aligned teams, by the types the file has, goes over a team that becomes one, also in a batch that only retypes", async () => {
  const text = drawn([...COLUMNS, ["team_s", "complicated-subsystem", 620, 175, 170, 150]], {
    flow_a: [0, 60, 560, 56],
  });
  const retype = { op: "retype", id: "team_s", kind: "stream-aligned" } as const;
  const alone = await apply(text, [retype]);
  assert.deepEqual(at(alone.text, "flow_a"), [0, 60, 790, 56]);
  assert.deepEqual(alone.report.format, ["widened flow_a over all stream-aligned teams"]);
  const added = await apply(text, [retype, ...THIRD]);
  const [x, , width] = at(added.text, "team_s");
  assert.ok(x > at(added.text, "team_c")[0], "the new column pushed it aside");
  assert.deepEqual(at(added.text, "flow_a"), [0, 60, x + width, 56]);
});

test("an arrow drawn behind the teams grows behind them and what is on them, not over a note", async () => {
  // it ends before the interaction starts
  const behind = { flow_a: [0, 222, 530, 56] } as const;
  const joined = [
    { ...THIRD[0], id: "team_c" },
    { op: "connect", mode: "collaboration", between: ["team_b", "team_c"] },
  ];
  const out = await apply(drawn(COLUMNS, behind), joined);
  assert.deepEqual(at(out.text, "flow_a"), [0, 222, 880, 56]);
  // the arrow ends 2 below the top of the teams
  const note = await apply(
    drawn(COLUMNS, { flow_a: [0, 148, 560, 56] }, [["ann_q", 640, 130]]),
    THIRD,
  );
  assert.deepEqual(at(note.text, "flow_a"), [0, 130 - 54 - 56, 880, 56]);
});

test("a note on the arrow that it would grow over goes with that end, every other one stays", async () => {
  const flow = { flow_a: [0, 60, 560, 56] } as const;
  const text = drawn(COLUMNS, flow, [
    ["ann_end", 600, 56, "flow_a"],
    ["ann_next", 840, 56, "flow_a"],
    ["ann_far", 1400, 56, "flow_a"],
    ["ann_on", 100, 70, "flow_a"],
    ["ann_top", 600, -40, "flow_a"],
    ["ann_b", 340, 340, "team_b"],
  ]);
  const out = await apply(text, THIRD);
  assert.deepEqual(lines(out), [
    "widened flow_a over all teams",
    "moved ann_end with flow_a",
    "moved ann_next with flow_a",
  ]);
  assert.deepEqual(at(out.text, "ann_end"), [920, 56, 200, 64]);
  assert.deepEqual(at(out.text, "ann_next"), [1160, 56, 200, 64], "in a row as before");
  for (const id of ["ann_far", "ann_on", "ann_top", "ann_b"])
    assert.deepEqual(at(out.text, id), at(text, id), id);
  // at its start
  const left = await apply(
    drawn(COLUMNS, flow, [
      ["ann_far", -800, 56, "flow_a"],
      ["ann_start", -240, 56, "flow_a"],
    ]),
    [{ op: "move", ids: ["team_b"], leftOf: "team_a" }],
  );
  assert.deepEqual(at(left.text, "flow_a"), [-320, 60, 880, 56]);
  assert.deepEqual(at(left.text, "ann_start"), [-560, 56, 200, 64]);
  assert.deepEqual(at(left.text, "ann_far"), [-800, 56, 200, 64]);
  // one the new column pushed out of its way stands past the end already
  const tall = parsed(drawn(COLUMNS, flow, [["ann_end", 600, 60, "flow_a"]]));
  tall.annotations[0]!.size = { width: 200, height: 200 };
  const pushed = await apply(Topology.of(tall).text(), THIRD);
  assert.deepEqual(at(pushed.text, "ann_end"), [920, 60, 200, 200]);
});

test("a note that goes with the arrow goes on down where something lies there", async () => {
  const taken = await apply(
    drawn(COLUMNS, { flow_a: [0, 60, 560, 56] }, [
      ["ann_first", 600, 0, "flow_a"],
      ["ann_q", 930, 0],
      ["ann_second", 600, 104, "flow_a"],
    ]),
    THIRD,
  );
  assert.deepEqual(at(taken.text, "ann_first"), [920, 64 + 40, 200, 64]);
  assert.deepEqual(at(taken.text, "ann_second"), [920, 168 + 40, 200, 64], "past the first one");
  // its own place is free for it
  const near = await apply(
    drawn(COLUMNS, { flow_a: [0, 60, 750, 56] }, [["ann_end", 790, 56, "flow_a"]]),
    THIRD,
  );
  assert.deepEqual(at(near.text, "ann_end"), [920, 56, 200, 64]);
  // the arrow goes up past what is in the way, every note on it with it
  const up = await apply(
    drawn(COLUMNS, { flow_a: [0, 60, 560, 56] }, [
      ["ann_q", 850, 70],
      ["ann_top", 100, -40, "flow_a"],
    ]),
    THIRD,
  );
  assert.deepEqual(at(up.text, "flow_a"), [0, -40, 880, 56]);
  assert.deepEqual(at(up.text, "ann_top"), [100, -140, 200, 64]);
});

const FLOW = { op: "add", kind: "flow", name: "Change", id: "flow_n" } as const;

test("a new arrow goes over all teams, 56 high and 54 above everything, also over those that come after it", async () => {
  const team = { op: "add", kind: "stream-aligned", name: "C" } as const;
  const there = await apply(drawn(COLUMNS, {}), [FLOW]);
  assert.deepEqual(at(there.text, "flow_n"), [0, 202 - 54 - 56, 560, 56]);
  assert.deepEqual(there.report.format, ["placed flow_n above the teams"]);
  // the order of the ops makes no difference to the arrow, and its line is said once
  const [before, after] = [
    await apply(drawn(COLUMNS, {}), [FLOW, team]),
    await apply(drawn(COLUMNS, {}), [team, FLOW]),
  ];
  assert.equal(before.text, after.text);
  assert.deepEqual(before.report.format, [
    "placed flow_n above the teams",
    "placed team_c as the next column",
  ]);
  // a new topology: the arrow alone, then with teams in the same batch and in the next one
  const alone = await apply(topology([]), [FLOW]);
  const [x, y, , height] = at(alone.text, "flow_n");
  const batch = await apply(topology([]), [FLOW, team, { op: "add", kind: "platform", name: "P" }]);
  const teams = parsed(batch.text).nodes.map(rectOf);
  const right = Math.max(...teams.map((t) => t.x + t.width));
  assert.deepEqual(at(batch.text, "flow_n"), [x, y, right - x, height]);
  const next = await apply(alone.text, [team, { ...team, name: "D" }]);
  assert.deepEqual(at(next.text, "flow_n"), [x, y, 560, height]);
  // one with the id of an arrow the batch removed is a new one
  const short = drawn(COLUMNS, { flow_n: [0, 60, 240, 56] });
  const again = await apply(short, [{ op: "remove", ids: ["flow_n"] }, FLOW, team]);
  assert.deepEqual(at(again.text, "flow_n"), [0, 92, 880, 56]);
});

test("a new arrow goes above a team that comes after it, past what is in its way there", async () => {
  const over = { op: "add", kind: "enabling", name: "E", id: "team_e", above: "team_a" } as const;
  const once = await apply(drawn(COLUMNS, {}), [FLOW, over]);
  const [, top] = at(once.text, "team_e");
  assert.ok(top < 92, "the team stands above the arrow's first place");
  assert.deepEqual(at(once.text, "flow_n"), [0, top - 54 - 56, 560, 56]);
  const note = { op: "add", kind: "annotation", text: "Soon", id: "ann_n", on: "team_e" } as const;
  const twice = await apply(drawn(COLUMNS, {}), [FLOW, over, { ...note, above: "team_e" }]);
  assert.deepEqual(at(twice.text, "flow_n"), [0, at(twice.text, "ann_n")[1] - 54 - 56, 560, 56]);
});

test("ends and top of a new arrow are whole, and its width is taken in the hundredths the format writes", async () => {
  const between: readonly Team[] = [
    ["team_a", "stream-aligned", 0.4, 202.75, 240, 96],
    ["team_b", "stream-aligned", 320, 202.75, 240.6, 96],
  ];
  const placed = await apply(drawn(between, {}), [FLOW]);
  assert.deepEqual(at(placed.text, "flow_n"), [0, 93, 561, 56]);
  assert.deepEqual(lines(placed), ["placed flow_n above the teams"], "nothing is rounded");
  // 5880 - 5000.1 is 879.8999999999996
  const far: readonly Team[] = COLUMNS.map(([id, type, x, y, w, h]) => [
    id,
    type,
    x + 5000,
    y,
    w,
    h,
  ]);
  const grown = await apply(drawn(far, { flow_a: [5000.1, 60, 559, 56] }), THIRD);
  assert.deepEqual(at(grown.text, "flow_a"), [5000.1, 60, 879.9, 56]);
  assert.deepEqual(lines(grown), ["widened flow_a over all teams"]);
});

test("an arrow that a hint puts above or below something stays there, and a line says where it does not reach over the teams", async () => {
  // a second group of teams below the first: the new team stands beside both
  const groups: readonly Team[] = [...COLUMNS, ["team_x", "stream-aligned", 0, 640, 240, 96]];
  const between = await apply(drawn(groups, {}), [
    { ...FLOW, above: "team_x" },
    { op: "add", kind: "enabling", name: "Coach" },
  ]);
  assert.deepEqual(at(between.text, "flow_n"), [0, 640 - 54 - 56, 560, 56]);
  assert.deepEqual(between.report.format, [
    "placed flow_n above team_x",
    "placed team_coach left of the stream-aligned teams",
    "flow_n does not reach over all teams now: team_coach lies in its way",
  ]);
  // above the teams it could go on up, but then it would be above flow_a
  const text = drawn(COLUMNS, { flow_a: [0, -60, 560, 56], flow_b: [0, 500, 560, 56] }, [
    ["ann_q", 620, 60],
  ]);
  for (const [id, op] of [
    ["flow_n", { ...FLOW, below: "flow_a" }],
    ["flow_b", { op: "move", ids: ["flow_b"], below: "flow_a" }],
  ] as const) {
    const out = await apply(text, [op, ...THIRD]);
    assert.deepEqual(at(out.text, id), [0, 50, 560, 56], id);
    assert.ok(
      lines(out).includes(`${id} does not reach over all teams now: ann_q lies in its way`),
      id,
    );
  }
});

test("a new arrow is never narrower than the canvas lets one be", async () => {
  const out = await apply(drawn([["team_e", "enabling", 0, 200, 120, 200]], {}), [FLOW]);
  assert.deepEqual(at(out.text, "flow_n"), [0, 90, 160, 56]);
});

test("a note on a new arrow stands past the end it has once the teams are there", async () => {
  const out = await apply(drawn(COLUMNS, {}), [
    { ...FLOW, as: "$flow" },
    { op: "add", kind: "annotation", text: "Weekly", on: "$flow", id: "ann_n" },
    ...THIRD,
  ]);
  assert.deepEqual(at(out.text, "ann_n").slice(0, 1), [880 + 40]);
  assert.deepEqual(lines(out), ["placed flow_n above the teams", "placed ann_n right of flow_n"]);
  const there = await apply(drawn(COLUMNS, {}), [
    { ...FLOW, as: "$flow" },
    { op: "add", kind: "annotation", text: "Weekly", on: "$flow", id: "ann_n" },
  ]);
  assert.deepEqual(at(there.text, "ann_n").slice(0, 1), [560 + 40]);
});

test("an arrow above or below something goes over the teams there, beside something it stays at its size", async () => {
  const text = drawn(COLUMNS, { flow_a: [0, 60, 560, 56] });
  const add = await apply(text, [{ ...FLOW, below: "team_b" }]);
  assert.deepEqual(at(add.text, "flow_n"), [0, 298 + 54, 560, 56]);
  const move = [{ op: "move", ids: ["flow_a"], below: "team_b" }];
  const moved = await apply(text, move);
  assert.deepEqual(at(moved.text, "flow_a"), [0, 298 + 54, 560, 56], "its place across is kept");
  assert.equal((await apply(moved.text, move)).unchanged, true, "the move again changes nothing");
  const right = { op: "move", ids: ["flow_a"], rightOf: "team_b" } as const;
  const beside = await apply(text, [right, { ...FLOW, leftOf: "team_a" }]);
  assert.deepEqual(lines(beside), ["moved flow_a right of team_b", "placed flow_n left of team_a"]);
  assert.deepEqual(at(beside.text, "flow_a").slice(2), [560, 56]);
  assert.deepEqual(at(beside.text, "flow_n").slice(2), [520, 56]);
  // moved on from there it goes below the neighbour like any element
  const on = await apply(text, [right, ...move]);
  assert.deepEqual(at(on.text, "flow_a"), [160, 298 + 54, 560, 56]);
  // a new one looks for its slot at its full length, a short one goes to the neighbour like any element
  const slots = drawn(COLUMNS, { flow_a: [0, 60, 240, 56] }, [["ann_q", -30, 360]]);
  const full = await apply(slots, [{ ...FLOW, below: "team_b" }]);
  assert.deepEqual(at(full.text, "flow_n"), [0, 360 + 64 + 54, 560, 56]);
  const short = await apply(slots, move);
  assert.deepEqual(at(short.text, "flow_a"), [320, 298 + 54, 240, 56]);
});

test("an arrow moved with its note goes over the teams, one moved as one with a team or another's note where that puts it", async () => {
  const text = drawn(
    [...COLUMNS, ["team_s", "complicated-subsystem", 200, 600, 170, 150]],
    { flow_a: [0, 60, 560, 56] },
    [
      ["ann_a", 600, 56, "flow_a"],
      ["ann_b", 600, 156, "team_b"],
    ],
  );
  const moved = async (other: string): Promise<Rect> => {
    const out = await apply(text, [{ op: "move", ids: ["flow_a", other], below: "team_s" }]);
    assert.ok(!lines(out).some((line) => line.startsWith("widened")), other);
    return at(out.text, "flow_a");
  };
  assert.deepEqual(await moved("ann_a"), [0, 750 + 54 + 4, 560, 56]);
  // centred below team_s as one: 285 is its middle, 800 their width
  assert.deepEqual(await moved("ann_b"), [285 - 400, 750 + 54, 560, 56]);
  const apart = await apply(text, [{ op: "move", ids: ["flow_a", "team_b"], below: "team_s" }]);
  assert.deepEqual(at(apart.text, "flow_a"), [285 - 280, 750 + 54, 560, 56]);
});

test("tidy and redraw: an arrow over the teams reaches over them after it; redraw draws every arrow exactly over all teams, its note at the end", async () => {
  // team_b lies on team_a, so tidy moves it to the right
  const overlapping = drawn(
    [
      ["team_a", "stream-aligned", 0, 202, 240, 96],
      ["team_b", "stream-aligned", 200, 202, 240, 96],
    ],
    { flow_a: [0, 60, 440, 56] },
  );
  const tidied = await TOPOLOGY.layout(overlapping, "tidy");
  assert.deepEqual(tidied.report.format, [
    "moved team_b right, off its overlap with team_a",
    "widened flow_a over all teams",
  ]);
  assert.deepEqual(at(tidied.text, "flow_a"), [0, 60, 540, 56]);
  const short = drawn(COLUMNS, { flow_a: [0, 92, 300, 56], flow_b: [0, -18, 700, 56] }, [
    ["ann_end", 340, 88, "flow_a"],
    ["ann_long", 740, -22, "flow_b"],
  ]);
  const redrawn = await TOPOLOGY.layout(short, "redraw");
  assert.deepEqual(redrawn.report.format, [
    "widened flow_a over all teams",
    "resized flow_b to the width of all teams",
    "moved ann_end with flow_a",
    "moved ann_long with flow_b",
  ]);
  assert.deepEqual(at(redrawn.text, "flow_a"), [0, 92, 560, 56]);
  assert.deepEqual(at(redrawn.text, "flow_b"), [0, -18, 560, 56]);
  assert.deepEqual(at(redrawn.text, "ann_end"), [600, 88, 200, 64]);
  assert.deepEqual(at(redrawn.text, "ann_long"), [600, -22, 200, 64]);
  assert.equal((await TOPOLOGY.layout(redrawn.text, "redraw")).unchanged, true);
});

test("a team added, removed and the topology drawn again gives the first drawing back", async () => {
  const first = drawn(COLUMNS, { flow_a: [0, 92, 560, 56] }, [["ann_end", 600, 88, "flow_a"]]);
  const added = await apply(first, [{ ...THIRD[0], id: "team_c" }]);
  const removed = await apply(added.text, [{ op: "remove", ids: ["team_c"] }]);
  assert.deepEqual(at(removed.text, "flow_a"), [0, 92, 880, 56], "a batch leaves it long");
  assert.equal((await TOPOLOGY.layout(removed.text, "redraw")).text, first);
});

test("an arrow stays as it is where no team is left", async () => {
  const text = drawn(COLUMNS, { flow_a: [0, 60, 560, 56] });
  const out = await apply(text, [{ op: "remove", ids: ["team_a", "team_b"] }]);
  assert.deepEqual(at(out.text, "flow_a"), [0, 60, 560, 56]);
  assert.equal((await TOPOLOGY.layout(out.text, "tidy")).unchanged, true);
  assert.deepEqual(
    at((await TOPOLOGY.layout(out.text, "redraw")).text, "flow_a").slice(2),
    [560, 56],
  );
});

test("the arrows and their notes go by id, however the file lists them", async () => {
  const text = drawn(COLUMNS, { flow_a: [0, 60, 560, 56], flow_b: [0, -20, 560, 56] }, [
    ["ann_a", 600, 56, "flow_a"],
    ["ann_b", 840, 56, "flow_a"],
    ["ann_q", 1100, 0],
  ]);
  const doc = parsed(text);
  const listed = {
    ...doc,
    flows: doc.flows.toReversed(),
    annotations: doc.annotations.toReversed(),
  };
  const [one, other] = [await apply(text, THIRD), await apply(JSON.stringify(listed), THIRD)];
  assert.equal(other.text, one.text);
  assert.deepEqual(other.report.format, one.report.format);
});

test("after any answered batch an arrow that reached over all teams does, at its place, or a line says why not (seeded topologies)", async (t) => {
  const counts = { arrows: 0, widened: 0, left: 0 };
  const problems: string[] = [];
  const reaches = (text: string, id: string): boolean => {
    const teams = parsed(text).nodes.map(rectOf);
    const [x, , width] = at(text, id);
    return teams.every((b) => x <= b.x + 40 && x + width >= b.x + b.width - 40);
  };
  await walkBatches(EVERY_OP_WALK, async (where, before, ops) => {
    let out: EngineOutput;
    try {
      out = await apply(before, ops);
    } catch (e) {
      assert.ok(isEngineRefusal(e) && e.category !== "internal", where);
      return undefined;
    }
    const format = out.report.format ?? [];
    for (const { id } of parsed(out.text).flows) {
      const was = parsed(before).flows.find((f) => f.id === id);
      const isPutBeside = ops.some(
        (op) => JSON.stringify(op).includes(id) && ("rightOf" in op || "leftOf" in op),
      );
      if (was === undefined || isPutBeside || !reaches(before, id)) continue;
      counts.arrows++;
      if (format.includes(`widened ${id} over all teams`)) counts.widened++;
      if (at(out.text, id)[2] < was.size.width) problems.push(`${where}: ${id} got shorter`);
      if (reaches(out.text, id)) continue;
      if (format.some((line) => line.startsWith(`${id} does not reach over all teams now: `)))
        counts.left++;
      else problems.push(`${where}: ${id} ends before the last team`);
    }
    return out.text;
  });
  await t.annotate(`arrows over random topologies: ${JSON.stringify(counts)}`);
  assert.deepEqual(problems, []);
  assert.ok(counts.arrows > 100, "many batches have an arrow over all teams");
  assert.ok(counts.widened > 10, "some of them widen it");
});

test("a batch that moves no team leaves an arrow as it is, also one that ends a little inside the last team", async () => {
  const text = drawn(COLUMNS, { flow_a: [10, 60, 530, 56] });
  for (const op of [
    { op: "set", id: "team_a", set: { name: "Search" } },
    { op: "add", kind: "annotation", text: "Weekly", on: "team_a" },
    { op: "add", kind: "platform", name: "Cloud" },
  ])
    assert.deepEqual(at((await apply(text, [op])).text, "flow_a"), [10, 60, 530, 56], op.op);
});
