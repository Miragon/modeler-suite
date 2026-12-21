import { describe, expect, it } from "vitest";
import { parseDSL, parseDSLWithDiagnostics, serializeDSL } from "../src/index.js";
import { eventStormingNotation } from "../src/notation/index.js";

const PLAIN = "Order Checkout";
const UNICODE = "Teeladen 🍵 Straße · 東京 · مقهى";
const HOSTILE = [
  "line\nbreak",
  "carriage\r\nreturn\rand\u2028line\u2029separators\u0085next line",
  "tab\tand\u0000control\u0007\u001b\u007fcharacters\u009f",
  `"double" and 'single' quotes`,
  `back\\slash \\n \\" ends in \\`,
  "  padded   with   spaces  ",
  "lone \ud800 surrogate \udc00 halves",
  "a // line comment /* block comment */ and https://example.com/board",
  "it's // quoted 'a /* b' :///",
  "Order Placed -> Ship Order; why [1, 2]",
  "(id board_1) (on Customer) (color #ffcc00)",
  "#hash style dark level process",
  "x".repeat(100_000),
];

/** What a title is once it is made one line. */
function asOneLine(title: string): string {
  return title.replace(/[\s\p{Cc}\p{Cs}]+/gu, " ").trim();
}

function expectSavedUnchanged(title: string): string {
  const text = eventStormingNotation.newModelText(title);
  const { board, diagnostics } = parseDSLWithDiagnostics(text);
  expect(diagnostics).toEqual([]);
  expect(board.elements).toEqual([]);
  expect(board.edges).toEqual([]);
  expect(board.rawPassthrough ?? []).toEqual([]);
  expect(text.split("\n")).toHaveLength(2);
  expect(text.endsWith("\n")).toBe(true);
  expect(serializeDSL(parseDSL(text))).toBe(text);
  return board.config.title;
}

describe("newModelText", () => {
  it("is the title line serializeDSL writes for an empty board", () => {
    expect(eventStormingNotation.newModelText(PLAIN)).toBe("title Order Checkout\n");
    expect(expectSavedUnchanged(PLAIN)).toBe(PLAIN);
  });

  it("keeps a title in any script", () => {
    expect(eventStormingNotation.newModelText(UNICODE)).toBe(`title ${UNICODE}\n`);
    expect(expectSavedUnchanged(UNICODE)).toBe(UNICODE);
  });

  it("writes an empty title as an empty title", () => {
    expect(eventStormingNotation.newModelText("")).toBe("title \n");
    expect(eventStormingNotation.newModelText(" \n\t ")).toBe("title \n");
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

  it("writes comment markers as serializeDSL writes a sticky's, so they stay in the title", () => {
    expect(eventStormingNotation.newModelText("a // b /* c")).toBe("title a ∕∕ b ∕* c\n");
    expect(eventStormingNotation.newModelText("https://example.com")).toBe(
      "title https://example.com\n",
    );
  });
});
