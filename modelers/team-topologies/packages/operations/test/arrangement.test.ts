/**
 * What a topology is read as (src/engine/arrangement.ts), one rule for a batch and every
 * layout mode: columns, or lanes; and that a batch goes on with what it found. The other
 * answers to batches in both are engine-held's.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { arrangementOf, parsed, TOPOLOGY, topology } from "./engine-team-topology-fixtures.js";
import { drawn, type Rect as Team, teamsAt } from "./lane-fixtures.js";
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
  assert.deepEqual(teamsAt(text)["new"], [220, 276, 240, 96]);
  const hinted = await TOPOLOGY.apply(drawn(lanes), [
    { op: "remove", ids: ["team_l2"] },
    { ...add, below: "team_l1" },
  ]);
  assert.deepEqual(teamsAt(hinted.text)["new"], [220, 276, 240, 96], "with a neighbour named too");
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
