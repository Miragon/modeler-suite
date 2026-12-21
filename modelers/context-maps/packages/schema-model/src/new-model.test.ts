import { describe, expect, it } from "vitest";
import { contextMapsNotation } from "./notation/index.js";
import { parseDocumentText } from "./schema.js";
import { serializeDocumentText } from "./serialize.js";

const PLAIN = "Conference event planner";
const UNICODE = "Teeladen 🍵 Straße · 東京 · مقهى";
const HOSTILE = [
  "line\nbreak",
  "carriage\r\nreturn\rand\u2028line\u2029separators\u0085next line",
  "tab\tand\u0000control\u0007\u001b\u007fcharacters\u009f",
  `"double" and 'single' quotes`,
  `back\\slash \\n \\" \\u0041 ends in \\`,
  "  padded   with   spaces  ",
  "lone \ud800 surrogate \udc00 halves",
  "__proto__",
  "x".repeat(100_000),
];

/** What a title is once it is made one line. */
function asOneLine(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

/** The text a new context map has, written out key by key. */
function expectedText(title: string): string {
  const document = { version: 1, title, contexts: [], relationships: [] };
  return `${JSON.stringify(document, null, 2)}\n`;
}

function expectSavedUnchanged(title: string): string {
  const text = contextMapsNotation.newModelText(title);
  const result = parseDocumentText(text);
  if (!result.ok) throw new Error(result.error);
  expect(serializeDocumentText(result.document)).toBe(text);
  expect(result.document).toMatchObject({ contexts: [], relationships: [] });
  return result.document.title;
}

describe("newModelText", () => {
  it("is what serializeDocumentText writes for an empty document", () => {
    expect(contextMapsNotation.newModelText(PLAIN)).toBe(expectedText(PLAIN));
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(contextMapsNotation.newModelText(UNICODE)).toBe(expectedText(UNICODE));
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes an empty title as an empty title", () => {
    expect(contextMapsNotation.newModelText("")).toBe(expectedText(""));
    expect(contextMapsNotation.newModelText(" \n\t ")).toBe(expectedText(""));
    expect(expectSavedUnchanged("")).toBe("");
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that a save writes back unchanged",
    (_name, title) => {
      expect(expectSavedUnchanged(title)).toBe(asOneLine(title));
      expect(contextMapsNotation.newModelText(title)).toBe(expectedText(asOneLine(title)));
    },
  );
});
