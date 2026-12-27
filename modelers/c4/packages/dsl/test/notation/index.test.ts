import { describe, expect, it, test } from "vitest";
import {
  notationConformanceCases,
  registerMergeConformance,
} from "@miragon/modeler-api/conformance";
import { c4Notation } from "../../src/notation/index.js";
import { C4_MERGE_FIXTURES } from "./merge-fixtures.js";

const WORKSPACE = [
  'workspace "Shop" {',
  "    model {",
  '        customer = person "Customer"',
  '        shop = softwareSystem "Shop" {',
  '            web = container "Web App"',
  "        }",
  '        customer -> shop "Buys from"',
  "    }",
  "    views {",
  '        systemContext shop "Context" {',
  "            include *",
  "        }",
  "    }",
  "}",
  "",
].join("\n");

describe("the C4 notation", () => {
  for (const notationCase of notationConformanceCases()) {
    it(`notation conformance: ${notationCase.name}`, () => notationCase.run(c4Notation));
  }

  it("inserts the example into a new workspace, not after it", () => {
    const newModel = c4Notation.newModelText("Shop");
    const inserted = c4Notation.withExampleInserted(newModel);
    expect(inserted.startsWith('workspace "Shop" {\n')).toBe(true);
    expect(inserted).not.toBe(newModel);
    expect(c4Notation.findings(inserted)).toEqual([]);
  });

  it("outlines the elements, the relationships written between them and the views", () => {
    expect(c4Notation.outline(WORKSPACE).sections).toEqual([
      {
        title: "Elements",
        lines: ["Person: Customer", "Software system: Shop", "Container: Web App (in Shop)"],
      },
      { title: "Relationships", lines: ["Customer → Shop: Buys from"] },
      { title: "Views", lines: ["System Context diagram for Shop"] },
    ]);
  });

  it("reports a reference to nothing as an error with its code and range", () => {
    const text = WORKSPACE.replace('customer -> shop "Buys from"', 'customer -> nowhere "Buys"');
    expect(c4Notation.findings(text)).toEqual([
      expect.objectContaining({
        code: "unresolved-reference",
        severity: "error",
        line: 7,
        column: expect.any(Number),
        endLine: 7,
      }),
    ]);
  });

  it("reports a view it keeps for Structurizr, an info of the parser, as no finding", () => {
    const text = WORKSPACE.replace(
      "    views {",
      '    views {\n        dynamic * "Flow" {\n            customer -> shop\n        }',
    );
    expect(c4Notation.findings(text)).toEqual([]);
  });
});

// The merge an IDE host (Orca) calls when an agent writes the file under the user's unsaved edits.
describe("C4 merges an outside write into a draft", () => {
  registerMergeConformance(c4Notation.merge, C4_MERGE_FIXTURES, test);
});
