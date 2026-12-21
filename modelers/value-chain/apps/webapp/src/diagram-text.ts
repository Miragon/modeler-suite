import { documentFromText } from "@miragon/value-chain-schema-model";
import { DeflateLinkCodec, type ShareLinkCodec } from "@miragon/modeler-shell/web";

/** A text the web app reads as a value chain diagram. */
export class DiagramText {
  constructor(private readonly text: string) {}

  /** Whether the text opens as a value chain diagram; a blank text is an empty one. */
  opens(): boolean {
    try {
      documentFromText(this.text);
      return true;
    } catch {
      return false;
    }
  }
}

/** The shell's `#mz=` links; a link whose text is no diagram reads as broken. */
export class DiagramLinkCodec implements ShareLinkCodec {
  readonly #links = new DeflateLinkCodec();

  holdsDocument(hash: string): boolean {
    return this.#links.holdsDocument(hash);
  }

  async read(hash: string): Promise<string | null> {
    const text = await this.#links.read(hash);
    return text !== null && new DiagramText(text).opens() ? text : null;
  }

  hashOf(text: string): Promise<string> {
    return this.#links.hashOf(text);
  }
}
