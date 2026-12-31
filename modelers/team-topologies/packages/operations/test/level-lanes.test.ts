/**
 * Which lane a note on nothing stands level with (src/engine/level-lanes.ts). That it goes
 * where the lane goes: lane-drawing.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Topology } from "@miragon/team-topologies-schema-model";

import { LevelLanes } from "../src/engine/level-lanes.js";
import { parsed } from "./engine-team-topology-fixtures.js";
import { drawn, LANES, P } from "./lane-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

test("a note stands level with the lane that shares the most of its height, the upper of two", () => {
  // the lanes end at 246, 372 and 498; the file has them in another order
  const { l1, l2, l3 } = LANES;
  const lanes = new LevelLanes(parsed(drawn({ l3, p: P, l2, l1 })).nodes);
  const levelWith = (y: number, height: number): string | undefined =>
    lanes.levelWith({
      id: "ann_a",
      text: "A",
      position: { x: 900, y },
      size: { width: 160, height },
    });
  assert.equal(levelWith(160, 60), "team_l1");
  assert.equal(levelWith(226, 100), "team_l2", "20 of the first, 50 of the second");
  assert.equal(levelWith(150, 348), "team_l1", "all three whole: the first");
  assert.equal(levelWith(200, 122), "team_l1", "46 of each");
  assert.equal(levelWith(246, 30), undefined, "between two");
  assert.equal(levelWith(560, 60), undefined, "level with the platform alone");
});

test("a note stands level with the same lane at every hundredth of the canvas", async () => {
  const lanes = parsed(drawn({ l1: [220, 100, 600, 96], l2: [220, 226, 600, 96] }));
  const levelWith = (y: number, height: number): Promise<string[]> => {
    const position = { x: 900, y };
    const note = { id: "ann_a", text: "A", position, size: { width: 160, height } };
    const text = Topology.of({ ...lanes, annotations: [note] }).text();
    return answersEverywhere(text, (moved) => {
      const { nodes, annotations } = parsed(moved);
      return new LevelLanes(nodes).levelWith(annotations[0]!) ?? "none";
    });
  };
  assert.deepEqual(await levelWith(150, 122), ["team_l1"], "46 of each");
  assert.deepEqual(await levelWith(196, 30), ["none"], "from the end of one to the next");
});
