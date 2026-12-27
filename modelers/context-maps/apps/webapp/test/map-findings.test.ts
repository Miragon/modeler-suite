import { describe, expect, it } from "vitest";
import { serializeDocumentText, type CmDocument } from "@miragon/context-maps-schema-model";
import { CONTEXT_MAPS_WEB_NOTATION, MapFindings } from "../src/map-findings";

const context = (id: string, label: string) => ({
  id,
  label,
  position: { x: 0, y: 0 },
  size: { width: 200, height: 110 },
});

const MAP: CmDocument = {
  version: 1,
  title: "Findings",
  contexts: [context("ordering", "Ordering"), context("billing", "Billing")],
  relationships: [
    {
      id: "rel_cs",
      from: "ordering",
      to: "billing",
      pattern: "customer-supplier",
      downstreamRoles: ["ACL"],
    },
    {
      id: "rel_partner",
      from: "billing",
      to: "ordering",
      pattern: "partnership",
      upstreamRoles: ["OHS"],
    },
  ],
};

describe("MapFindings.all", () => {
  it("lists errors before warnings, each placed on its relationship's ends", () => {
    expect(new MapFindings(MAP).all()).toEqual([
      {
        severity: "error",
        message: expect.stringContaining("one relationship"),
        location: "“Billing” ↔ “Ordering”",
        elementId: "rel_partner",
      },
      {
        severity: "error",
        message: expect.stringContaining("symmetric partnership"),
        location: "“Billing” ↔ “Ordering”",
        elementId: "rel_partner",
      },
      {
        severity: "warning",
        message: expect.stringContaining("ACL"),
        location: "“Ordering” → “Billing”",
        elementId: "rel_cs",
      },
    ]);
  });

  it("finds nothing in a clean map", () => {
    expect(new MapFindings({ ...MAP, relationships: [] }).all()).toEqual([]);
  });

  it("are the web notation's findings in the map's text", () => {
    expect(CONTEXT_MAPS_WEB_NOTATION.findings(serializeDocumentText(MAP))).toEqual(
      new MapFindings(MAP).all(),
    );
    expect(CONTEXT_MAPS_WEB_NOTATION.findings("{")).toEqual([]);
  });
});

describe("import notes", () => {
  it("are warnings placed in the file they came from", () => {
    expect(MapFindings.importNotes("shop.cml", ["Unknown role"])).toEqual([
      { severity: "warning", message: "Unknown role", location: "shop.cml" },
    ]);
  });
});
