/**
 * Which lane a note on nothing stands level with, and which it names as an area (src/engine/
 * level-lanes.ts). That it goes where the lanes go: lane-drawing.test.ts, area-notes.test.ts.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { Topology } from "@miragon/team-topologies-schema-model";

import { LevelLanes } from "../src/engine/level-lanes.js";
import { parsed } from "./engine-team-topology-fixtures.js";
import { drawn, LANES, P } from "./lane-fixtures.js";
import { answersEverywhere } from "./moved-drawings.js";

// the lanes end at 246, 372 and 498; the file has them in another order
const { l1, l2, l3 } = LANES;
const NODES = parsed(drawn({ l3, p: P, l2, l1 })).nodes;
const note = (y: number, height: number) => ({
  id: "ann_a",
  text: "A",
  position: { x: 900, y },
  size: { width: 160, height },
});

test("a note stands level with the lane that shares the most of its height, the upper of two", () => {
  const lanes = new LevelLanes(NODES);
  const levelWith = (y: number, height: number) => lanes.levelWith(note(y, height));
  assert.equal(levelWith(160, 60), "team_l1");
  assert.equal(levelWith(226, 100), "team_l2", "20 of the first, 50 of the second");
  assert.equal(levelWith(200, 122), "team_l1", "46 of each");
  assert.equal(levelWith(246, 30), undefined, "between two");
  assert.equal(levelWith(560, 60), undefined, "level with the platform alone");
  assert.equal(levelWith(150, 348), undefined, "an area of three");
});

test("a note from the top of a lane to the bottom of one names the lanes between as an area", () => {
  const areaOf = (y: number, height: number, nodes = NODES) =>
    new LevelLanes(nodes).areaOf(note(y, height)).map((id) => id.slice(5));
  assert.deepEqual(areaOf(150, 348), ["l1", "l2", "l3"]);
  assert.deepEqual(areaOf(276, 96), ["l2"]);
  assert.deepEqual(areaOf(146, 230), ["l1", "l2"], "4 off at both ends");
  assert.deepEqual(areaOf(145, 227), [], "5 off at the top");
  assert.deepEqual(areaOf(150, 227), [], "5 off at the bottom");
  assert.deepEqual(areaOf(170, 60), [], "within a lane");
  // a team beside the stack is none of the area's lanes, as high as it is
  const beside = parsed(drawn({ l1, l2, l4: [980, 150, 600, 348] })).nodes;
  assert.deepEqual(areaOf(150, 222, beside), ["l1", "l2"]);
  assert.deepEqual(areaOf(150, 348, beside), ["l4"]);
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
