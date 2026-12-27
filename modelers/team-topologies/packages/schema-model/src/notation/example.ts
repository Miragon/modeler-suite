import { SAMPLE_DOCUMENT } from "../sample.js";
import { Topology } from "../topology.js";

/** The bundled example diagram (the web app's start), as its file holds it. */
export const EXAMPLE_TEXT = Topology.of(SAMPLE_DOCUMENT).text();

/** Insert example of the empty-file hint: the bundled example added to a document. */
export class ExampleInsertion {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  static #topologyOf(text: string): Topology | undefined {
    try {
      return Topology.parse(text);
    } catch {
      return undefined;
    }
  }

  /**
   * The document with the example's elements added (guide §13.5); its title and other tools' fields
   * stay. Unchanged when it is no valid diagram or its ids collide with the example's.
   */
  result(): string {
    const text = this.#text;
    const current = ExampleInsertion.#topologyOf(text);
    if (!current) return text;
    const titled = /"title"\s*:/.test(text) ? current : current.withTitle(SAMPLE_DOCUMENT.title);
    const combined = titled.withElementsOf(Topology.of(SAMPLE_DOCUMENT));
    if (combined.idProblems().length > 0) return text;
    const serialized = combined.text();
    return text.includes("\r\n") ? serialized.replace(/\n/g, "\r\n") : serialized;
  }
}
