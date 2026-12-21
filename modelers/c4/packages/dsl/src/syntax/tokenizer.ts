/*
 * `Tokenizer.tokenize` of the reference parser, on a logical line, with each token mapped back
 * to its source range.
 */
import type { Token } from "../types.js";
import { Characters } from "./characters.js";
import type { LogicalLine } from "./logicalLines.js";

const QUOTE = 0x22;
const BACKSLASH = 0x5c;

/** Each token's text as the tokenizer emits it: before constants are substituted and escapes resolved. */
const escapedTexts = new WeakMap<Token, string>();

/** The tokenizer on one logical line of a text. */
export class Tokenizer {
  readonly #text: string;
  readonly #line: LogicalLine;

  constructor(text: string, line: LogicalLine) {
    this.#text = text;
    this.#line = line;
  }

  /**
   * A token's text before `Tokens.get` resolves `\"` and `\n`, with a text block's content in place.
   * Structurizr substitutes `${NAME}` into this text first and unescapes afterwards; a builder that
   * wants the same value does both, in that order, on this text.
   */
  static escapedText(token: Token): string {
    return escapedTexts.get(token) ?? token.value;
  }

  #makeToken(pending: Pending, endIndex: number): Token {
    const line = this.#line;
    const start = line.offsets[pending.start] ?? line.start;
    const end = (line.offsets[endIndex - 1] ?? start) + 1;
    const escaped = pending.parts.join("");
    const token: Token = {
      value: new Characters(escaped).unescapeToken(),
      raw: this.#text.slice(start, end),
      quoted: pending.quoted,
      textBlock: pending.textBlock,
      substitutes: new Characters(escaped).hasSubstitution(),
      range: { start, end },
    };
    escapedTexts.set(token, escaped);
    return token;
  }

  /** The tokens of a logical line: whitespace-separated, a quote opens a string only at a token's start. */
  tokenize(): Token[] {
    const line = this.#line;
    const tokens: Token[] = [];
    const { chars, placeholder } = line;
    const blockValue = line.textBlock?.value ?? "";
    const bounds = new Characters(chars).javaTrimBounds();
    let pending: Pending | undefined;
    for (let index = bounds.start; index < bounds.end; index += 1) {
      const code = chars.charCodeAt(index);
      if (pending === undefined) {
        if (index === placeholder) {
          pending = { start: index, quoted: false, parts: [blockValue], textBlock: true };
        } else if (code === QUOTE) {
          pending = { start: index, quoted: true, parts: [], textBlock: false };
        } else if (!Characters.isJavaWhitespace(code)) {
          pending = { start: index, quoted: false, parts: [chars.charAt(index)], textBlock: false };
        }
      } else if (index === placeholder) {
        pending.parts.push(blockValue);
        pending.textBlock = true;
      } else if (code === QUOTE && chars.charCodeAt(index - 1) === BACKSLASH) {
        pending.parts.push('"');
      } else if (pending.quoted && code === QUOTE) {
        tokens.push(this.#makeToken(pending, index + 1));
        pending = undefined;
      } else if (!pending.quoted && Characters.isJavaWhitespace(code)) {
        tokens.push(this.#makeToken(pending, index));
        pending = undefined;
      } else {
        pending.parts.push(chars.charAt(index));
      }
    }
    if (pending !== undefined) {
      tokens.push(this.#makeToken(pending, bounds.end));
    }
    return tokens;
  }
}

interface Pending {
  start: number;
  quoted: boolean;
  parts: string[];
  textBlock: boolean;
}
