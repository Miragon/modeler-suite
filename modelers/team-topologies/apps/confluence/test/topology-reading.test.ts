import { describe, expect, it } from "vitest";
import { SAMPLE_DOCUMENT, serializeDocument } from "@miragon/team-topologies-schema-model";
import { TopologyReading } from "../src/topology-reading.js";

const SAMPLE = serializeDocument(SAMPLE_DOCUMENT);

describe("TopologyReading", () => {
  it("names the teams by type and each interaction with the teams its shape lies on", () => {
    const reading = new TopologyReading(SAMPLE);
    expect(reading.teams()).toContain(
      "Stream-aligned: Checkout & Payments, Product Discovery, Order Fulfilment",
    );
    expect(reading.interactions()).toHaveLength(SAMPLE_DOCUMENT.interactions.length);
    expect(reading.interactions()).toContain(
      "Collaboration between Checkout & Payments and Fraud Detection (fraud rules)",
    );
    expect(reading.findings()).toEqual([]);
    expect(reading.outline().sections.map((section) => section.title)).toEqual([
      "Teams",
      "Interactions",
    ]);
  });

  it("reports what the schema refuses, and text that is no JSON", () => {
    const broken = SAMPLE.replace('"stream-aligned"', '"no-such-type"');
    expect(new TopologyReading(broken).findings()).toEqual([
      expect.stringMatching(/^nodes\.\d+\.type: /),
    ]);
    expect(new TopologyReading("{ not json").findings()).toHaveLength(1);
  });
});
