import { Lexer } from "./lexer.js";

/** A source line split into its code and its comments. */
interface StrippedLine {
  readonly code: string;
  readonly comments: readonly string[];
}

/** The comments of a `.storm` text, read line by line: `//`, and `/* *\/`, which may span lines. */
export class StormComments {
  #inBlockComment = false;

  /** The line's code and its comments in order, which the parser keeps losslessly. */
  strip(raw: string): StrippedLine {
    const comments: string[] = [];
    let working = raw;
    if (this.#inBlockComment) {
      const close = working.indexOf("*/");
      if (close < 0) return { code: "", comments: [raw] };
      comments.push(working.slice(0, close + 2));
      working = working.slice(close + 2);
      this.#inBlockComment = false;
    }
    let open = new Lexer(working).indexOfOutsideQuotes("/*");
    while (open >= 0) {
      const close = working.indexOf("*/", open + 2);
      if (close < 0) {
        comments.push(working.slice(open));
        working = working.slice(0, open);
        this.#inBlockComment = true;
        break;
      }
      comments.push(working.slice(open, close + 2));
      working = `${working.slice(0, open)} ${working.slice(close + 2)}`;
      open = new Lexer(working).indexOfOutsideQuotes("/*");
    }
    const { code, comment } = new Lexer(working).splitLineComment();
    if (comment !== null) comments.push(comment);
    return { code, comments };
  }
}
