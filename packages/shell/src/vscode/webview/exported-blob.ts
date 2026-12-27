/** Characters per `String.fromCharCode` call: far below the engines' limit on arguments. */
const CHUNK_LENGTH = 0x8000;

/**
 * A picture the webview rendered, as the extension's `export` message carries it: the webview's
 * messages are JSON, so a PNG crosses as Base64.
 */
export class ExportedBlob {
  constructor(private readonly blob: Blob) {}

  /** The bytes in Base64, without a data-URL prefix. Rejects when the blob cannot be read. */
  async base64(): Promise<string> {
    const bytes = new Uint8Array(await this.blob.arrayBuffer());
    let binary = "";
    for (let start = 0; start < bytes.length; start += CHUNK_LENGTH) {
      binary += String.fromCharCode(...bytes.subarray(start, start + CHUNK_LENGTH));
    }
    return btoa(binary);
  }
}
