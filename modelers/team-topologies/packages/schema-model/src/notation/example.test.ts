import { describe, expect, it } from "vitest";
import { SAMPLE_DOCUMENT } from "../sample.js";
import { DocumentParser } from "../schema.js";
import { teamTopologiesNotation } from "./index.js";
import { Topology } from "../topology.js";
import type { TtDocument } from "../types.js";

const { exampleText, newModelText, withExampleInserted } = teamTopologiesNotation;
const NEW_MODEL = newModelText("New team topology");

function parsed(text: string) {
  const result = new DocumentParser(JSON.parse(text)).result();
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

describe("the example", () => {
  it("and a new model are canonical files", () => {
    expect(NEW_MODEL).toBe(Topology.of(parsed(NEW_MODEL)).text());
    expect(exampleText).toBe(Topology.of(SAMPLE_DOCUMENT).text());
  });

  it("inserts into an empty diagram as one text, keeping its title and other fields", () => {
    const empty = Topology.of({
      ...Topology.empty("My platform teams").document,
      "x-vendor": "keep-me",
    } as TtDocument).text();
    const inserted = withExampleInserted(empty);
    const document = parsed(inserted) as unknown as Record<string, unknown>;
    expect(document.title).toBe("My platform teams");
    expect(document["x-vendor"]).toBe("keep-me");
    expect(parsed(inserted).nodes).toHaveLength(SAMPLE_DOCUMENT.nodes.length);
  });

  it("gives a blank file the example's title and keeps a CRLF file's line breaks", () => {
    expect(parsed(withExampleInserted("")).title).toBe(SAMPLE_DOCUMENT.title);
    const crlf = NEW_MODEL.replace(/\n/g, "\r\n");
    expect(withExampleInserted(crlf)).toMatch(/\r\n/);
    expect(withExampleInserted(crlf)).not.toMatch(/[^\r]\n/);
  });

  it("inserts nothing into a broken file or over colliding ids", () => {
    expect(withExampleInserted("{")).toBe("{");
    expect(withExampleInserted(exampleText)).toBe(exampleText);
  });
});
