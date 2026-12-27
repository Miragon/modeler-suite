declare const markupBrand: unique symbol;

/** Markup a `MarkupWriter` built: only escaped values, so it may be nested as it is. */
export type Markup = string & { readonly [markupBrand]: true };

export type MarkupAttributes = Readonly<Record<string, string | number | undefined>>;

const MARKUP_ENTITIES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * Markup strings for the slots diagram-js and the hosts fill with `innerHTML` (palette and pad
 * entries, popup menu images, legend previews). Every text and attribute value is escaped, so a
 * value a host or a document hands in stays a value and never becomes markup.
 */
export class MarkupWriter {
  readonly #decimals: number | undefined;

  /** `decimals`: numbers rounded to that many places; left out, a number is written as it is. */
  constructor(options: { readonly decimals?: number } = {}) {
    this.#decimals = options.decimals;
  }

  /** `&`, `<`, `>`, `"` and `'` as entities, for a text or an attribute value. */
  static escape(value: string): string {
    return value.replace(/[&<>"']/g, (character) => MARKUP_ENTITIES[character] ?? character);
  }

  text(text: string): Markup {
    return MarkupWriter.escape(String(text)) as Markup;
  }

  /** Skips `undefined` attributes, so an optional value writes nothing rather than "undefined". */
  element(name: string, attributes: MarkupAttributes, ...children: readonly Markup[]): Markup {
    const serialized = Object.entries(attributes)
      .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
      .map(([attribute, value]) => ` ${attribute}="${MarkupWriter.escape(this.#formatted(value))}"`)
      .join("");
    const markup =
      children.length > 0
        ? `<${name}${serialized}>${children.join("")}</${name}>`
        : `<${name}${serialized}/>`;
    return markup as Markup;
  }

  #formatted(value: string | number): string {
    if (typeof value !== "number" || this.#decimals === undefined) return String(value);
    const scale = 10 ** this.#decimals;
    return String(Math.round(value * scale) / scale);
  }
}
