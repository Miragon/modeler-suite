import { describe, expect, it } from "vitest";
import { parseWorkspace } from "@miragon/c4-dsl";
import type { Diagnostic } from "@miragon/c4-schema-model";
import { WorkspaceProblems } from "../src/problems.js";

function diagnostic(
  fields: Partial<Diagnostic> & Pick<Diagnostic, "severity" | "line">,
): Diagnostic {
  return {
    code: "unknown-statement",
    message: "Couldn't read this statement.",
    range: { start: 0, end: 0 },
    column: 1,
    endLine: fields.line,
    endColumn: 1,
    rejects: false,
    anchor: "",
    ...fields,
  };
}

const TEXT = [
  "workspace {",
  "    model {",
  '        a = softwareSystem "A" "A system whose description runs on for quite a while longer than a row"',
  "        b -> a",
  "    }",
  "}",
].join("\n");

describe("WorkspaceProblems: findings", () => {
  it("lists errors first, then warnings, each in the order of the text, and leaves infos out", () => {
    const findings = new WorkspaceProblems(
      [
        diagnostic({ severity: "warning", line: 4, message: "W4" }),
        diagnostic({ severity: "info", line: 1, message: "I1" }),
        diagnostic({ severity: "error", line: 4, message: "E4" }),
        diagnostic({ severity: "error", line: 2, message: "E2" }),
      ],
      TEXT,
    ).findings();
    expect(findings.map((finding) => [finding.severity, finding.message])).toEqual([
      ["error", "E2"],
      ["error", "E4"],
      ["warning", "W4"],
    ]);
  });

  it("places a row by its line and statement, cut to the row's width", () => {
    const [third, fourth] = new WorkspaceProblems(
      [diagnostic({ severity: "warning", line: 4 }), diagnostic({ severity: "warning", line: 3 })],
      TEXT,
    ).findings();
    expect(third).toMatchObject({
      line: 3,
      text: 'a = softwareSystem "A" "A system whose description runs on…',
    });
    expect(fourth).toMatchObject({ line: 4, text: "b -> a" });
    expect(
      new WorkspaceProblems([diagnostic({ severity: "error", line: 9 })], TEXT).findings()[0],
    ).toMatchObject({
      line: 9,
      text: undefined,
    });
  });

  it("names the element a click on the row reveals", () => {
    const [finding] = new WorkspaceProblems(
      [diagnostic({ severity: "warning", line: 3, elementId: "a" })],
      TEXT,
    ).findings();
    expect(finding?.elementId).toBe("a");
  });

  it("reads the parser's own findings: an unresolved reference is a compatibility error", () => {
    const parse = parseWorkspace(`${TEXT}\n`);
    const findings = new WorkspaceProblems(parse.diagnostics, parse.text).findings();
    expect(findings.length).toBeGreaterThan(0);
    expect(findings[0]).toMatchObject({ severity: "error", line: 4, text: "b -> a" });
  });
});

describe("openedWithProblemsText", () => {
  it("counts errors and warnings and names the pill (guide §9)", () => {
    expect(WorkspaceProblems.openedWithProblemsText({ errors: 0, warnings: 1 }, "1 problem")).toBe(
      "Opened with 1 warning. Details under “1 problem” bottom left.",
    );
    expect(WorkspaceProblems.openedWithProblemsText({ errors: 2, warnings: 1 }, "3 problems")).toBe(
      "Opened with 2 errors and 1 warning. Details under “3 problems” bottom left.",
    );
  });
});
