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

  it("names sub-steps at every depth, left to right, and steps in a cycle of sub-steps", () => {
    const document = JSON.parse(PORTER) as {
      elements: {
        id: string;
        name: string;
        elementType: string;
        bounds: { x: number; y: number };
      }[];
      connections: { connectionType: string; id: string; source: string; target: string }[];
    };
    const assembly = document.elements.find((element) => element.id === "step-assembly");
    if (!assembly) throw new Error("Porter's example has no Assembly");
    const step = (id: string, name: string, x: number) => ({
      ...assembly,
      id,
      name,
      bounds: { ...assembly.bounds, x, y: assembly.bounds.y + 400 },
    });
    const template = document.connections.find(
      (connection) => connection.connectionType === "hierarchy",
    );
    if (!template) throw new Error("Porter's example has no sub-step");
    const hierarchy = (id: string, source: string, target: string) => ({
      ...template,
      id,
      source,
      target,
    });
    document.elements.push(
      step("step-painting", "Painting", 900),
      step("step-welding", "Welding", 800),
      step("step-loop-a", "Loop A", 1000),
      step("step-loop-b", "Loop B", 1100),
    );
    document.connections.push(
      hierarchy("hier-painting", "step-assembly", "step-painting"),
      hierarchy("hier-welding", "step-assembly", "step-welding"),
      hierarchy("hier-loop-a", "step-loop-a", "step-loop-b"),
      hierarchy("hier-loop-b", "step-loop-b", "step-loop-a"),
    );
    const steps = new ValueChainReading(JSON.stringify(document)).steps();
    expect(steps).toContain("Operations: Assembly (Welding, Painting), Testing");
    expect(steps).toContain("Loop A: Loop B");
  });
});
