/** Text on the system clipboard. */
export class TextClipboard {
  readonly #clipboard: Clipboard | undefined;

  constructor(clipboard: Clipboard | undefined = navigator.clipboard) {
    this.#clipboard = clipboard;
  }

  /**
   * Copies text; resolves false when the clipboard is unavailable (an insecure origin such as
   * http://LAN-IP) or refuses the write, so callers never claim success blindly.
   */
  async copy(text: string): Promise<boolean> {
    if (!this.#clipboard?.writeText) return false;
    try {
      await this.#clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
}
