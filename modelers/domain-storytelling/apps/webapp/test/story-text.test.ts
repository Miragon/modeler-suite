import { readFileSync } from "node:fs";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { describe, expect, it } from "vitest";
import { StoryLinkCodec, StoryText } from "../src/story-text.js";

const EXAMPLE = domainStorytellingNotation.exampleText;

describe("StoryText", () => {
  it("opens a blank text as the empty story, as VS Code opens a zero-byte file", () => {
    expect(new StoryText("").opens()).toBe(true);
    expect(new StoryText(" \n\t").opens()).toBe(true);
  });

  it("opens a story, and refuses what the canvas would refuse", () => {
    expect(new StoryText(EXAMPLE).opens()).toBe(true);
    expect(new StoryText("{").opens()).toBe(false);
    expect(new StoryText('{"name":"no story"}').opens()).toBe(false);
  });

  it("lists what the canvas would leave out, with the line it stands on", () => {
    expect(new StoryText(EXAMPLE).findings()).toEqual([]);
    const text = EXAMPLE.replace('"target": "shape_cashier"', '"target": "shape_gone"');
    const index = text.split("\n").findIndex((line) => line.includes("shape_gone"));
    expect(new StoryText(text).findings()).toEqual([
      {
        severity: "warning",
        message: expect.stringContaining('leads to "shape_gone"'),
        line: index + 1,
        text: expect.stringMatching(/^"target": "shape_gone",?$/),
      },
    ]);
  });

  it("shows no text for a story on one long line", () => {
    const text = JSON.stringify(JSON.parse(EXAMPLE)).replace("shape_cashier", "shape_gone");
    const findings = new StoryText(text).findings();
    expect(findings.length).toBeGreaterThan(0);
    for (const finding of findings) {
      expect(finding.line).toBe(1);
      expect(finding.text).toBeUndefined();
    }
  });

  it("is the modeler's example file behind Show example", () => {
    const file = new URL("../../../example/buying-a-cinema-ticket.egn", import.meta.url);
    expect(EXAMPLE).toBe(readFileSync(file, "utf8"));
  });
});

describe("StoryLinkCodec", () => {
  it("reads a link whose text is no story as broken", async () => {
    const links = new StoryLinkCodec();
    expect(await links.read(await links.hashOf(EXAMPLE))).toBe(EXAMPLE);
    const broken = await links.hashOf("{");
    expect(links.holdsDocument(broken)).toBe(true);
    expect(await links.read(broken)).toBeNull();
  });
});
