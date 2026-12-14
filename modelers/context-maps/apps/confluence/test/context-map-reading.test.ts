import { describe, expect, it } from "vitest";
import { SAMPLE_DOCUMENT, serializeDocumentText } from "@miragon/context-maps-schema-model";
import { ContextMapReading } from "../src/context-map-reading.js";

const SAMPLE = serializeDocumentText(SAMPLE_DOCUMENT);

describe("ContextMapReading", () => {
  it("names the bounded contexts and the relationships with their patterns and roles", () => {
    const reading = new ContextMapReading(SAMPLE);
    expect(reading.contexts()).toContain("User Access (Generic Subdomain, team Platform Team)");
    expect(reading.relationships()).toContain(
      "User Access (Open Host Service) → CfP Management (Anticorruption Layer): Upstream-Downstream",
    );
    expect(reading.relationships()).toContain(
      "CfP Management and Submission Handling: Shared Kernel",
    );
    expect(reading.findings()).toEqual([]);
  });

  it("reports what the schema refuses", () => {
    const broken = SAMPLE.replace('"shared-kernel"', '"no-such-pattern"');
    expect(new ContextMapReading(broken).findings()).toEqual([
      expect.stringMatching(/^relationships\.\d+\.pattern: /),
    ]);
  });

  it("reports a relationship to a context that is not on the map", () => {
    const document = JSON.parse(SAMPLE) as { relationships: { id: string; to: string }[] };
    const first = document.relationships[0];
    if (first) first.to = "gone";
    expect(new ContextMapReading(JSON.stringify(document)).findings()).toEqual([
      `relationship ${first?.id}: References unknown context "gone".`,
    ]);
  });
});
