import { describe, expect, it } from "vitest";
import { BusinessModelCanvas } from "@miragon/business-model-canvas-schema-model";
import { newModelText, parseText, serializeText } from "../src/index.js";

const PLAIN = "Miragon";
const UNICODE = "Teeladen 🍵 Straße · 東京 · مقهى";
const HOSTILE = [
  "line\nbreak",
  "carriage\r\nreturn\rand\u2028line\u2029separators\u0085next line",
  "tab\tand\u0000control\u0007\u001b\u007fcharacters\u009f",
  `"double" and 'single' quotes`,
  `back\\slash \\n \\" ends in \\`,
  "  padded   with   spaces  ",
  "lone \ud800 surrogate \udc00 halves",
  "123",
  "true",
  "null",
  "~",
  "- a list item",
  "key: value # and a comment",
  "#hash",
  "&anchor *alias !tag %directive @at `tick`",
  "[flow] {map} > folded | literal",
  "---",
  "x".repeat(100_000),
];

/** What a title is once it is made one line. */
function asOneLine(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

function expectSavedUnchanged(title: string): string | undefined {
  const text = newModelText(title);
  const { document, diagnostics } = parseText(text);
  expect(diagnostics).toEqual([]);
  expect(document.blocks).toEqual([]);
  expect(document.notes).toEqual([]);
  expect(document.extras).toEqual([]);
  expect(serializeText(document)).toBe(text);
  return BusinessModelCanvas.of(document).title();
}

describe("newModelText", () => {
  it("is what serializeText writes for an empty canvas with a title", () => {
    expect(newModelText(PLAIN)).toBe("version: 1\ncanvas:\n  title: Miragon\n");
    expect(newModelText(PLAIN)).toBe(serializeText(BusinessModelCanvas.empty(PLAIN).document));
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(newModelText(UNICODE)).toBe(`version: 1\ncanvas:\n  title: ${UNICODE}\n`);
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes a blank title as no title: the empty text of an empty canvas", () => {
    expect(newModelText("")).toBe("");
    expect(newModelText(" \n\t ")).toBe("");
    expect(expectSavedUnchanged("")).toBeUndefined();
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that a save writes back unchanged",
    (_name, title) => {
      expect(expectSavedUnchanged(title)).toBe(asOneLine(title));
    },
  );
});
