/**
 * The placement the canvas takes from the schema model (`placement.ts` there): a new group keeps
 * the schema model's room.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import { absoluteBoxes, fractionalIndexBetween, GROUP_PADDING } from "@miragon/board-schema-model";

import { BoardStore, createBoardDoc } from "../src/index.js";

const board = (): BoardStore =>
  new BoardStore(
    createBoardDoc({
      meta: { title: "Placement", version: 1 },
      elements: {
        note: {
          kind: "node",
          type: "text",
          x: 100,
          y: 200,
          width: 300,
          height: 150,
          z: fractionalIndexBetween(),
        },
      },
    }),
  );

test("a group drawn around a node keeps the schema model's room around it", () => {
  const store = board();
  const id = store.addGroupAround(["note"], "Group");
  assert.ok(id);
  assert.deepEqual(absoluteBoxes(store.getSnapshot()).get(id), {
    x: 100 - GROUP_PADDING.side,
    y: 200 - GROUP_PADDING.top,
    width: 300 + 2 * GROUP_PADDING.side,
    height: 150 + GROUP_PADDING.top + GROUP_PADDING.side,
  });
});
