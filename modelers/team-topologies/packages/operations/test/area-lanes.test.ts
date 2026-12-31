/**
 * Which lanes the areas of a drawing have after a batch (src/engine/area-lanes.ts). Where their
 * notes stand and what a line says: area-notes.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import type { Ops } from "@miragon/modeler-operations/conformance";

import { AreaLanes } from "../src/engine/area-lanes.js";
import { parsed } from "./engine-team-topology-fixtures.js";
import { add, batch, move, remove, use, work } from "./lane-batches.js";
import {
  AREA_NOTES,
  AREA_SERVES,
  AREA_TEAMS,
  AREAS,
  drawn,
  noted,
  type Rect,
} from "./lane-fixtures.js";

/** the lanes of each area, top to bottom: those of the stack that its note spans */
const spans = (text: string): string => {
  const { nodes, annotations } = parsed(text);
  const lanes = nodes.filter((t) => t.type === "stream-aligned" && t.position.x === 220);
  const areas = annotations.map(({ id, position, size }) => {
    const isIn = ({ position: at, size: { height } }: (typeof lanes)[number]): boolean =>
      at.y >= position.y && at.y + height <= position.y + size.height;
    const spanned = lanes.filter(isIn).sort((a, b) => a.position.y - b.position.y);
    return `${id.slice(4)}: ${spanned.map((lane) => lane.id.slice(5)).join(" ")}`;
  });
  return areas.join(", ");
};

/** a batch, and the lanes of the areas after it */
const CASES: Readonly<Record<string, readonly [Ops, string]>> = {
  "a hint may name another new lane": [
    [add("l5", { above: "team_l1" }), add("l6", { above: "team_l5" })],
    "a: l6 l5 l1 l2, b: l3 l4",
  ],
  "a hint next to a lane that a move takes to another area": [
    [move(["l2"], "below", "l3"), add("l5", { below: "team_l2" })],
    "a: l1, b: l3 l2 l5 l4",
  ],
  "a move within an area": [[move(["l2"], "above", "l1")], "a: l2 l1, b: l3 l4"],
  "a move below a team that is no lane": [[move(["l1"], "below", "p")], "a: l2, b: l3 l4"],
  "a move to where the lane stands": [[move(["l4"], "above", "p")], "a: l1 l2, b: l3 l4"],
  "moves of two lanes next to each other": [
    [move(["l1"], "below", "l3"), move(["l3"], "below", "l1")],
    "a: l2 l1, b: l3 l4",
  ],
  "a lane of the same id again is a new one": [[remove("team_l2"), add("l2")], "a: l1, b: l3 l4"],
  "a new lane that works with one of two areas stands in neither": [
    [add("l5"), use("l5", "l1")],
    "a: l2 l1, b: l3 l4",
  ],
  "one that works with both stands between them": [
    [add("l5"), work("l5", "l4"), work("l5", "l1")],
    "a: l1 l2, b: l3 l4",
  ],
  "a lane that works with the next area stays in its own": [
    [remove("team_l1"), work("l2", "l4")],
    "a: l2, b: l4 l3",
  ],
};
for (const [name, [ops, areas]] of Object.entries(CASES))
  test(`the lanes of areas: ${name}`, async () => {
    assert.equal(spans((await batch(AREAS, ops)).text), areas);
    // a stream-aligned team beside the stack is in none of them
    for (const x of [1200, -400]) {
      const beside: Rect = [x, 210, 300, 96];
      const from = drawn({ ...AREA_TEAMS, l9: beside }, { p: AREA_SERVES });
      assert.equal(spans((await batch(noted(from, AREA_NOTES), ops)).text), areas, `at ${x}`);
    }
  });

test("a lane of no area that a move puts next to one of an area is in it", async () => {
  const from = noted(drawn(AREA_TEAMS, { p: AREA_SERVES }), { b: AREA_NOTES.b });
  assert.equal(spans((await batch(from, [move(["l1"], "above", "l3")])).text), "b: l1 l3 l4");
});

test("two lanes are together where one of their areas has both, and neither where one is in none", () => {
  const areas = new AreaLanes([
    ["a", ["l1", "l2"]],
    ["all", ["l1", "l2", "l3"]],
    ["c", ["l4"]],
  ]);
  const together = (a: string, b: string) => [areas.areTogether(a, b), areas.areTogether(b, a)];
  assert.deepEqual(together("l1", "l3"), [true, true]);
  assert.deepEqual(together("l1", "l4"), [false, false]);
  assert.deepEqual(together("l1", "l5"), [undefined, undefined]);
});
