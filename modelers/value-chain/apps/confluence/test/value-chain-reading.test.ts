import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ValueChainReading } from "../src/value-chain-reading.js";

const PORTER = readFileSync(new URL("../../../example/porter.vc.json", import.meta.url), "utf8");

describe("ValueChainReading", () => {
  it("names the steps left to right with their sub-steps, and the organizational units", () => {
    const reading = new ValueChainReading(PORTER);
    expect(reading.steps()).toEqual([
      "Inbound Logistics",
      "Operations: Assembly, Testing",
      "Outbound Logistics",
      "Marketing & Sales",
      "Service",
    ]);
    expect(reading.organizationalUnits()).toEqual(["Entwicklung: Testing"]);
    expect(reading.findings()).toEqual([]);
  });

  it("reads an empty text as an empty chain, and reports what the schema refuses", () => {
    expect(new ValueChainReading("").findings()).toEqual([]);
    expect(new ValueChainReading("").outline().sections).toEqual([]);
    expect(new ValueChainReading('{ "schemaVersion": "x" }').findings()).not.toEqual([]);
    expect(new ValueChainReading("{ not json").findings()).toHaveLength(1);
  });
});
