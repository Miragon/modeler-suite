/**
 * A model's picture as PNG bytes, with the size Confluence's exports show it at. The editor renders
 * its PNG at twice its size, so it shows at half its pixels.
 */
export class ModelPicture {
  readonly width: number;
  readonly height: number;
  readonly #png: Uint8Array;

  private constructor(png: Uint8Array) {
    this.#png = png;
    /** The IHDR chunk always follows the 8-byte signature: width at 16, height at 20. */
    const header = new DataView(png.buffer, png.byteOffset, png.byteLength);
    this.width = Math.round(header.getUint32(16) / 2);
    this.height = Math.round(header.getUint32(20) / 2);
  }

  static fromPng(png: Uint8Array): ModelPicture {
    const signature = [0x89, 0x50, 0x4e, 0x47];
    if (png.length < 24 || signature.some((byte, index) => png[index] !== byte)) {
      throw new Error("Not a PNG");
    }
    return new ModelPicture(png);
  }

  /** The picture as a `data:` URL, the form Confluence's PDF and Word exports take. */
  dataUrl(): string {
    let binary = "";
    for (let offset = 0; offset < this.#png.length; offset += 0x8000) {
      binary += String.fromCharCode(...this.#png.subarray(offset, offset + 0x8000));
    }
    return `data:image/png;base64,${btoa(binary)}`;
  }
}
