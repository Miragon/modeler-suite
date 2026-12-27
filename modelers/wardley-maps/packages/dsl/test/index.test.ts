import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import * as builtModule from "@miragon/wardley-dsl";
import { PARSE_DIAGNOSTIC_CODES } from "../src/index.js";

// The package as npm installs it: its exports resolve to dist/ (npm run wardley-maps build first).
const builtCommonJs = createRequire(import.meta.url)("@miragon/wardley-dsl") as typeof builtModule;
const builtTypes = readFileSync(new URL("../dist/index.d.ts", import.meta.url), "utf8");

const MAP = "title T\ncomponent Kettle [0.5, 0.5]\nKettle -> Ghost\n";

describe.each([
  ["ES module", builtModule],
  ["CommonJS", builtCommonJs],
])("the built %s entry", (_format, built) => {
  it("exports the list of diagnostic codes", () => {
    expect(built.PARSE_DIAGNOSTIC_CODES).toEqual(PARSE_DIAGNOSTIC_CODES);
  });

  it("exports parseDSLWithSourceMap, whose diagnostics carry their code", () => {
    const { diagnostics, sourceMap } = built.parseDSLWithSourceMap(MAP);
    expect(diagnostics).toEqual([
      {
        line: 3,
        message: 'Link: "Ghost" not found',
        text: "Kettle -> Ghost",
        code: "link-element-not-found",
      },
    ]);
    expect(sourceMap.primaryLineOf.get("element:cmp_kettle")).toBe(2);
    expect(sourceMap.passthrough).toEqual([{ line: 3, isComment: false }]);
  });
});

describe("the built type declarations", () => {
  it.each([
    "PARSE_DIAGNOSTIC_CODES",
    "parseDSLWithSourceMap",
    "type ParseDiagnostic",
    "type ParseDiagnosticCode",
    "type SourceMap",
    "type UrlReferenceHint",
  ])("export %s", (name) => {
    const exported = [
      ...builtTypes.matchAll(/^export (?:type )?\{([^}]*)\}(?: from "[^"]+")?;$/gm),
    ].flatMap(([statement, names]) =>
      names!
        .split(",")
        .map((each) => (statement.startsWith("export type") ? "type " : "") + each.trim()),
    );
    expect(exported).toContain(name);
  });
});
