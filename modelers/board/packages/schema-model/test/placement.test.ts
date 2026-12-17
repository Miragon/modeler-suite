import { describe, expect, test } from "vitest";
import { facingSides, GROUP_PADDING, NEW_NODE, type Box } from "../src/index.js";

const box = (x: number, y: number, width = 200, height = 100): Box => ({ x, y, width, height });

describe("the sizes of a new node", () => {
  test("are the canvas's, one per type the toolbar adds, and none for an image", () => {
    expect(NEW_NODE).toEqual({
      model: { width: 800, height: 540 },
      text: { width: 280, height: 160 },
      group: { width: 640, height: 420 },
    });
    expect(Object.keys(NEW_NODE)).toEqual(["model", "text", "group"]);
  });

  test("a model node is wider than 760, where four renderers switch to their narrow chrome", () => {
    expect(NEW_NODE.model.width).toBeGreaterThan(760);
  });
});

describe("the room of a new group", () => {
  test("is 32 at the left, at the right and below, and 64 on top, for the label", () => {
    expect(GROUP_PADDING).toEqual({ side: 32, top: 64 });
  });
});

describe("facingSides", () => {
  const from = box(0, 0);

  test("an arrow to a node on the right leaves at the right and reaches the left", () => {
    expect(facingSides(from, box(400, 20))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
  });

  test("an arrow to a node on the left leaves at the left and reaches the right", () => {
    expect(facingSides(from, box(-400, -20))).toEqual({
      sourceHandle: "left",
      targetHandle: "right",
    });
  });

  test("an arrow to a node below leaves at the bottom and reaches the top", () => {
    expect(facingSides(from, box(30, 300))).toEqual({
      sourceHandle: "bottom",
      targetHandle: "top",
    });
  });

  test("an arrow to a node above leaves at the top and reaches the bottom", () => {
    expect(facingSides(from, box(-30, -300))).toEqual({
      sourceHandle: "top",
      targetHandle: "bottom",
    });
  });

  test("the centres decide, not the gap between the edges", () => {
    // wholly below the wide node's bottom edge, but further from its centre across than down
    expect(facingSides(box(0, 0, 1000, 100), box(900, 200, 100, 100))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
    // a target of another shape around the same centre faces the same way
    expect(facingSides(box(0, 0, 1000, 100), box(925, 175, 50, 150))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
  });

  test("on a tie across and down the arrow runs across", () => {
    // centres 300 apart on both axes
    expect(facingSides(from, box(300, 300))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
    expect(facingSides(from, box(-300, 300))).toEqual({
      sourceHandle: "left",
      targetHandle: "right",
    });
    expect(facingSides(from, box(300, -300))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
    expect(facingSides(from, box(-300, -300))).toEqual({
      sourceHandle: "left",
      targetHandle: "right",
    });
  });

  test("straight above or below goes vertical; on one centre the arrow runs right", () => {
    expect(facingSides(from, box(0, 300))).toEqual({ sourceHandle: "bottom", targetHandle: "top" });
    expect(facingSides(from, box(0, -300))).toEqual({
      sourceHandle: "top",
      targetHandle: "bottom",
    });
    expect(facingSides(from, box(-50, -50, 300, 200))).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
    expect(facingSides(from, from)).toEqual({ sourceHandle: "right", targetHandle: "left" });
  });

  test("boxes that overlap face by their centres as well", () => {
    // a small node inside a large one, near its left edge
    const large = box(0, 0, 400, 400);
    expect(facingSides(large, box(10, 150, 20, 20))).toEqual({
      sourceHandle: "left",
      targetHandle: "right",
    });
    expect(facingSides(box(10, 150, 20, 20), large)).toEqual({
      sourceHandle: "right",
      targetHandle: "left",
    });
    // two nodes that overlap, the second one further down than to the right
    expect(facingSides(box(0, 0, 200, 200), box(40, 100, 200, 200))).toEqual({
      sourceHandle: "bottom",
      targetHandle: "top",
    });
  });

  test("the arrow back faces the same two sides, swapped, unless the centres are one", () => {
    const targets = [
      box(400, 20),
      box(-400, -20),
      box(30, 300),
      box(-30, -300),
      box(910, -40),
      box(300, 300),
      box(300, -300),
      box(0, 300),
    ];
    for (const target of targets) {
      const there = facingSides(from, target);
      expect(facingSides(target, from)).toEqual({
        sourceHandle: there.targetHandle,
        targetHandle: there.sourceHandle,
      });
    }
  });
});
