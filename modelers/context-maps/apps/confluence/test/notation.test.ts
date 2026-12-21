import { describe, expect, it } from "vitest";
import { serializeDocumentText, parseDocumentText } from "@miragon/context-maps-schema-model";
import { confluenceNotation } from "../src/notation.js";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

const SAMPLE = serializeDocumentText(SAMPLE_DOCUMENT);

describe("the Context Maps notation in Confluence", () => {
  it("refuses nothing in the example", () => {
    expect(confluenceNotation.findings(SAMPLE)).toEqual([]);
  });

  it("refuses what the schema refuses", () => {
    const broken = SAMPLE.replace('"shared-kernel"', '"no-such-pattern"');
    expect(confluenceNotation.findings(broken)).toEqual([
      expect.stringMatching(/^relationships\.\d+\.pattern: /),
    ]);
  });

  it("refuses a relationship to a context that is not on the map", () => {
    const document = JSON.parse(SAMPLE) as { relationships: { id: string; to: string }[] };
    const first = document.relationships[0];
    if (first) first.to = "gone";
    expect(confluenceNotation.findings(JSON.stringify(document))).toEqual([
      `relationship ${first?.id}: References unknown context "gone".`,
    ]);
  });

  it("saves a map the thirteen rules only advise on", () => {
    const advised = SAMPLE.replace(
      '"pattern": "customer-supplier",\n      "upstreamRoles": [\n        "PL"\n      ],',
      '"pattern": "customer-supplier",\n      "downstreamRoles": [\n        "ACL"\n      ],',
    );
    expect(advised).not.toBe(SAMPLE);
    expect(confluenceNotation.findings(advised)).toEqual([]);
  });
});
