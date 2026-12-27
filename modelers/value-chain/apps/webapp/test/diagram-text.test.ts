import { describe, expect, it } from "vitest";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { DiagramLinkCodec, DiagramText } from "../src/diagram-text.js";

const EXAMPLE = valueChainNotation.exampleText;

describe("the web app's document sources", () => {
  it("reads a blank text and a valid document as a diagram, and nothing else", () => {
    expect(new DiagramText("").opens()).toBe(true);
    expect(new DiagramText(EXAMPLE).opens()).toBe(true);
    expect(new DiagramText('{ "elements": ').opens()).toBe(false);
  });

  it("reads a link whose text is no diagram as broken", async () => {
    const links = new DiagramLinkCodec();
    expect(await links.read(await links.hashOf(EXAMPLE))).toBe(EXAMPLE);
    const broken = await links.hashOf('{ "elements": ');
    expect(links.holdsDocument(broken)).toBe(true);
    expect(await links.read(broken)).toBeNull();
  });
});
