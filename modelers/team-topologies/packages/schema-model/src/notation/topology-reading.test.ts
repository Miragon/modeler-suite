import { describe, expect, it } from "vitest";
import { Topology } from "../index.js";
import { SAMPLE_DOCUMENT } from "../sample.js";
import { teamTopologiesNotation } from "./index.js";

const SAMPLE = Topology.of(SAMPLE_DOCUMENT).text();

function outlineLines(text: string, title: string): readonly string[] {
  const section = teamTopologiesNotation
    .outline(text)
    .sections.find((candidate) => candidate.title === title);
  return section?.lines ?? [];
}

describe("the notation's reading of a diagram", () => {
  it("names the teams by type and each interaction with the teams its shape lies on", () => {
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
});
