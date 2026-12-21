import { describe, expect, it } from "vitest";

import { ExportedBlob } from "./index.js";

describe("ExportedBlob", () => {
  it("gives a PNG's bytes in Base64, without a data-URL prefix", async () => {
    const pngSignature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const blob = new Blob([pngSignature], { type: "image/png" });
    expect(await new ExportedBlob(blob).base64()).toBe("iVBORw0KGgo=");
  });

  it("gives an empty blob as an empty text", async () => {
    expect(await new ExportedBlob(new Blob([])).base64()).toBe("");
  });

  it("keeps every byte of a blob longer than one chunk", async () => {
    const bytes = new Uint8Array(0x8000 * 2 + 3).map((_, index) => index % 256);
    const base64 = await new ExportedBlob(new Blob([bytes])).base64();
    expect(new Uint8Array(Buffer.from(base64, "base64"))).toEqual(bytes);
  });

  it("rejects a blob that cannot be read", async () => {
    const unreadable = { arrayBuffer: () => Promise.reject(new Error("gone")) } as unknown as Blob;
    await expect(new ExportedBlob(unreadable).base64()).rejects.toThrow("gone");
  });
});
