/** One text, read with the character classes of the reference parser. */
export class Characters {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  /*
   * The character classes of the reference parser (Structurizr 6.2.4 runs on Java 17 or later),
   * so the lexer splits, trims and classifies exactly where Structurizr does.
   */

  /** `Character.isWhitespace(char)`: the tokenizer's separator and `String.stripLeading()`. */
  static isJavaWhitespace(code: number): boolean {
    if (code <= 0x20) {
      return code === 0x20 || (code >= 0x09 && code <= 0x0d) || (code >= 0x1c && code <= 0x1f);
    }
    if (code < 0x1680) {
      return false;
    }
    return (
      code === 0x1680 ||
      (code >= 0x2000 && code <= 0x200a && code !== 0x2007) ||
      code === 0x2028 ||
      code === 0x2029 ||
      code === 0x205f ||
      code === 0x3000
    );
  }

  /** `\s` of a `java.util.regex.Pattern` without UNICODE_CHARACTER_CLASS: `[ \t\n\x0B\f\r]`. */
  static #isRegexSpace(code: number): boolean {
    return code === 0x20 || (code >= 0x09 && code <= 0x0d);
  }

  /**
   * A character an editor shows as nothing or as a plain space that `Character.isWhitespace`
   * doesn't count: controls, the no-break spaces, the zero-width spaces and joiners.
   */
  static #isInvisibleCharacter(code: number): boolean {
    return (
      code < 0x20 ||
      (code >= 0x7f && code <= 0x9f) ||
      code === 0xa0 ||
      code === 0x2007 ||
      code === 0x202f ||
      (code >= 0x200b && code <= 0x200d) ||
      code === 0x2060 ||
      code === 0xfeff
    );
  }

  /** Whether the text holds only characters that look like no text at all. */
  isInvisibleText(): boolean {
    if (this.#text.length === 0) {
      return false;
    }
    for (let index = 0; index < this.#text.length; index += 1) {
      if (!Characters.#isInvisibleCharacter(this.#text.charCodeAt(index))) {
        return false;
      }
    }
    return true;
  }

  /** What `.` of a Java pattern refuses to match without DOTALL. */
  static #isJavaLineTerminator(code: number): boolean {
    return code === 0x0a || code === 0x0d || code === 0x85 || code === 0x2028 || code === 0x2029;
  }

  /** `String.trim()` cuts every character up to U+0020 from both ends, NUL and other controls too. */
  javaTrimBounds(): { readonly start: number; readonly end: number } {
    let start = 0;
    let end = this.#text.length;
    while (start < end && this.#text.charCodeAt(start) <= 0x20) {
      start += 1;
    }
    while (end > start && this.#text.charCodeAt(end - 1) <= 0x20) {
      end -= 1;
    }
    return { start, end };
  }

  javaTrim(): string {
    const { start, end } = this.javaTrimBounds();
    return this.#text.slice(start, end);
  }

  /** The count of leading characters `String.stripLeading()` removes. */
  javaLeadingWhitespace(from = 0, to = this.#text.length): number {
    let index = from;
    while (index < to && Characters.isJavaWhitespace(this.#text.charCodeAt(index))) {
      index += 1;
    }
    return index - from;
  }

  /** `EMPTY_LINE_PATTERN` `^\s*` with `matches()`. */
  isEmptyLine(): boolean {
    for (let index = 0; index < this.#text.length; index += 1) {
      if (!Characters.#isRegexSpace(this.#text.charCodeAt(index))) {
        return false;
      }
    }
    return true;
  }

  /** `COMMENT_PATTERN` `^\s*?(//|#).*$` with `matches()`: a whole-line `//` or `#` comment. */
  isCommentLine(): boolean {
    let index = 0;
    while (index < this.#text.length && Characters.#isRegexSpace(this.#text.charCodeAt(index))) {
      index += 1;
    }
    let rest: number;
    if (this.#text.startsWith("//", index)) {
      rest = index + 2;
    } else if (this.#text.charCodeAt(index) === 0x23) {
      rest = index + 1;
    } else {
      return false;
    }
    for (; rest < this.#text.length; rest += 1) {
      if (Characters.#isJavaLineTerminator(this.#text.charCodeAt(rest))) {
        return false;
      }
    }
    return true;
  }

  /** `IDENTIFIER_PATTERN` `\w[a-zA-Z0-9_-]*` (Java `\w` is ASCII) and no leading `-`. */
  isAssignableIdentifier(): boolean {
    if (this.#text.length === 0) {
      return false;
    }
    for (let index = 0; index < this.#text.length; index += 1) {
      const code = this.#text.charCodeAt(index);
      const word =
        (code >= 0x30 && code <= 0x39) ||
        (code >= 0x41 && code <= 0x5a) ||
        (code >= 0x61 && code <= 0x7a) ||
        code === 0x5f;
      if (!word && (index === 0 || code !== 0x2d)) {
        return false;
      }
    }
    return true;
  }

  static #isSubstitutionNameCharacter(code: number): boolean {
    return (
      (code >= 0x30 && code <= 0x39) ||
      (code >= 0x41 && code <= 0x5a) ||
      (code >= 0x61 && code <= 0x7a) ||
      code === 0x5f ||
      code === 0x2d ||
      code === 0x2e
    );
  }

  /** Whether `STRING_SUBSTITUTION_PATTERN` `\$\{[a-zA-Z0-9-_.]+?}` finds a match. */
  hasSubstitution(): boolean {
    let from = this.#text.indexOf("${");
    while (from !== -1) {
      let index = from + 2;
      while (
        index < this.#text.length &&
        Characters.#isSubstitutionNameCharacter(this.#text.charCodeAt(index))
      ) {
        index += 1;
      }
      if (index > from + 2 && this.#text.charCodeAt(index) === 0x7d) {
        return true;
      }
      from = this.#text.indexOf("${", from + 2);
    }
    return false;
  }

  /** `Tokens.get`: `\"` becomes `"`, then `\n` becomes a line break; nothing else is an escape. */
  unescapeToken(): string {
    return this.#text.replaceAll('\\"', '"').replaceAll("\\n", "\n");
  }
}
