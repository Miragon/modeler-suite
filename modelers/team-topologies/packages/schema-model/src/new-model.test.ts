import { describe, expect, it } from "vitest";
import { teamTopologiesNotation } from "./notation/index.js";
import { DocumentParser } from "./schema.js";
import { Topology } from "./topology.js";

const PLAIN = "Online shop";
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

/** The text a new team topology has, written out key by key. */
function expectedText(title: string): string {
  const document = { version: 3, title, nodes: [], interactions: [], flows: [] };
  return `${JSON.stringify(document, null, 2)}\n`;
}

function expectSavedUnchanged(title: string): string {
  const text = teamTopologiesNotation.newModelText(title);
  const result = new DocumentParser(JSON.parse(text)).result();
  if (!result.ok) throw new Error(result.error);
  expect(Topology.of(result.document).text()).toBe(text);
  expect(result.document).toMatchObject({ nodes: [], interactions: [], flows: [] });
  return result.document.title;
}

describe("newModelText", () => {
  it("is what serializeDocument writes for an empty document", () => {
    expect(teamTopologiesNotation.newModelText(PLAIN)).toBe(expectedText(PLAIN));
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(teamTopologiesNotation.newModelText(UNICODE)).toBe(expectedText(UNICODE));
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes an empty title as an empty title", () => {
    expect(teamTopologiesNotation.newModelText("")).toBe(expectedText(""));
    expect(teamTopologiesNotation.newModelText(" \n\t ")).toBe(expectedText(""));
    expect(expectSavedUnchanged("")).toBe("");
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that a save writes back unchanged",
    (_name, title) => {
      expect(expectSavedUnchanged(title)).toBe(asOneLine(title));
      expect(teamTopologiesNotation.newModelText(title)).toBe(expectedText(asOneLine(title)));
    },
  );
});
