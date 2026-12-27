import { describe, expect, it } from "vitest";
import { Topology } from "@miragon/team-topologies-schema-model";
import { TopologyFile } from "./json";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const SAMPLE_DOCUMENT = Topology.parse(teamTopologiesNotation.exampleText).document;

describe("json import", () => {
  it("opens a serialized diagram", () => {
    const result = TopologyFile.parseText(Topology.of(SAMPLE_DOCUMENT).text(true));
    expect(result.ok).toBe(true);
  });

  it("opens an empty diagram and a header-only document", () => {
    expect(TopologyFile.parseText(Topology.of(Topology.empty().document).text(true)).ok).toBe(true);
    expect(TopologyFile.parseText(JSON.stringify({ version: 1, title: "Draft" })).ok).toBe(true);
  });

  it("rejects text that is not JSON as unreadable", () => {
    const result = TopologyFile.parseText("not json at all");
    expect(result).toMatchObject({ ok: false, reason: "unreadable" });
  });

  it("rejects JSON that is not a Team Topologies diagram", () => {
    expect(
      TopologyFile.parseText(
        JSON.stringify({ name: "my-package", version: "1.0.0", dependencies: {} }),
      ),
    ).toMatchObject({ ok: false, reason: "not-a-diagram" });
    expect(TopologyFile.parseText("[1, 2]")).toMatchObject({ ok: false, reason: "not-a-diagram" });
    expect(TopologyFile.parseText("null")).toMatchObject({ ok: false, reason: "not-a-diagram" });
    expect(TopologyFile.parseText('"text"')).toMatchObject({ ok: false, reason: "not-a-diagram" });
  });

  it("rejects a diagram that breaks the schema as invalid", () => {
    const result = TopologyFile.parseText(
      JSON.stringify({ version: 1, title: "x", nodes: [{ id: "a", type: "unknown-team" }] }),
    );
    expect(result).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("accepts the .tt, .ttm.json and .json file names", () => {
    expect(new TopologyFile(new File([], "team-topology.tt")).hasAcceptedName()).toBe(true);
    expect(new TopologyFile(new File([], "Online Shop.TTM.JSON")).hasAcceptedName()).toBe(true);
    expect(new TopologyFile(new File([], "export.json")).hasAcceptedName()).toBe(true);
    expect(new TopologyFile(new File([], "diagram.png")).hasAcceptedName()).toBe(false);
    expect(new TopologyFile(new File([], "notes.txt")).hasAcceptedName()).toBe(false);
  });
});
