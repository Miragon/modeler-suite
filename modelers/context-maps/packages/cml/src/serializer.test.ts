import { describe, expect, it } from "vitest";
import { parseCml } from "./parser.js";
import { serializeCml } from "./serializer.js";
import {
  ContextMap,
  type Relationship,
  parseDocumentText,
} from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

describe("serializeCml + round-trip", () => {
  it("emits a ContextMap block with contains and relationships", () => {
    const cml = serializeCml(SAMPLE_DOCUMENT);
    expect(cml).toContain("ContextMap ConferenceEventPlannerContextMap {");
    expect(cml).toContain("contains ");
    expect(cml).toContain("]->[");
    expect(cml).toContain("[SK]<->[SK]");
  });

  it("round-trips through CML preserving contexts and relationship patterns", () => {
    const cml = serializeCml(SAMPLE_DOCUMENT);
    const { document } = parseCml(cml);
    expect(document.contexts).toHaveLength(SAMPLE_DOCUMENT.contexts.length);

    const patternsBefore = SAMPLE_DOCUMENT.relationships.map((r) => r.pattern).sort();
    const patternsAfter = document.relationships.map((r) => r.pattern).sort();
    expect(patternsAfter).toEqual(patternsBefore);

    const report = ContextMap.of(document).validate();
    expect(report.errors).toEqual([]);
  });

  it("round-trips separate-ways via the comment marker", () => {
    const doc = structuredClone(SAMPLE_DOCUMENT);
    (doc.relationships as Relationship[]).push({
      id: "rel_sw",
      from: "ctx_auth",
      to: "ctx_notification",
      pattern: "separate-ways",
    });
    const { document } = parseCml(serializeCml(doc));
    const sw = document.relationships.filter((r) => r.pattern === "separate-ways");
    expect(sw).toHaveLength(1);
    expect(sw[0].from).toBe("CtxAuth");
    expect(sw[0].to).toBe("CtxNotification");
  });
});
