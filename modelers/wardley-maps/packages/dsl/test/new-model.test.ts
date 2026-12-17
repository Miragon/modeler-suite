import { describe, expect, it } from "vitest";
import {
  newModelText,
  parseDSL,
  parseDSLWithDiagnostics,
  patchDSL,
  serializeDSL,
} from "../src/index.js";

const PLAIN = "Tea Shop";
const UNICODE = "Teeladen 🍵 Straße · 東京 · مقهى";
const HOSTILE = [
  "line\nbreak",
  "carriage\r\nreturn\rand\u2028line\u2029separators\u0085next line",
  "tab\tand\u0000control\u0007\u001b\u007fcharacters\u009f",
  `"double" and 'single' quotes`,
  `back\\slash \\n \\" ends in \\`,
  "  padded   with   spaces  ",
  "lone \ud800 surrogate \udc00 halves",
  "a // line comment /* block comment */ and https://example.com/map",
  "A -> B",
  "x +'flow // value'> y",
  "{ opens } a block [0.5, 0.5]",
  "url(Name) evolution a->b",
  "x".repeat(100_000),
];

/** What a title is once it is made one line. */
function asOneLine(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

function expectSavedUnchanged(title: string): string {
  const text = newModelText(title);
  const { map, diagnostics } = parseDSLWithDiagnostics(text);
  expect(diagnostics).toEqual([]);
  expect(map.elements).toEqual([]);
  expect(map.edges).toEqual([]);
  expect(map.rawPassthrough ?? []).toEqual([]);
  expect(text.split("\n")).toHaveLength(2);
  expect(text.endsWith("\n")).toBe(true);
  expect(serializeDSL(parseDSL(text))).toBe(text);
  expect(patchDSL(text, parseDSL(text))).toBe(text);
  return map.config.title;
}

describe("newModelText", () => {
  it("is the title line serializeDSL writes for an empty map", () => {
    expect(newModelText(PLAIN)).toBe("title Tea Shop\n");
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(newModelText(UNICODE)).toBe(`title ${UNICODE}\n`);
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes an empty title as an empty title", () => {
    expect(newModelText("")).toBe("title \n");
    expect(newModelText(" \n\t ")).toBe("title \n");
    expect(expectSavedUnchanged("")).toBe("");
  });

  it.each(HOSTILE.map((title) => [JSON.stringify(title).slice(0, 60), title]))(
    "makes %s one line that a save writes back unchanged",
    (_name, title) => {
      const written = expectSavedUnchanged(title);
      expect(written).not.toMatch(/[\s\p{Cc}\p{Cs}]{2}|[\p{Cc}\p{Cs}\u2028\u2029]|^\s|\s$/u);
      expect(written.replace(/∕/g, "/")).toBe(asOneLine(title));
    },
  );

  it("writes comment markers as serializeDSL writes them, so they stay in the title", () => {
    expect(newModelText("a // b /* c")).toBe("title a ∕∕ b ∕* c\n");
    expect(newModelText("https://example.com")).toBe("title https://example.com\n");
  });
});
