import { describe, expect, it } from "vitest";
import {
  BLANK_DOCUMENT_NAME,
  documentFromText,
  parseDocumentJSON,
  serializeDocument,
} from "../src/index.js";
import { valueChainNotation } from "../src/notation/index.js";

const PLAIN = "Order to cash";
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

/** The text a new value chain has, written out key by key: sorted, the title as its name. */
function expectedText(title: string): string {
  const document = { connections: [], elements: [], meta: { name: title }, schemaVersion: 1 };
  return `${JSON.stringify(document, null, 2)}\n`;
}

function expectSavedUnchanged(title: string): string {
  const text = valueChainNotation.newModelText(title);
  const document = parseDocumentJSON(text);
  expect(serializeDocument(document)).toBe(text);
  expect(document).toMatchObject({ elements: [], connections: [] });
  return document.meta.name;
}

describe("newModelText", () => {
  it("is what serializeDocument writes for an empty document", () => {
    expect(valueChainNotation.newModelText(PLAIN)).toBe(expectedText(PLAIN));
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(valueChainNotation.newModelText(UNICODE)).toBe(expectedText(UNICODE));
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes an empty title as an empty title", () => {
    expect(valueChainNotation.newModelText("")).toBe(expectedText(""));
    expect(valueChainNotation.newModelText(" \n\t ")).toBe(expectedText(""));
    expect(expectSavedUnchanged("")).toBe("");
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that a save writes back unchanged",
    (_name, title) => {
      expect(expectSavedUnchanged(title)).toBe(asOneLine(title));
      expect(valueChainNotation.newModelText(title)).toBe(expectedText(asOneLine(title)));
    },
  );
});

describe("documentFromText", () => {
  it("reads a blank text as an empty diagram with the blank name", () => {
    for (const blank of ["", " \n\t "]) {
      expect(documentFromText(blank)).toMatchObject({
        meta: { name: BLANK_DOCUMENT_NAME },
        elements: [],
        connections: [],
      });
    }
  });

  it("reads any other text as parseDocumentJSON does, and throws on one that is no diagram", () => {
    const text = valueChainNotation.newModelText(PLAIN);
    expect(documentFromText(text)).toEqual(parseDocumentJSON(text));
    expect(() => documentFromText('{ "elements": ')).toThrow();
  });
});
