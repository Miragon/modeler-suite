import { describe, expect, it } from "vitest";
import { MapLinkCodec } from "../src/share-link.js";

/**
 * The share link's wire format: a link shared by any release of the web app must still open. The
 * golden values lock the uncompressed `#m=` links of the oldest releases; `#mz=` is deflate-raw.
 */

const TEA_SHOP = `title Tea Shop
component Cup of Tea [0.79, 0.61]
component Cup [0.73, 0.78]
anchor Business [0.95, 0.63]
Business -> Cup of Tea`;

const codec = new MapLinkCodec();

/** The compressed hash the web app wrote before it moved onto the shell: deflate-raw, Base64url. */
async function hashOfAnOlderRelease(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `#mz=${btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

describe("MapLinkCodec", () => {
  it("writes a compressed, URL-safe #mz= link that reads back", async () => {
    const hash = await codec.hashOf(TEA_SHOP);

    expect(hash.startsWith("#mz=")).toBe(true);
    expect(hash.slice(4)).not.toMatch(/[+/=]/);
    expect(await codec.read(hash)).toBe(TEA_SHOP);
  });

  it("opens a #mz= link of an older release", async () => {
    expect(await codec.read(await hashOfAnOlderRelease(TEA_SHOP))).toBe(TEA_SHOP);
  });

  it.each([
    ["title Tea Shop", "dGl0bGUgVGVhIFNob3A"],
    ["x", "eA"],
    ["ÿÿÿ????>>>>", "w7_Dv8O_Pz8_Pz4-Pj4"],
  ])("opens the uncompressed #m= link of %j, %j", async (text, golden) => {
    expect(await codec.read(`#m=${golden}`)).toBe(text);
  });

  it.each([[""], ["#section-2"], ["#"]])("finds no link in the hash %j", async (hash) => {
    expect(codec.holdsDocument(hash)).toBe(false);
    expect(await codec.read(hash)).toBeNull();
  });

  it("reads no map from a link cut off by a mail or chat client, but knows it for a link", async () => {
    const hash = await codec.hashOf(TEA_SHOP);
    const cutOff = hash.slice(0, -10);

    expect(codec.holdsDocument(cutOff)).toBe(true);
    expect(await codec.read(cutOff)).toBeNull();
  });

  it.each([["#mz=not-valid-deflate-data"], ["#mz=%%%***"], ["#mz="]])(
    "reads no map from the damaged link %j",
    async (hash) => {
      expect(await codec.read(hash)).toBeNull();
    },
  );

  it("reads no map from a link of blank text", async () => {
    expect(await codec.read(await codec.hashOf("  \n"))).toBeNull();
  });

  it("stops reading a link that inflates past five mebibytes", async () => {
    expect(await codec.read(await codec.hashOf("a".repeat(6 * 1024 * 1024)))).toBeNull();
  });
});

describe("MapLinkCodec.linkIn (pasted text)", () => {
  it("finds the link's hash in a whole pasted address", async () => {
    const hash = await codec.hashOf(TEA_SHOP);

    expect(MapLinkCodec.linkIn(`  https://wardley.example/editor${hash}\n`)).toBe(hash);
  });

  it("finds an older #m= link", () => {
    expect(MapLinkCodec.linkIn("https://x.example/#m=eA")).toBe("#m=eA");
  });

  it("finds none in text without a map link", () => {
    expect(MapLinkCodec.linkIn("component Tea [0.5, 0.5]")).toBeUndefined();
  });
});
