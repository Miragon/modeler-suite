import { describe, expect, it } from "vitest";
import { Topology } from "../index.js";
import { SAMPLE_DOCUMENT } from "../sample.js";
import type { InteractionMode, TeamNode, TeamType } from "../types.js";
import { teamTopologiesNotation } from "./index.js";

const SAMPLE = Topology.of(SAMPLE_DOCUMENT).text();

function outlineLines(text: string, title: string): readonly string[] {
  const section = teamTopologiesNotation
    .outline(text)
    .sections.find((candidate) => candidate.title === title);
  return section?.lines ?? [];
}

/** A box on the canvas: x, y, width, height. */
type Bounds = readonly [number, number, number, number];

const placed = ([x, y, width, height]: Bounds) => ({ position: { x, y }, size: { width, height } });

const team = (label: string, type: TeamType, bounds: Bounds): TeamNode => ({
  id: label,
  type,
  label,
  ...placed(bounds),
});

/** The outline's line on one interaction between these teams. */
function interactionLine(
  teams: readonly TeamNode[],
  mode: InteractionMode,
  bounds: Bounds,
): string | undefined {
  const text = Topology.of({
    ...Topology.empty().document,
    nodes: teams,
    interactions: [{ id: "int", mode, ...placed(bounds) }],
  }).text();
  return outlineLines(text, "Interactions")[0];
}

describe("the notation's reading of a diagram", () => {
  it("names the teams by type and each interaction with the teams it connects", () => {
    expect(outlineLines(SAMPLE, "Teams")).toContain(
      "Stream-aligned: Checkout & Payments, Product Discovery, Order Fulfilment",
    );
    const interactions = outlineLines(SAMPLE, "Interactions");
    expect(interactions).toHaveLength(SAMPLE_DOCUMENT.interactions.length);
    expect(interactions).toContain(
      "Collaboration between Checkout & Payments and Fraud Detection (fraud rules)",
    );
    expect(teamTopologiesNotation.findings(SAMPLE)).toEqual([]);
    expect(teamTopologiesNotation.outline(SAMPLE).sections.map(({ title }) => title)).toEqual([
      "Teams",
      "Interactions",
    ]);
  });

  it("reports what the schema refuses, and text that is no JSON", () => {
    const broken = SAMPLE.replace('"stream-aligned"', '"no-such-type"');
    expect(teamTopologiesNotation.findings(broken)).toEqual([
      expect.objectContaining({
        code: "team-type-unknown",
        severity: "error",
        message: expect.stringMatching(/^nodes\[\d+\]\.type: /),
      }),
    ]);
    expect(teamTopologiesNotation.findings("{ not json").map(({ code }) => code)).toEqual(
      expect.arrayContaining(["json-unreadable"]),
    );
  });

  it("reads an empty text as an empty diagram, without findings", () => {
    expect(teamTopologiesNotation.findings("")).toEqual([]);
    expect(teamTopologiesNotation.outline("").sections).toEqual([]);
  });

  it("names a team without a label as unnamed, instead of leaving a gap", () => {
    const sample = Topology.parse(SAMPLE).document;
    const unnamed = sample.nodes.find((node) => node.type === "stream-aligned");
    const text = Topology.of({
      ...sample,
      nodes: sample.nodes.map((node) => (node === unnamed ? { ...node, label: "" } : node)),
    }).text();
    expect(outlineLines(text, "Teams")).toContain(
      "Stream-aligned: (unnamed team), Product Discovery, Order Fulfilment",
    );
  });

  describe("of an interaction", () => {
    const lane = team("Checkout", "stream-aligned", [0, 0, 600, 100]);
    const platform = team("Platform", "platform", [0, 150, 600, 260]);
    const runtime = team("Runtime", "platform", [40, 300, 240, 90]);
    const maps = team("Maps", "platform", [320, 300, 240, 90]);
    const grouping = [lane, platform, runtime, maps];

    it("leaves out a team drawn around another one", () => {
      expect(interactionLine(grouping, "collaboration", [260, 320, 80, 40])).toBe(
        "Collaboration between Runtime and Maps",
      );
      expect(interactionLine(grouping, "x-as-a-service", [260, 90, 80, 80])).toBe(
        "X-as-a-Service between Checkout and Platform",
      );
    });

    it("names the lanes a platform serves through the stack over the one it is drawn next to", () => {
      const lanes = ["Search", "Orders", "Pick and Pack"].map((label, row) =>
        team(label, "stream-aligned", [0, row * 126 - 378, 600, 96]),
      );
      const service = [260, 90, 80, 80] as const;
      expect(interactionLine([...lanes, lane, platform], "x-as-a-service", service)).toBe(
        "X-as-a-Service between Checkout and Platform, also for Pick and Pack, Orders and Search stacked above",
      );
      expect(interactionLine([lanes[2]!, lane, platform], "x-as-a-service", service)).toBe(
        "X-as-a-Service between Checkout and Platform, also for Pick and Pack stacked above",
      );
      expect(interactionLine([...lanes, lane, platform], "collaboration", service)).toBe(
        "Collaboration between Checkout and Platform",
      );
    });

    it("names the two teams of a gap it lies in", () => {
      expect(interactionLine([lane, platform], "x-as-a-service", [260, 110, 80, 30])).toBe(
        "X-as-a-Service between Checkout and Platform",
      );
    });

    it("names the upper or left team first, whatever the file's order", () => {
      expect(interactionLine([maps, runtime], "facilitating", [260, 320, 80, 40])).toBe(
        "Facilitating between Runtime and Maps",
      );
    });

    it("says so where it lies on one team only", () => {
      expect(interactionLine(grouping, "facilitating", [20, 330, 40, 40])).toBe(
        "Facilitating on Runtime only",
      );
    });

    it("names every team of a crowd, and no team where it lies on and between none", () => {
      expect(interactionLine(grouping, "collaboration", [100, 90, 300, 220])).toBe(
        "Collaboration between Checkout and Maps and Runtime",
      );
      expect(interactionLine([lane], "collaboration", [0, 900, 40, 40])).toBe("Collaboration");
    });
  });
});
