import { describe, expect, it } from "vitest";
import { MAX_NESTING_DEPTH } from "../src/index.js";
import { valueChainNotation } from "../src/notation/index.js";

const EXAMPLE_DOCUMENT = valueChainNotation.exampleText;

/** The notation's findings of a text, each at its offset into the text and the length it marks. */
function documentProblems(text: string) {
  const lineStarts = [0];
  for (let index = text.indexOf("\n"); index !== -1; index = text.indexOf("\n", index + 1)) {
    lineStarts.push(index + 1);
  }
  const offsetOf = (line: number, column: number) => lineStarts[line - 1]! + column - 1;
  return valueChainNotation.findings(text).map((finding) => {
    const offset = offsetOf(finding.line, finding.column!);
    const end = offsetOf(finding.endLine!, finding.endColumn!);
    return { code: finding.code, message: finding.message, offset, length: end - offset };
  });
}

function at(text: string, offset: number): string {
  return text.slice(offset);
}

describe("documentProblems", () => {
  it("finds nothing in a valid document or a blank file", () => {
    expect(documentProblems(EXAMPLE_DOCUMENT)).toEqual([]);
    expect(documentProblems("")).toEqual([]);
    expect(documentProblems(" \n")).toEqual([]);
  });

  it("reports a JSON syntax error where it is", () => {
    const text = '{\n  "schemaVersion": 1,\n  "meta": {\n}';
    const [problem] = documentProblems(text);
    expect(problem!.message).toMatch(/^Invalid JSON: /);
    expect(problem!.offset).toBeGreaterThan(text.indexOf('"meta"'));
  });

  it("rejects comments and trailing commas, which JSON does not allow", () => {
    expect(documentProblems("{ // note\n}")[0]!.message).toMatch(/Invalid JSON/);
    expect(documentProblems('{ "a": 1, }')[0]!.message).toMatch(/Invalid JSON/);
  });

  it("points a schema finding at the value it is about", () => {
    const text = EXAMPLE_DOCUMENT.replace('"width": 160', '"width": 0');
    const [problem] = documentProblems(text);
    expect(at(text, problem!.offset)).toMatch(/^0,/);
    expect(problem!.length).toBe(1);
  });

  it("points a finding about an object at its key, not at all of its lines", () => {
    const document = JSON.parse(EXAMPLE_DOCUMENT) as { elements: Array<Record<string, unknown>> };
    delete document.elements[0]!["name"];
    const text = JSON.stringify(document, null, 2);
    const [problem] = documentProblems(text);
    expect(at(text, problem!.offset).startsWith("{")).toBe(true);
    const duplicate = EXAMPLE_DOCUMENT.replace('"id": "step-assembly"', '"id": "step-inbound"');
    const [twin] = documentProblems(duplicate);
    expect(twin!.message).toMatch(/Duplicate id "step-inbound"/);
    expect(at(duplicate, twin!.offset)).toMatch(/^"step-inbound"/);
  });

  it("reports the ids the canvas refuses at the id, as the webview does", () => {
    for (const id of ["vc-root", "constructor", "__implicitroot_1"]) {
      const text = EXAMPLE_DOCUMENT.replaceAll('"step-assembly"', `"${id}"`);
      const [problem, ...rest] = documentProblems(text);
      expect(rest).toEqual([]);
      expect(problem!.message).toMatch(/reserved/);
      expect(at(text, problem!.offset).startsWith(`"${id}"`)).toBe(true);
    }
  });

  it("reports a text too deep for the tree parser at its first level beyond the limit or its syntax error", () => {
    const levels = 50_000;
    const text = EXAMPLE_DOCUMENT.replace(
      '"schemaVersion": 1',
      `"x-deep": ${'[{"a":'.repeat(levels)}0${"}]".repeat(levels)},\n  "schemaVersion": 1`,
    );
    const [problem, ...rest] = documentProblems(text);
    expect(rest).toEqual([]);
    expect(problem!.message).toBe(
      `Objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep.`,
    );
    // The document is level 1, so level MAX_NESTING_DEPTH + 1 opens with the extension's
    // MAX_NESTING_DEPTH-th bracket.
    const extension = text.indexOf('"x-deep": ') + '"x-deep": '.length;
    const bracketsBefore = text.slice(extension, problem!.offset).replaceAll(/[^[{]/g, "");
    expect(bracketsBefore).toHaveLength(MAX_NESTING_DEPTH - 1);
    const broken = text.replace('"width": 160', '"width" 160');
    const [syntax] = documentProblems(broken);
    expect(syntax!.message).toMatch(/^Invalid JSON: Expected ':' after property name/);
    expect(at(broken, syntax!.offset)).toMatch(/^160/);
  });

  it("keeps every finding at its spot in a text nested deeper than the limit", () => {
    const levels = MAX_NESTING_DEPTH + 50;
    const withDeepExtension = (text: string, after = ""): string =>
      text.replace(
        '"schemaVersion": 1',
        `"x-deep": ${'[{"a":'.repeat(levels / 2)}0${"}]".repeat(levels / 2)},${after}\n  "schemaVersion": 1`,
      );

    const broken = withDeepExtension(EXAMPLE_DOCUMENT.replace('"width": 160', '"width" 160'));
    const [syntax] = documentProblems(broken);
    expect(syntax!.message).toBe("Invalid JSON: Colon expected.");
    expect(at(broken, syntax!.offset)).toMatch(/^160/);

    const tooDeep = withDeepExtension(EXAMPLE_DOCUMENT);
    const [nesting] = documentProblems(tooDeep);
    const extension = tooDeep.indexOf('"x-deep": ') + '"x-deep": '.length;
    const bracketsBefore = tooDeep.slice(extension, nesting!.offset).replaceAll(/[^[{]/g, "");
    expect(bracketsBefore).toHaveLength(MAX_NESTING_DEPTH - 1);

    // JSON.parse keeps the last of two equal keys, so the deep value is gone and the file opens
    // but for the width.
    const overridden = withDeepExtension(
      EXAMPLE_DOCUMENT.replace('"width": 160', '"width": 0'),
      ' "x-deep": 1,',
    );
    const [width, ...rest] = documentProblems(overridden);
    expect(rest).toEqual([]);
    expect(at(overridden, width!.offset)).toMatch(/^0,/);
  });

  const levelsBeyondTheTreeParser = 10_000;
  const deepAfter = (prefix: string, opening: string): string =>
    `${prefix}${opening.repeat(levelsBeyondTheTreeParser)}${"]".repeat(levelsBeyondTheTreeParser)}`;

  it.each([
    ["a quote in a line comment", deepAfter('// "\n', "[")],
    ["a quote in a block comment", deepAfter('/* " */', "[")],
    ["a string a line break cuts short", deepAfter('["no closing quote\n', "[")],
    ["a closing brace inside an array", deepAfter("", "[},")],
  ])("reads no text deeper than the tree parser's limit with it, behind %s", (_, text) => {
    const [problem, ...rest] = documentProblems(text);
    expect(rest).toEqual([]);
    expect(problem!.message).toMatch(/^Invalid JSON: /);
  });

  it("finds a JSON error behind a comment, a string cut short or a stray bracket in a deep text", () => {
    const levels = 50_000;
    const name = '"name": "Porter Value Chain"';
    const deep = EXAMPLE_DOCUMENT.replace(
      name,
      `${name},\n    "x-deep": ${'[{"a":'.repeat(levels)}0${"}]".repeat(levels)}`,
    );
    expect(documentProblems(deep).map(({ message }) => message)).toEqual([
      `Objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep.`,
    ]);

    const cutShort = deep.replace(name, name.slice(0, -1));
    const [string, ...afterString] = documentProblems(cutShort);
    expect(afterString).toEqual([]);
    expect(string!.message).toMatch(/^Invalid JSON: Bad control character in string literal/);
    expect(string!.offset).toBe(cutShort.indexOf("\n", cutShort.indexOf(name.slice(0, -1))));

    const commented = deep.replace('"x-deep"', '// a "quote\n    "x-deep"');
    const [comment, ...afterComment] = documentProblems(commented);
    expect(afterComment).toEqual([]);
    expect(comment!.message).toMatch(/^Invalid JSON: /);
    expect(at(commented, comment!.offset)).toMatch(/^\/\/ a "quote/);

    const unmatched = `{"x-deep": ${"[},".repeat(levels)}]}`;
    const [bracket, ...afterBracket] = documentProblems(unmatched);
    expect(afterBracket).toEqual([]);
    expect(bracket!.message).toMatch(/^Invalid JSON: Unexpected token/);
    expect(bracket!.offset).toBe(0);
  });

  it("reads brackets inside strings as text when it measures the nesting", () => {
    const text = EXAMPLE_DOCUMENT.replace(
      '"schemaVersion": 1',
      `"x-note": "${'[{\\"'.repeat(levelsBeyondTheTreeParser)}",\n  "schemaVersion": 1`,
    ).replace('"width": 160', '"width": 0');
    const [problem, ...rest] = documentProblems(text);
    expect(rest).toEqual([]);
    expect(at(text, problem!.offset)).toMatch(/^0,/);
    expect(problem!.length).toBe(1);
  });

  it.each([
    ["a line comment", `// ${"[".repeat(levelsBeyondTheTreeParser)}\n${EXAMPLE_DOCUMENT}`],
    ["a block comment", `/* ${"{".repeat(levelsBeyondTheTreeParser)} */\n${EXAMPLE_DOCUMENT}`],
  ])("reads brackets inside %s as text when it measures the nesting", (_, text) => {
    const [problem, ...rest] = documentProblems(text);
    expect(rest).toEqual([]);
    expect(problem!.message).toBe("Invalid JSON: Invalid comment token.");
    expect(problem!.offset).toBe(0);
  });

  it("reports a newer schema version at schemaVersion", () => {
    const text = EXAMPLE_DOCUMENT.replace('"schemaVersion": 1', '"schemaVersion": 99');
    const [problem] = documentProblems(text);
    expect(problem!.message).toMatch(/update the tool/);
    expect(at(text, problem!.offset)).toMatch(/^99/);
  });
});

describe("the findings of a value chain's text", () => {
  it("are errors with a code, a line and a column counted from 1", () => {
    const text = EXAMPLE_DOCUMENT.replace('"width": 160', '"width": 0');
    const [finding] = valueChainNotation.findings(text);
    const line = text.split("\n").findIndex((candidate) => candidate.includes('"width": 0'));
    expect(finding).toMatchObject({
      code: "value-outside-limits",
      severity: "error",
      line: line + 1,
      column: text.split("\n")[line]!.indexOf("0") + 1,
      endLine: line + 1,
    });
    expect(valueChainNotation.findings("{ not json")[0]).toMatchObject({
      code: "json-unreadable",
      line: 1,
    });
  });
});
