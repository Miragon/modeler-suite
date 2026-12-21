import { describe, expect, it } from "vitest";
import { TopologyCanvas } from "./topology-canvas";

describe("topologyFindings", () => {
  it("places a warning on its element by the element's label", () => {
    const findings = TopologyCanvas.findingsOf(
      [{ message: "Its connector was dropped.", elementId: "ann_1" }],
      (id) => (id === "ann_1" ? "  Why platform?  " : undefined),
    );

    expect(findings).toEqual([
      { message: "Its connector was dropped.", elementId: "ann_1", location: "“Why platform?”" },
    ]);
  });

  it("names no place for an unlabelled or unknown element, or a warning without one", () => {
    const findings = TopologyCanvas.findingsOf(
      [
        { message: "Gone.", elementId: "ann_gone" },
        { message: "Unlabelled.", elementId: "ann_blank" },
        { message: "Nowhere." },
      ],
      (id) => (id === "ann_blank" ? " " : undefined),
    );

    expect(findings).toEqual([
      { message: "Gone.", elementId: "ann_gone" },
      { message: "Unlabelled.", elementId: "ann_blank" },
      { message: "Nowhere." },
    ]);
  });
});
