import { describe, expect, it } from "vitest";
import {
  EGN_SUFFIX,
  EGN_VERSION,
  EMPTY_DOCUMENT,
  STARTER_ICON_SET,
  documentProblems,
  newModelText,
} from "../src/index.js";

/** The text egon-core's canonical writer makes of the same JSON value: two spaces, one final line break. */
function canonical(text: string): string {
  return `${JSON.stringify(JSON.parse(text), null, 2)}\n`;
}

function titleOf(text: string): unknown {
  return (JSON.parse(text) as { domainStory: { title: unknown } }).domainStory.title;
}

describe("newModelText", () => {
  it("writes an empty story with the title and the starter icons", () => {
    expect(JSON.parse(newModelText("Buying a ticket"))).toEqual({
      iconSet: STARTER_ICON_SET,
      domainStory: {
        businessObjects: [],
        title: "Buying a ticket",
        description: "",
        version: EGN_VERSION,
      },
    });
  });

  it("offers the icons of egon.io's default set, in its order", () => {
    const { iconSet } = JSON.parse(newModelText("")) as { iconSet: typeof STARTER_ICON_SET };
    expect(iconSet.name).toBe("default");
    expect(Object.keys(iconSet.actors)).toEqual(["Person", "Group", "System"]);
    expect(Object.keys(iconSet.workObjects)).toEqual([
      "Document",
      "Folder",
      "Call",
      "Email",
      "Conversation",
      "Info",
    ]);
  });

  it("writes the canonical layout: two spaces of indent, the known field order, one final line break", () => {
    const text = newModelText("Buying a ticket");
    expect(text).toBe(canonical(text));
    expect(text.endsWith("}\n")).toBe(true);
    expect(text.indexOf('"iconSet"')).toBeLessThan(text.indexOf('"domainStory"'));
    expect(text.indexOf('"businessObjects"')).toBeLessThan(text.indexOf('"title"'));
    expect(text.indexOf('"description"')).toBeLessThan(text.indexOf('"version"'));
  });

  it("is the empty story for an empty title, which EMPTY_DOCUMENT holds", () => {
    expect(newModelText("")).toBe(EMPTY_DOCUMENT);
    expect(newModelText(" \n\t ")).toBe(EMPTY_DOCUMENT);
    expect(titleOf(EMPTY_DOCUMENT)).toBe("");
  });

  it.each([
    ["line breaks", "Buying\r\na\nticket", "Buying a ticket"],
    ["line and paragraph separators", "Buying\u2028a\u2029ticket", "Buying a ticket"],
    ["C0 and C1 controls", "Buying\u0000a\u0007\u0085ticket\u009f", "Buying a ticket"],
    ["runs of white space and the ends", "  Buying \t\u00a0 a   ticket  ", "Buying a ticket"],
    ["halves of a broken surrogate pair", "Buying\ud800a\udfffticket", "Buying a ticket"],
  ])("folds %s into one line", (_what, title, folded) => {
    expect(titleOf(newModelText(title))).toBe(folded);
  });

  it.each([
    ["quotes and backslashes", 'The "best" \\ seat'],
    ["Unicode beyond the BMP", "Kinokarte 🎟️ für Zoë"],
    ["JSON syntax", '{"domainStory": [1, 2]}, // */'],
    ["markup", "<svg onload=alert(1)>"],
  ])("keeps %s as written", (_what, title) => {
    const text = newModelText(title);
    expect(titleOf(text)).toBe(title);
    expect(text).toBe(canonical(text));
    expect(documentProblems(text)).toEqual([]);
  });

  it("writes a very long title on one line", () => {
    const title = "seat ".repeat(20_000).trim();
    const text = newModelText(title);
    expect(titleOf(text)).toBe(title);
    expect(text.split("\n").filter((line) => line.includes('"title"'))).toHaveLength(1);
  });

  it("opens without a finding", () => {
    expect(documentProblems(newModelText("Buying a ticket"))).toEqual([]);
  });
});

describe("EGN_SUFFIX", () => {
  it("is the suffix egon.io writes", () => {
    expect(EGN_SUFFIX).toBe(".egn");
  });
});
