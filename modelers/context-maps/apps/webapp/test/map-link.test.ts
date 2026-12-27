import { describe, expect, it } from "vitest";
import {
  serializeDocument,
  serializeDocumentText,
  parseDocumentText,
} from "@miragon/context-maps-schema-model";
import { MAX_HASH_LENGTH, MapLink, MapLinkCodec } from "../src/map-link";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const sampleReading = parseDocumentText(contextMapsNotation.exampleText);
if (!sampleReading.ok) throw new Error(sampleReading.error);
const SAMPLE_DOCUMENT = sampleReading.document;

describe("MapLink", () => {
  it("round-trips a map through the hash parameter", () => {
    const decoded = MapLink.read(`#d=${MapLink.of(SAMPLE_DOCUMENT).hash()}`);
    expect(decoded).not.toBeNull();
    expect(serializeDocument(decoded!)).toBe(serializeDocument(SAMPLE_DOCUMENT));
  });

  it("returns null for an empty or malformed hash", () => {
    expect(MapLink.read("")).toBeNull();
    expect(MapLink.read("#d=not-valid-lz")).toBeNull();
    expect(MapLink.read("#other=1")).toBeNull();
  });

  it("tells a link that carries a map, readable or not, from one that carries none", () => {
    expect(MapLink.holdsDocument(`#d=${MapLink.of(SAMPLE_DOCUMENT).hash()}`)).toBe(true);
    expect(MapLink.holdsDocument("#d=!!!cut-off")).toBe(true);
    expect(MapLink.holdsDocument("")).toBe(false);
    expect(MapLink.holdsDocument("#other=1")).toBe(false);
  });
});

describe("MapLinkCodec", () => {
  const codec = new MapLinkCodec();
  const text = serializeDocumentText(SAMPLE_DOCUMENT);

  it("writes the #d= link of every Context Maps link so far, the compact JSON LZ-compressed", async () => {
    expect(await codec.hashOf(text)).toBe(`#d=${MapLink.of(SAMPLE_DOCUMENT).hash()}`);
  });

  it("reads a link as the map's canonical file text, a broken one as none", async () => {
    expect(await codec.read(await codec.hashOf(text))).toBe(text);
    expect(await codec.read("#d=!!!cut-off")).toBeNull();
    expect(codec.holdsDocument("#d=!!!cut-off")).toBe(true);
    expect(codec.holdsDocument("#mz=abc")).toBe(false);
  });

  it("lets the address follow a map up to 30,000 characters of it", () => {
    expect(MAX_HASH_LENGTH).toBe("#d=".length + 30_000);
  });
});
