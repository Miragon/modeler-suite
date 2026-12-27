import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseDocumentJSON } from "../src/index.js";
import { valueChainNotation } from "../src/notation/index.js";

const { exampleText: EXAMPLE_DOCUMENT, withExampleInserted } = valueChainNotation;
const EMPTY_DOCUMENT = valueChainNotation.newModelText("New value chain");

describe("examples", () => {
  it("is the text of example/porter.vc.json, which the skill and the docs show", () => {
    const file = new URL("../../../example/porter.vc.json", import.meta.url);
    expect(EXAMPLE_DOCUMENT).toBe(readFileSync(file, "utf8"));
  });

  it("ships canonical texts: the Porter example and an empty diagram", () => {
    expect(parseDocumentJSON(EXAMPLE_DOCUMENT).meta.name).toBe("Porter Value Chain");
    expect(parseDocumentJSON(EMPTY_DOCUMENT)).toMatchObject({ elements: [], connections: [] });
  });

  it("inserts the example into an empty diagram and keeps its name and unknown keys", () => {
    const text = EMPTY_DOCUMENT.replace(
      '"name": "New value chain"',
      '"name": "Mine",\n    "x-owner": "me"',
    );
    const inserted = JSON.parse(withExampleInserted(text)) as Record<string, unknown>;
    expect(inserted["meta"]).toEqual({ name: "Mine", "x-owner": "me" });
    expect((inserted["elements"] as unknown[]).length).toBe(8);
  });

  it("gives a blank file the whole example", () => {
    expect(withExampleInserted("\n")).toBe(EXAMPLE_DOCUMENT);
  });

  it("leaves a diagram with content and an invalid file untouched", () => {
    expect(withExampleInserted(EXAMPLE_DOCUMENT)).toBe(EXAMPLE_DOCUMENT);
    expect(withExampleInserted('{ "broken": ')).toBe('{ "broken": ');
  });
});
