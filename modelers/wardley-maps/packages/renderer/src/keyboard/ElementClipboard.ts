import type { WardleyCopyPaste } from "../modeling/index.js";

/**
 * The copied elements beside the system clipboard. They live in memory, so the browser cannot tell
 * which of the two is newer. After the page lost focus or saw a text copy, the system clipboard may
 * hold something newer (e.g. map text to import): the browser's paste event reaches the host first,
 * and the elements are pasted only when nobody consumed it.
 */
export class ElementClipboard {
  readonly #copyPaste: WardleyCopyPaste;
  #internalIsNewest = false;
  #deferredPaste: ReturnType<typeof setTimeout> | undefined;

  constructor(copyPaste: WardleyCopyPaste) {
    this.#copyPaste = copyPaste;
  }

  attach(): void {
    window.addEventListener("blur", this.#markSystemClipboardNewer);
    document.addEventListener("copy", this.#markSystemClipboardNewer);
    document.addEventListener("cut", this.#markSystemClipboardNewer);
    window.addEventListener("paste", this.#onPaste);
  }

  detach(): void {
    clearTimeout(this.#deferredPaste);
    window.removeEventListener("blur", this.#markSystemClipboardNewer);
    document.removeEventListener("copy", this.#markSystemClipboardNewer);
    document.removeEventListener("cut", this.#markSystemClipboardNewer);
    window.removeEventListener("paste", this.#onPaste);
  }

  copy(event: KeyboardEvent): void {
    if (!this.#copyPaste.copy()) return;
    event.preventDefault();
    this.#internalIsNewest = true;
  }

  duplicate(): void {
    if (this.#copyPaste.duplicate()) this.#internalIsNewest = true;
  }

  paste(event: KeyboardEvent): void {
    if (this.#internalIsNewest) {
      if (this.#copyPaste.paste()) event.preventDefault();
      return;
    }
    clearTimeout(this.#deferredPaste);
    this.#deferredPaste = setTimeout(() => {
      this.#deferredPaste = undefined;
      this.#copyPaste.paste();
    }, 0);
  }

  readonly #markSystemClipboardNewer = (): void => {
    this.#internalIsNewest = false;
  };

  readonly #onPaste = (event: ClipboardEvent): void => {
    if (this.#deferredPaste === undefined || !event.defaultPrevented) return;
    clearTimeout(this.#deferredPaste);
    this.#deferredPaste = undefined;
  };
}
