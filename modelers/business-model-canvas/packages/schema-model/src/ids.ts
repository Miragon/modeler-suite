/**
 * A sticky's id as a file and the canvas can hold it: letters, digits, `-` and `_`, starting with a
 * letter or digit, and no name of `Object.prototype`, since diagram-js keeps its elements in a
 * plain object.
 */
export class StickyId {
  static readonly #PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
  static readonly #RESERVED: ReadonlySet<string> = new Set(
    Object.getOwnPropertyNames(Object.prototype),
  );

  private constructor(private readonly value: string) {}

  /** The id `text` is, or `undefined` when it can be none. */
  static parse(text: string): StickyId | undefined {
    return StickyId.#PATTERN.test(text) && !StickyId.#RESERVED.has(text)
      ? new StickyId(text)
      : undefined;
  }

  toString(): string {
    return this.value;
  }
}
