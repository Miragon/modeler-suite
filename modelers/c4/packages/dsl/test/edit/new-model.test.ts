import { describe, expect, it } from "vitest";
import { newModelText, newWorkspaceText } from "../../src/edit/skeleton.js";
import { parseCst, printCst } from "../../src/syntax/index.js";
import { edited, parseWorkspace } from "./support/edit.js";

const PLAIN = "Book Shop";
const UNICODE = "Teeladen 🍵 Straße · 東京 · مقهى";
const HOSTILE = [
  "line\nbreak",
  "carriage\r\nreturn\rand\u2028line\u2029separators\u0085next line",
  "tab\tand\u0000control\u0007\u001b\u007fcharacters\u009f",
  `"double" and 'single' quotes, """three"""`,
  `back\\slash \\n \\" \\t \\\\n ends in \\`,
  "${CONSTANT} and $${OTHER} and ${not a constant}",
  "  padded   with   spaces  ",
  "lone \ud800 surrogate \udc00 halves",
  "# not a comment // nor this /* nor this */",
  "{ } -> = !include other.dsl",
  "x".repeat(100_000),
];

/** What a title is once it is made one line. */
function asOneLine(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/** Reads the text as the modeler opens it, and returns the workspace's name. */
function expectOpensAsWritten(title: string): string {
  const text = newModelText(title);
  expect(printCst(parseCst(text))).toBe(text);
  const result = parseWorkspace(text);
  expect(result.ok).toBe(true);
  expect(result.diagnostics).toEqual([]);
  expect(result.workspace.elements).toEqual([]);
  expect(result.workspace.views).toEqual([]);
  expect(result.workspace.description).toBe("");
  expect(text.slice(text.indexOf("\n"))).toBe(newWorkspaceText().slice("workspace {".length));
  return result.workspace.name;
}

/** The text Workspace settings makes of a new workspace when it is given this name. */
function namedInSettings(name: string): string {
  return edited(newWorkspaceText(), { type: "updateWorkspace", fields: { name } });
}

describe("newModelText", () => {
  it("is the new workspace, named as Workspace settings names it", () => {
    const text = newModelText(PLAIN);
    expect(text).toBe(newWorkspaceText().replace("workspace {", `workspace "${PLAIN}" {`));
    expect(text).toBe(namedInSettings(PLAIN));
    expect(expectOpensAsWritten(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(newModelText(UNICODE)).toBe(namedInSettings(UNICODE));
    expect(expectOpensAsWritten(UNICODE)).toBe(UNICODE);
  });

  it("is the new workspace without a name for a blank title", () => {
    expect(newModelText("")).toBe(newWorkspaceText());
    expect(newModelText(" \n\t ")).toBe(newWorkspaceText());
    expect(expectOpensAsWritten("")).toBe("");
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that the workspace opens with",
    (_name, title) => {
      const name = expectOpensAsWritten(title);
      expect(newModelText(title)).toBe(namedInSettings(name));
      expect(name.replace(/\uFF3C/g, "\\").replace(/\uFF04/g, "$")).toBe(asOneLine(title));
    },
  );

  it("writes what a quoted token can't hold with look-alikes", () => {
    expect(expectOpensAsWritten(`a\\nb \\"c\\" d\\`)).toBe(`a\uFF3Cnb \uFF3C"c\uFF3C" d\uFF3C`);
    expect(expectOpensAsWritten("${A} $${B.c} ${d e}")).toBe("\uFF04{A} $\uFF04{B.c} ${d e}");
    expect(expectOpensAsWritten(`a\\tb`)).toBe(`a\\tb`);
  });

  it("writes a name the workspace statement would read as syntax with a look-alike", () => {
    expect(expectOpensAsWritten("=")).toBe("\uFF1D");
    expect(expectOpensAsWritten(" =\n")).toBe("\uFF1D");
    expect(expectOpensAsWritten("extends")).toBe("\uFF45xtends");
    expect(expectOpensAsWritten("Extends")).toBe("Extends");
    expect(expectOpensAsWritten("extends other.dsl")).toBe("extends other.dsl");
    expect(expectOpensAsWritten("a = b")).toBe("a = b");
  });
});
