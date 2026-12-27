import type {
  Finding,
  ModelOutline,
  ModelTextMerge,
  NotationDescriptor,
} from "@miragon/modeler-api";

/** What a modeler's Confluence app brings: its manifest's module key and its notation. */
export interface ConfluenceNotationOptions {
  /** The custom content and macro module key in the manifest, such as `event-storming-board`. */
  readonly moduleKey: string;
  /** The notation's descriptor, from its format package's `./notation` entry. */
  readonly notation: NotationDescriptor;
  /**
   * What refuses an agent's save, one line each; by default every finding of the notation. A
   * notation whose findings include advice names only what the canvas could not show.
   */
  readonly refusals?: ((text: string) => readonly string[]) | undefined;
}

/**
 * One notation in Confluence, read from its descriptor. Everything that differs between Event
 * Storming, Wardley Maps and the others comes from here; the rest of the package knows no notation.
 */
export class ConfluenceNotation {
  readonly #options: ConfluenceNotationOptions;

  private constructor(options: ConfluenceNotationOptions) {
    this.#options = options;
  }

  static of(options: ConfluenceNotationOptions): ConfluenceNotation {
    return new ConfluenceNotation(options);
  }

  get moduleKey(): string {
    return this.#options.moduleKey;
  }

  /** What a model is called, such as "Event Storming board". */
  get name(): string {
    return this.#options.notation.name;
  }

  /** What the notation's models are called together, as a filter: "Wardley Maps". */
  get collectionName(): string {
    return this.#options.notation.collectionName;
  }

  /** The file suffix of the model's text, such as `.storm`. */
  get fileSuffix(): string {
    return this.#options.notation.fileSuffixes[0] ?? "";
  }

  /** The text a new model called `title` starts with: a new model with the example in it. */
  newModelText(title: string): string {
    const notation = this.#options.notation;
    return notation.withExampleInserted(notation.newModelText(title));
  }

  get merge(): ModelTextMerge {
    return this.#options.notation.merge;
  }

  /** What refuses an agent's save of `text`; empty when nothing does. */
  findings(text: string): readonly string[] {
    const refusals = this.#options.refusals;
    if (refusals) return refusals(text);
    return this.#options.notation.findings(text).map(ConfluenceNotation.#findingLine);
  }

  outline(text: string): ModelOutline {
    return this.#options.notation.outline(text);
  }

  /** `line 3, column 5: message (the text)`, as an agent reads it. */
  static #findingLine({ line, column, message, text }: Finding): string {
    const place = column === undefined ? `line ${line}` : `line ${line}, column ${column}`;
    return text ? `${place}: ${message} (${text})` : `${place}: ${message}`;
  }
}
