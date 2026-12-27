import { readText, serializeText } from "@miragon/business-model-canvas-dsl";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";
import {
  DeflateLinkCodec,
  type ShareLinkCodec,
  type WebDocumentStore,
} from "@miragon/modeler-shell/web";

export class CanonicalText {
  constructor(private readonly text: string) {}

  /** The canvas the text holds, as the canvas writes it: a blank text is a new canvas, as in VS Code. */
  value(): string {
    if (this.text.trim() === "") return businessModelCanvasNotation.newModelText(NEW_CANVAS_TITLE);
    return serializeText(readText(this.text).document);
  }
}

/**
 * The shell's `#mz=` link, read as a canvas: a link whose text is no canvas is broken.
 */
export class CanvasLinkCodec implements ShareLinkCodec {
  readonly #deflate = new DeflateLinkCodec();

  holdsDocument(hash: string): boolean {
    return this.#deflate.holdsDocument(hash);
  }

  async read(hash: string): Promise<string | null> {
    const text = await this.#deflate.read(hash);
    if (text === null) return null;
    try {
      return new CanonicalText(text).value();
    } catch {
      return null;
    }
  }

  hashOf(text: string): Promise<string> {
    return this.#deflate.hashOf(text);
  }
}

/**
 * The autosave in this browser, restored on a visit without a link. A kept text that is no canvas
 * any more comes back as it is and stays kept until the next edit, for a manual rescue.
 */
export class BrowserCanvasStore implements WebDocumentStore {
  constructor(
    private readonly storage: () => Storage,
    private readonly key: string,
  ) {}

  read(): string | undefined {
    let text: string | null;
    try {
      text = this.storage().getItem(this.key);
    } catch {
      return undefined;
    }
    if (text === null) return undefined;
    try {
      return new CanonicalText(text).value();
    } catch {
      return text;
    }
  }

  write(text: string | undefined): void {
    try {
      if (text === undefined) this.storage().removeItem(this.key);
      else this.storage().setItem(this.key, text);
    } catch {
      // The canvas still lives in the page and in its link.
    }
  }
}
