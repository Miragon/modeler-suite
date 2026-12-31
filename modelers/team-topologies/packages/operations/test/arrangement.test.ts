/**
 * What a topology is read as (src/engine/arrangement.ts), one rule for a batch and every
 * layout mode: columns, or lanes; and that a batch goes on with what it found. The other
 * answers to batches in both are engine-held's.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { arrangementOf, parsed, TOPOLOGY, topology } from "./engine-team-topology-fixtures.js";
import { add, batchTests, remove, use, work } from "./lane-batches.js";
import { drawn, L1, L2, type Rect as Team, teamsAt } from "./lane-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

type Rect = readonly [x: number, y: number, width: number, height?: number];

/** the stream-aligned teams `team_0`, `team_1`, … */
const streamsAt = (streams: readonly Rect[]): string =>
  topology(
    streams.map(([x, y, width, height = 96], i) => ({
      id: `team_${i}`,
      type: "stream-aligned",
      x,
      y,
      width,
      height,
    })),
  );

/** what the teams of a text are read as, and the ones a new one goes on from */
function arrangedIn(text: string): string {
  const { orientation, members, gap } = arrangementOf(parsed(text).nodes);
  return [orientation, ...members.map((t) => t.id.slice(5)), `gap ${gap}`].join(" ");
}

const readAs = (streams: readonly Rect[]): string => arrangedIn(streamsAt(streams));

test("two stream-aligned teams at one y are columns, at one x lanes, and as many of each columns", () => {
  const two: Rect = [320, 0, 240];
  assert.equal(readAs([[0, 0, 240], two]), "columns 0 1 gap 80");
  assert.equal(
    readAs([
      [0, 0, 240],
      [0, 126, 240],
    ]),
    "lanes 0 1 gap 30",
  );
  assert.equal(readAs([[0, 0, 240], two, [0, 126, 240], [320, 126, 240]]), "columns 0 1 gap 80");
  // two at one x make lanes of the others too, wherever they stand
  assert.equal(
    readAs([
      [0, 0, 600],
      [0, 126, 600],
      [900, 400, 600],
    ]),
    "lanes 0 1 gap 30",
  );
});

test("lanes are lanes, and their gap the same, at every hundredth of the canvas", async () => {
  // half of the narrower one lies under the other to the hundredth, 60.5 below it
  const lanes = streamsAt([
    [0, 0, 600.4],
    [450.3, 156.5, 300.2],
  ]);
  assert.deepEqual(await answersEverywhere(lanes, arrangedIn), ["lanes 0 1 gap 61"]);
  const columns = streamsAt([
    [0, 0, 240],
    [300.5, 0, 240],
  ]);
  assert.deepEqual(await answersEverywhere(columns, arrangedIn), ["columns 0 1 gap 61"]);
});

test("lanes that a person dragged are lanes: no two at one x, each wholly below the one before it", () => {
  assert.equal(
    readAs([
      [231, 283, 580],
      [214, 405, 610],
      [220, 150, 600],
    ]),
    "lanes 2 0 1 gap 26",
    "crooked.tt",
  );
  const upper: Rect = [0, 0, 600];
  assert.equal(readAs([upper, [2, 96, 600]]), "lanes 0 1 gap 30", "they touch: the default gap");
  assert.equal(readAs([upper, [2, 95, 600]]), "columns 1 gap 80", "level with each other");
  // under half of the narrower one at least, from either side
  assert.equal(readAs([upper, [450, 126, 300]]), "lanes 0 1 gap 30");
  assert.equal(readAs([upper, [451, 126, 300]]), "columns 1 gap 80");
  assert.equal(readAs([upper, [-150, 126, 300]]), "lanes 0 1 gap 30");
  assert.equal(readAs([upper, [-151, 126, 300]]), "columns 0 gap 80");
  assert.equal(
    readAs([
      [450, 0, 300],
      [0, 126, 600],
    ]),
    "lanes 0 1 gap 30",
  );
  // two of three that stand so are not all of them
  assert.equal(readAs([upper, [2, 126, 600], [700, 252, 600]]), "columns 2 gap 80");
});

test("the only stream-aligned team is a lane where it is drawn as wide as one", () => {
  assert.equal(readAs([[0, 0, 600]]), "lanes 0 gap 30");
  assert.equal(readAs([[0, 0, 360]]), "lanes 0 gap 30");
  assert.equal(readAs([[0, 0, 359]]), "columns 0 gap 80");
  assert.equal(readAs([]), "columns gap 80");
});

test("a team beside a platform, level with it, does not count where others are left", async () => {
  const p: Team = [220, 300, 600, 110];
  const [left, right]: Team[] = [
    [-80, 310, 240, 96],
    [880, 310, 240, 96],
  ];
  const cases: readonly (readonly [string, Record<string, Team>])[] = [
    ["lanes l1 gap 30", { l1: L1, l2: right!, p }],
    ["lanes l1 gap 30", { l1: L1, l2: right!, l3: left!, p }],
    ["lanes l1 l2 gap 30", { l1: [220, 24, 600, 96], l2: [231, 150, 600, 96], l3: right!, p }],
    ["columns l2 gap 80", { l1: [220, 150, 240, 96], l2: right!, p }],
    // none is left, or it is not level with the platform
    ["columns l2 l3 gap 720", { l3: right!, l2: left!, p }],
    ["columns l2 gap 80", { l1: L1, l2: [880, 208, 240, 96], p }],
    [
      "lanes l1 l2 gap 30",
      { l1: [220, 24, 600, 96], l2: [231, 150, 600, 96], l3: right!, p, p2: [220, 440, 600, 110] },
    ],
    ["columns l1 l3 gap 60", { l1: L1, l2: L2, l3: [880, 150, 600, 96] }],
    ["columns l2 gap 80", { l1: L1, l2: [880, 406, 240, 96], p }],
  ];
  for (const [words, teams] of cases) {
    const { orientation, members, gap } = arrangementOf(parsed(drawn(teams)).nodes);
    const ids = members.map((t) => t.id.slice(5));
    assert.equal([orientation, ...ids, `gap ${gap}`].join(" "), words);
  }
});

/** two columns `width` wide over one platform that serves both */
const wideColumns = (width: number): string => {
  const second = 300 + width;
  return drawn(
    { l1: [220, 150, width, 96], l2: [second, 150, width, 96], p: [220, 300, 80 + 2 * width, 110] },
    {
      p1: ["x-as-a-service", 220 + width / 2, 273],
      p2: ["x-as-a-service", second + width / 2, 273],
    },
  );
};

test("a batch on columns as wide as lanes goes on with columns, also with one of them left", async () => {
  for (const width of [360, 600]) {
    const text = wideColumns(width);
    const { report } = await TOPOLOGY.apply(text, [
      { op: "remove", ids: ["team_l2"] },
      { op: "add", kind: "stream-aligned", name: "New", as: "$n" },
      { op: "connect", mode: "x-as-a-service", provider: "team_p", consumer: "$n" },
    ]);
    assert.ok(report.format?.includes("placed team_new as the next column"), `${width} wide`);
    const move = { op: "move", ids: ["team_l2"], rightOf: "team_l1" } as const;
    const { unchanged } = await TOPOLOGY.apply(text, [move]);
    assert.equal(unchanged, true, `it stands there already, ${width} wide`);
  }
});

test("a batch on lanes goes on with lanes, also with one left that is no wider than a column", async () => {
  const add = { op: "add", kind: "stream-aligned", name: "New" } as const;
  // no two at one x: only the whole of them are lanes
  const lanes: Record<string, Team> = { l1: [220, 150, 300, 96], l2: [231, 276, 300, 96] };
  const { text } = await TOPOLOGY.apply(drawn(lanes), [{ op: "remove", ids: ["team_l2"] }, add]);
  assert.deepEqual(teamsAt(text)["new"], [220, 276, 300, 96]);
  const hinted = await TOPOLOGY.apply(drawn(lanes), [
    { op: "remove", ids: ["team_l2"] },
    { ...add, below: "team_l1" },
  ]);
  assert.deepEqual(teamsAt(hinted.text)["new"], [220, 276, 300, 96], "with a neighbour named too");
  const alone = await TOPOLOGY.apply(drawn({ l1: lanes["l1"]! }), [add]);
  assert.deepEqual(
    teamsAt(alone.text)["new"],
    [600, 150, 240, 96],
    "in a file of its own a column",
  );
});

test("a move sent again changes nothing, though the teams it leaves are read as another arrangement", async () => {
  const move = [{ op: "move", ids: ["team_l1"], leftOf: "team_p" }] as const;
  const lanes = drawn({
    l1: [220, 150, 600, 96],
    l2: [231, 276, 600, 96],
    p: [220, 426, 600, 110],
  });
  const { text } = await TOPOLOGY.apply(lanes, move);
  assert.equal((await TOPOLOGY.apply(text, move)).unchanged, true);
});

/** columns of `rows` rows, the second one `lower` than the first */
const grid = (rows: number, lower = 0): Record<string, Team> =>
  Object.fromEntries(
    Array.from({ length: rows }, (_, i) => [
      [`l${2 * i + 1}`, [240, 200 + 180 * i, 240, 96]],
      [`l${2 * i + 2}`, [560, 200 + 180 * i + lower, 240, 96]],
    ]).flat(),
  );
/** two lanes, and a team that starts at `y` beside the end of the lower one, over one platform */
const besideTheEnd = (y: number): string =>
  drawn(
    { l1: L1, l2: L2, l3: [900, y, 600, 96], p: [220, 552, 1280, 110] },
    { p: ["x-as-a-service", 520, 462, [88, 204]] },
  );
const NEXT =
  "placed team_l9 as the next lane, below team_p, the first slot that parts no seated pair";
const IN_THE_STACK = [
  "re-seated int_p on team_l9, the lowest lane over team_p now",
  "team_p serves team_l9 too now, stacked over it",
  "placed team_l9 below team_l2",
  "moved team_p down with the lanes",
];

/** two crooked columns, each over a platform of its own */
const OWN = drawn(
  { ...grid(2, 7), p1: [240, 530, 240, 110], p2: [560, 530, 240, 110] },
  { p1: ["x-as-a-service", 360, 503], p2: ["x-as-a-service", 680, 506] },
);

test("teams level with each other over the second of two platforms are a grid too", async () => {
  const from = drawn(
    {
      l1: [0, 150, 240, 96],
      l2: [0, 276, 240, 96],
      l3: [300, 249, 170, 150],
      p: [0, 426, 200, 110],
      p2: [230, 426, 200, 130],
    },
    { p: ["x-as-a-service", 100, 399], p2: ["x-as-a-service", 235, 399] },
  );
  const { message } = await TOPOLOGY.refusal(from, [work("l1", "p"), work("l1", "p2")]);
  assert.equal(
    message,
    "op 0 (connect): team_l1 and team_p do not face each other: team_l2 lies between them; a person resizes or moves one of them in the Team Topology modeler",
  );
});

// no lane rule holds in a grid: nothing moves, and nobody is served that no op names
test("a lane beside a platform tells nothing of the others, whatever other platforms stand lower", () => {
  const at = {
    p: [-80, 583, 380, 130],
    p2: [220, 426, 600, 110],
    l2: [-80, 433, 240, 96],
  } as const;
  const { orientation, members } = arrangementOf(parsed(drawn({ l1: L1, ...at })).nodes);
  assert.deepEqual([orientation, members.map((t) => t.id)], ["lanes", ["team_l1"]]);
});

batchTests({
  "two rows of two columns, the second dragged down by 7 px: a new team comes": {
    from: drawn(
      { ...grid(2, 7), p: [240, 530, 560, 130] },
      { p3: ["x-as-a-service", 360, 503], p4: ["x-as-a-service", 680, 506] },
    ),
    ops: [add("l9")],
    teams: { l9: [240, 744, 240, 96] },
    reads: "p > l3 l4",
    lines: [NEXT],
  },
  "three rows of two columns: one team goes, a new one comes": {
    from: drawn(
      { ...grid(3), p: [240, 710, 560, 130] },
      { p5: ["x-as-a-service", 360, 683], p6: ["x-as-a-service", 680, 683] },
    ),
    ops: [remove("team_l1"), add("l9")],
    teams: { l9: [560, 924, 240, 96] },
    reads: "p > l5 l6",
    lines: [NEXT],
  },
  "a grid without a platform: a team goes": {
    from: drawn(grid(3)),
    ops: [remove("team_l1")],
    teams: {},
    reads: "",
    lines: [],
  },
  "a team beside the end of the lowest lane, 4 px level with it, leaves them lanes": {
    from: besideTheEnd(368),
    ops: [add("l9")],
    teams: { l9: [220, 402, 600, 96], p: [220, 678, 1280, 110] },
    reads: "p > l1 l2 l9",
    lines: IN_THE_STACK,
  },
  "one that is 5 px level with it does not": {
    from: besideTheEnd(367),
    ops: [add("l9")],
    teams: { l9: [220, 402, 240, 96] },
    reads: "p > l1 l2",
    lines: ["placed team_l9 as the next lane"],
  },
  "two stacks beside each other, each over its platform and both over another one, are lanes": {
    from: drawn(
      {
        l1: L1,
        l2: L2,
        p: [220, 426, 600, 110],
        l3: [900, 200, 600, 96],
        l4: [900, 326, 600, 96],
        p1: [900, 476, 600, 110],
        p2: [220, 760, 1280, 110],
      },
      { p: ["x-as-a-service", 520, 399], p1: ["x-as-a-service", 1200, 449] },
    ),
    ops: [add("l9"), use("p", "l9")],
    teams: {
      l9: [220, 402, 600, 96],
      p: [220, 552, 600, 110],
      p2: [220, 886, 1280, 110],
    },
    reads: "p > l1 l2 l9, p1 > l3 l4",
    lines: [
      "re-seated int_p on team_l9, the lowest lane over team_p now",
      "team_p serves team_l9 through int_p, the one triangle of its stack",
      "placed team_l9 below team_l2",
      "moved team_p down with the lanes",
      "moved team_p2 down with the lanes",
    ],
  },
  "a grid without a platform: a team comes": {
    from: drawn(grid(3)),
    ops: [add("l9")],
    teams: { l9: [240, 740, 240, 96] },
    reads: "",
    lines: ["placed team_l9 as the next lane"],
  },
  "two columns, each over a platform of its own, are two stacks": {
    from: OWN,
    ops: [{ op: "set", id: "int_p1", set: { mode: "collaboration" } }],
    teams: {},
    reads: "p2 > l4, l3 - p1 (78)",
    lines: [
      "collaboration interaction int_p1: mode x-as-a-service -> collaboration",
      "team_p1 no longer serves team_l3, stacked over it before",
    ],
  },
});
