import type { WardleyMap } from "@miragon/wardley-schema-model";
import { CommentStripper } from "./lexer.js";
import { parseDSLWithSourceMap, type SourceMap } from "./parser.js";

export interface SourceLine {
  /** Without its line break. */
  readonly text: string;
  /** Empty for a last line without one. */
  readonly lineBreak: string;
}

export interface LineShape {
  readonly indent: string;
  /** The statement part, trimmed: no indentation, no comment. */
  readonly code: string;
  /** The end of a block comment the line starts in (up to its `*\/`), or empty. */
  readonly commentHead: string;
  /** Whitespace and comment after the code, or empty. */
  readonly commentTail: string;
  /** Whether the code can be replaced without touching the comments. */
  readonly editable: boolean;
  readonly endsInBlockComment: boolean;
}

/** The text `patchDSL` writes into: its lines, what each holds, and the map it reads as. */
export class PatchSource {
  readonly lines: readonly SourceLine[];
  readonly shapes: readonly LineShape[];
  readonly map: WardleyMap;
  readonly sourceMap: SourceMap;
  readonly lineBreak: string;
  readonly endsWithLineBreak: boolean;

  constructor(text: string) {
    this.lines = PatchSource.#splitLines(text);
    const parsed = parseDSLWithSourceMap(text);
    const crlf = (text.match(/\r\n/g) ?? []).length;
    const lf = (text.match(/\n/g) ?? []).length - crlf;
    this.shapes = PatchSource.#shapeLines(this.lines);
    this.map = parsed.map;
    this.sourceMap = parsed.sourceMap;
    this.lineBreak = crlf > lf ? "\r\n" : "\n";
    this.endsWithLineBreak = text === "" || text.endsWith("\n");
  }

  /** `text` in the line breaks of the source, ending as the source ends. */
  withLineBreaks(text: string): string {
    if (this.lines.length === 0) return text;
    const withBreaks = this.lineBreak === "\n" ? text : text.replace(/\n/g, this.lineBreak);
    return this.endsWithLineBreak ? withBreaks : withBreaks.replace(/\r?\n$/, "");
  }

  /** Splits like the parser: at `\n` or `\r\n`; the break ending the last line starts no new one. */
  static #splitLines(text: string): SourceLine[] {
    const lines: SourceLine[] = [];
    const lineBreaks = /\r?\n/g;
    let start = 0;
    for (let match = lineBreaks.exec(text); match; match = lineBreaks.exec(text)) {
      lines.push({ text: text.slice(start, match.index), lineBreak: match[0] });
      start = match.index + match[0].length;
    }
    if (start < text.length) lines.push({ text: text.slice(start), lineBreak: "" });
    return lines;
  }

  static #withoutTrailingCarriageReturns(text: string): string {
    let end = text.length;
    while (end > 0 && text.charCodeAt(end - 1) === 13) end--;
    return text.slice(0, end);
  }

  static #shapeLines(lines: readonly SourceLine[]): LineShape[] {
    const comments = new CommentStripper();
    return lines.map(({ text }) => {
      const raw = PatchSource.#withoutTrailingCarriageReturns(text);
      const startsInBlockComment = comments.insideBlockComment;
      let fragments = comments.strip(raw).comments;
      let rest = raw;
      let commentHead = "";
      let commentTail = "";
      let editable = true;
      if (startsInBlockComment) {
        // A statement after the end of a block comment is editable; the comment part stays verbatim.
        const head = fragments[0];
        if (head?.endsWith("*/") && raw.startsWith(head)) {
          commentHead = head;
          rest = raw.slice(head.length);
          fragments = fragments.slice(1);
        } else {
          editable = false;
        }
      }
      let codePart = rest;
      if (editable && fragments.length) {
        const comment = fragments[0]!;
        if (fragments.length > 1 || !rest.endsWith(comment)) {
          editable = false;
        } else {
          const beforeComment = rest.slice(0, rest.length - comment.length);
          codePart = beforeComment.trimEnd();
          commentTail = beforeComment.slice(codePart.length) + comment;
        }
      }
      return {
        indent: /^\s*/.exec(codePart)![0],
        code: codePart.trim(),
        commentHead,
        commentTail,
        editable,
        endsInBlockComment: comments.insideBlockComment,
      };
    });
  }
}
