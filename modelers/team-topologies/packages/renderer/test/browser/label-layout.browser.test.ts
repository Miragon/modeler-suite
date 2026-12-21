import { afterEach, describe, test } from "vitest";
import type { Modeler } from "@miragon/team-topologies-renderer";
import { type TtDocument, Topology } from "@miragon/team-topologies-schema-model";
import {
  LONG_ANNOTATION_TEXT,
  drawnLabelLines,
  expectFilledLikeATextBox,
  renderedModeler,
} from "./support/label-lines.js";

const teardowns: Array<() => void> = [];

afterEach(() => {
  for (const destroy of teardowns.splice(0)) destroy();
});

function rendered(document: TtDocument): Modeler {
  const { modeler, destroy } = renderedModeler(document);
  teardowns.push(destroy);
  return modeler;
}

describe("a label wraps by the widths of its glyphs", () => {
  test("an annotation's text fills its box's width", () => {
    const modeler = rendered({
      ...Topology.empty().document,
      annotations: [
        {
          id: "ann_long",
          text: LONG_ANNOTATION_TEXT,
          position: { x: 40, y: 40 },
          size: { width: 200, height: 110 },
        },
      ],
    });
    expectFilledLikeATextBox(drawnLabelLines(modeler, "ann_long"), 200 - 16);
  });

  test("an annotation of wide capitals stays inside its box", () => {
    const modeler = rendered({
      ...Topology.empty().document,
      annotations: [
        {
          id: "ann_capitals",
          text: "MMMM WWWW QQQQ MMMM WWWW QQQQ MMMM WWWW QQQQ MMMM WWWW QQQQ MMMM WWWW",
          position: { x: 40, y: 40 },
          size: { width: 200, height: 110 },
        },
      ],
    });
    expectFilledLikeATextBox(drawnLabelLines(modeler, "ann_capitals"), 200 - 16);
  });

  test("a team's bold label fills its box between the insets", () => {
    const modeler = rendered({
      ...Topology.empty().document,
      nodes: [
        {
          id: "team_long",
          type: "stream-aligned",
          label: "Customer Accounts, Settlement and Reconciliation for all Regional Markets",
          position: { x: 40, y: 40 },
          size: { width: 240, height: 96 },
        },
      ],
    });
    expectFilledLikeATextBox(drawnLabelLines(modeler, "team_long"), 240 - 2 * 10);
  });

  test("a flow's letter-spaced label stays on the shaft", () => {
    const modeler = rendered({
      ...Topology.empty().document,
      flows: [
        {
          id: "flow_long",
          position: { x: 40, y: 40 },
          size: { width: 300, height: 56 },
          label: "Flow of change from discovery through checkout to fulfilment and returns",
        },
      ],
    });
    const arrowHeadWidth = Math.min(300 * 0.16, 56 * 1.1);
    expectFilledLikeATextBox(drawnLabelLines(modeler, "flow_long"), 300 - arrowHeadWidth - 2 * 10);
  });
});
