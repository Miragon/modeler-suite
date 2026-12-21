import { describe, expect, it, test } from "vitest";
import { isMergeConflict } from "@miragon/modeler-api";
import {
  notationConformanceCases,
  registerMergeConformance,
} from "@miragon/modeler-api/conformance";
import { parseDocumentText, serializeDocumentText } from "@miragon/context-maps-schema-model";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { CONTEXT_MAP_MERGE_FIXTURES } from "../support/merge-fixtures.js";

const NEW_MAP = contextMapsNotation.newModelText("New context map");
const EXAMPLE = contextMapsNotation.exampleText;

describe("the Context Maps notation", () => {
  for (const notationCase of notationConformanceCases()) {
    it(`notation conformance: ${notationCase.name}`, () => notationCase.run(contextMapsNotation));
  }

  it("draws the map light only until the joint dark-mode release (guide §13.3)", () => {
    expect(contextMapsNotation.themes).toEqual(["light"]);
  });

  it("outlines the bounded contexts and the relationships with their patterns and roles", () => {
    const lines = contextMapsNotation.outline(EXAMPLE).sections;
    expect(lines.map((section) => section.title)).toEqual(["Bounded contexts", "Relationships"]);
    expect(lines[0]!.lines).toContain("User Access (Generic Subdomain, team Platform Team)");
    expect(lines[1]!.lines).toContain(
      "User Access (Open Host Service) → CfP Management (Anticorruption Layer): Upstream-Downstream",
    );
    expect(lines[1]!.lines).toContain("CfP Management and Submission Handling: Shared Kernel");
  });

  it("reports what the schema refuses at the value, with its code", () => {
    const text = EXAMPLE.replace('"x": 340', '"x": "left"');
    expect(contextMapsNotation.findings(text)).toEqual([
      expect.objectContaining({
        code: "value-unreadable",
        severity: "error",
        line: text.slice(0, text.indexOf('"x": "left"')).split("\n").length,
        message: expect.stringMatching(/^contexts\.1\.position\.x: /),
      }),
    ]);
  });

  it("reports a rule's finding with the rule as its code, on the relationship's lines", () => {
    const text = EXAMPLE.replace(
      '"pattern": "customer-supplier",\n      "upstreamRoles": [\n        "PL"\n      ],',
      '"pattern": "customer-supplier",\n      "downstreamRoles": [\n        "ACL"\n      ],',
    );
    const [finding, ...rest] = contextMapsNotation.findings(text);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ code: "protect-or-cooperate", severity: "warning" });
    expect(finding!.endLine).toBeGreaterThan(finding!.line);
  });

  it("reads an empty file as an empty map", () => {
    expect(contextMapsNotation.findings("")).toEqual([]);
  });
});

describe("the example", () => {
  it("and a new map are canonical map texts ending in one line break", () => {
    for (const text of [NEW_MAP, EXAMPLE]) {
      const parsed = parseDocumentText(text);
      if (!parsed.ok) throw new Error(parsed.error);
      expect(serializeDocumentText(parsed.document)).toBe(text);
    }
  });

  it("goes into a map with its title and its unknown keys kept", () => {
    const text = JSON.stringify({
      version: 1,
      title: "Our landscape",
      "x-owner": "platform",
      contexts: [],
      relationships: [],
    });
    const inserted = contextMapsNotation.withExampleInserted(text);
    const parsed = parseDocumentText(inserted);
    if (!parsed.ok) throw new Error(parsed.error);
    expect(parsed.document.title).toBe("Our landscape");
    expect(parsed.document.contexts).toHaveLength(6);
    expect(inserted).toContain('"x-owner": "platform"');
  });

  it("fills an empty file and keeps a CRLF file's line breaks", () => {
    expect(contextMapsNotation.withExampleInserted("")).not.toBe("");
    const crlf = contextMapsNotation.withExampleInserted(NEW_MAP.replace(/\n/g, "\r\n"));
    expect(crlf.includes("\r\n")).toBe(true);
    expect(/[^\r]\n/.test(crlf)).toBe(false);
  });

  it("never replaces content or broken text", () => {
    expect(contextMapsNotation.withExampleInserted(EXAMPLE)).toBe(EXAMPLE);
    expect(contextMapsNotation.withExampleInserted("{ broken")).toBe("{ broken");
  });
});

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe("Context Maps merges an outside write into a draft", () => {
  registerMergeConformance(contextMapsNotation.merge, CONTEXT_MAP_MERGE_FIXTURES, test);

  it("refuses a text that is no context map", () => {
    let conflict: unknown;
    try {
      contextMapsNotation.merge(NEW_MAP, "{ broken", NEW_MAP);
    } catch (error) {
      conflict = error;
    }
    expect(isMergeConflict(conflict)).toBe(true);
  });
});
