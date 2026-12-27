import { describe, expect, it } from "vitest";
import { Topology, createTextAnnotation } from "@miragon/team-topologies-schema-model";
import { confluenceNotation } from "../src/notation.js";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const SAMPLE_DOCUMENT = Topology.parse(teamTopologiesNotation.exampleText).document;

const SAMPLE = Topology.of(SAMPLE_DOCUMENT).text();

describe("the Team Topologies notation in Confluence", () => {
  it("refuses nothing in the example", () => {
    expect(confluenceNotation.findings(SAMPLE)).toEqual([]);
  });

  it("refuses what the schema refuses, with its place in the text", () => {
    const broken = SAMPLE.replace('"stream-aligned"', '"no-such-type"');
    expect(confluenceNotation.findings(broken)).toEqual([
      expect.stringMatching(/^line \d+, column \d+: nodes\[\d+\]\.type: /),
    ]);
  });

  it("refuses text that is no JSON", () => {
    expect(confluenceNotation.findings('{ "version": 3, "nodes": [')).not.toEqual([]);
  });

  it("saves a diagram whose annotation only loses its connector", () => {
    const pinnedToNothing = createTextAnnotation({ x: 0, y: 0 }, { attachedTo: "gone" });
    const pinnedToAnnotation = createTextAnnotation(
      { x: 0, y: 60 },
      { attachedTo: pinnedToNothing.id },
    );
    const text = Topology.of({
      ...SAMPLE_DOCUMENT,
      annotations: [pinnedToNothing, pinnedToAnnotation],
    }).text();
    expect(confluenceNotation.findings(text)).toEqual([]);
  });
});
