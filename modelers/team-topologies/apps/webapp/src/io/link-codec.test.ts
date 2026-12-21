import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LZString from "lz-string";
import { Topology } from "@miragon/team-topologies-schema-model";
import { LzStringLinkCodec } from "./link-codec";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const SAMPLE_DOCUMENT = Topology.parse(teamTopologiesNotation.exampleText).document;

const codec = new LzStringLinkCodec();
const SAMPLE_TEXT = Topology.of(SAMPLE_DOCUMENT).text(false);

function hashOfJson(value: unknown): string {
  return `#d=${LZString.compressToEncodedURIComponent(JSON.stringify(value))}`;
}

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

describe("the share link", () => {
  it("round-trips a diagram through the #d= hash", async () => {
    const hash = await codec.hashOf(SAMPLE_TEXT);

    expect(hash).toBe(`#d=${LZString.compressToEncodedURIComponent(SAMPLE_TEXT)}`);
    expect(await codec.read(hash)).toBe(SAMPLE_TEXT);
  });

  it("reads a link of any JSON layout as the diagram's compact canonical text", async () => {
    expect(await codec.read(hashOfJson(SAMPLE_DOCUMENT))).toBe(SAMPLE_TEXT);
  });

  it("tells a hash without a diagram from a damaged one", async () => {
    for (const hash of ["", "#", "#other=1"]) {
      expect(codec.holdsDocument(hash)).toBe(false);
      expect(await codec.read(hash)).toBeNull();
    }
    const truncated = (await codec.hashOf(SAMPLE_TEXT)).slice(0, 40);
    for (const hash of ["#d=", "#d=not-valid-lz", truncated]) {
      expect(codec.holdsDocument(hash)).toBe(true);
      expect(await codec.read(hash)).toBeNull();
    }
  });

  it("reads a diagram that breaks the schema or whose ids collide as broken", async () => {
    expect(await codec.read(hashOfJson({ version: 1, title: "x", nodes: [{ id: 1 }] }))).toBeNull();
    const [first] = SAMPLE_DOCUMENT.nodes;
    const colliding = { ...SAMPLE_DOCUMENT, nodes: [...SAMPLE_DOCUMENT.nodes, first] };
    expect(await codec.read(hashOfJson(colliding))).toBeNull();
  });
});
