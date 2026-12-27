import { describe, expect, it, test } from "vitest";
import {
  notationConformanceCases,
  registerMergeConformance,
} from "@miragon/modeler-api/conformance";
import { Topology, createTeamNode } from "@miragon/team-topologies-schema-model";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { TEAM_TOPOLOGIES_MERGE_FIXTURES } from "./support/merge-fixtures";

describe("the Team Topologies notation", () => {
  for (const notationCase of notationConformanceCases()) {
    it(`notation conformance: ${notationCase.name}`, () =>
      notationCase.run(teamTopologiesNotation));
  }

  it("keeps the title and the elements of the text the example is inserted into", () => {
    const ownPlatform = Topology.of({
      ...Topology.empty("Platform teams").document,
      nodes: [createTeamNode("platform", { x: 0, y: 0 }, { label: "Own platform" })],
    }).text();
    const inserted = teamTopologiesNotation.withExampleInserted(ownPlatform);
    expect(teamTopologiesNotation.findings(inserted)).toEqual([]);
    const { title, nodes } = Topology.parse(inserted).document;
    expect(title).toBe("Platform teams");
    expect(nodes.map(({ label }) => label)).toEqual(
      expect.arrayContaining(["Own platform", "Cloud Platform"]),
    );
  });

  it("outlines the teams by type and each interaction with the teams it lies on", () => {
    const lines = teamTopologiesNotation
      .outline(teamTopologiesNotation.exampleText)
      .sections.flatMap((section) => section.lines);
    expect(lines).toContain(
      "Collaboration between Checkout & Payments and Fraud Detection (fraud rules)",
    );
  });
});

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe("Team Topologies merges an outside write into a draft", () => {
  registerMergeConformance(teamTopologiesNotation.merge, TEAM_TOPOLOGIES_MERGE_FIXTURES, test);
});
