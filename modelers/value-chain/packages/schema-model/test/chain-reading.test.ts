import { describe, expect, it } from "vitest";
import { valueChainNotation } from "../src/notation/index.js";

const PORTER = valueChainNotation.exampleText;

const linesOf = (text: string, title: string) =>
  valueChainNotation.outline(text).sections.find((section) => section.title === title)?.lines ?? [];
const steps = (text: string) => linesOf(text, "Steps along the chain");

describe("the outline of a value chain", () => {
  it("names the steps left to right with their sub-steps, and the organizational units", () => {
    expect(steps(PORTER)).toEqual([
      "Inbound Logistics",
      "Operations: Assembly, Testing",
      "Outbound Logistics",
      "Marketing & Sales",
      "Service",
    ]);
    expect(linesOf(PORTER, "Organizational units")).toEqual(["Entwicklung: Testing"]);
    expect(valueChainNotation.findings(PORTER)).toEqual([]);
  });

  it("reads an empty text as an empty chain, and reports what the schema refuses", () => {
    expect(valueChainNotation.findings("")).toEqual([]);
    expect(valueChainNotation.outline("").sections).toEqual([]);
    expect(valueChainNotation.outline("{ not json").sections).toEqual([]);
    expect(valueChainNotation.findings('{ "schemaVersion": "x" }')).not.toEqual([]);
    expect(valueChainNotation.findings("{ not json").map(({ code }) => code)).toContain(
      "json-unreadable",
    );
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
    const lines = steps(JSON.stringify(document));
    expect(lines).toContain("Operations: Assembly (Welding, Painting), Testing");
    expect(lines).toContain("Loop A: Loop B");
  });
});
