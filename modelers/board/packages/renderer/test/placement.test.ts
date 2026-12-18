/**
 * The placement the canvas takes from the schema model (`placement.ts` there): a new group keeps
 * the schema model's room, and the renderer's `NEW_NODE`, whose sizes the toolbar adds with, is
 * that object, not a copy of it.
 */
import assert from "node:assert/strict";
import { test } from "vitest";

import * as schemaModel from "@miragon/board-schema-model";
import { absoluteBoxes, fractionalIndexBetween, GROUP_PADDING } from "@miragon/board-schema-model";

import { addGroupAround, NEW_NODE } from "../src/store/actions.js";
import { createBoardDoc, createBoardStore, type BoardStore } from "../src/store/board-store.js";

const board = (): BoardStore =>
  createBoardStore(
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

test("the renderer's NEW_NODE is the schema model's", () => {
  assert.equal(NEW_NODE, schemaModel.NEW_NODE);
});

test("a group drawn around a node keeps the schema model's room around it", () => {
  const store = board();
  const id = addGroupAround(store, ["note"], "Group");
  assert.ok(id);
  assert.deepEqual(absoluteBoxes(store.getSnapshot()).get(id), {
    x: 100 - GROUP_PADDING.side,
    y: 200 - GROUP_PADDING.top,
    width: 300 + 2 * GROUP_PADDING.side,
    height: 150 + GROUP_PADDING.top + GROUP_PADDING.side,
  });
});
