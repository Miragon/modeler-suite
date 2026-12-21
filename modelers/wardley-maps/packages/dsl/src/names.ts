/**
 * How names, texts and numbers are written into the DSL. Shared by the serializer and the parser:
 * the parser reads them the way the serializer will write them, so a second parse yields the same
 * model.
 */
import { CommentStripper } from "./lexer.js";

/** Types referenced BY THEIR NAME in the OWM DSL (edge endpoints + namespace). */
export const NAMED_TYPES: ReadonlySet<string> = new Set([
  "anchor",
  "component",
  "accelerator",
  "submap",
]);

/** How a name or a text is spelled on a DSL line, and read back. */
export class DslText {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  static #defaultName(type: string): string {
    switch (type) {
      case "anchor":
        return "User";
      case "accelerator":
        return "Accelerator";
      case "submap":
        return "Submap";
      case "pipeline":
        return "Pipeline";
      default:
        return "Component";
    }
  }

  /**
   * Comment markers would cut the line on the next parse, so they are written with U+2215 instead
   * of "/". `//` directly after ":" stays: the parser reads it as part of an address (`https://`).
   * So do markers inside a flow value `+'…'`, which the parser does not read as comments either.
   */
  escapeCommentMarkers(): string {
    return CommentStripper.rewriteOutsideFlowValues(this.#text, (part) =>
      part.replace(/\/\*/g, `${DIVISION_SLASH}*`).replace(/(?<!:)\/\//g, DIVISION_SLASH.repeat(2)),
    );
  }

  /** The text as it is written on one DSL line: line breaks become spaces, comment markers are escaped. */
  written(): string {
    return new DslText(this.#text.replace(/\r?\n/g, " ")).escapeCommentMarkers();
  }

  /**
   * Notes, annotations and names keep their line breaks as a literal `\n`, so the line-based DSL
   * stays one line per statement. A real backslash followed by "n" cannot be told apart: it reads
   * back as a line break.
   */
  lineBreaksAsWritten(): string {
    return this.#text.replace(/\r?\n/g, "\\n");
  }

  readLineBreaks(): string {
    return this.#text.replace(/\\n/g, "\n");
  }

  /** Note and annotation texts keep their line breaks as a literal `\n`. */
  writtenAsNote(): string {
    return new DslText(this.escapeCommentMarkers()).lineBreaksAsWritten();
  }

  /**
   * The text written as a name, where a link line reads its names, so nothing in it may read as
   * link syntax: `->` becomes `→`, a `+` that would start a flow operator (`+>`, `+<`, `+'`)
   * becomes `＋`, and a leading `{` (which would open a pipeline block) becomes `｛`. Line breaks
   * inside the name are written as a literal `\n`; leading and trailing ones are dropped. An empty
   * name gets the type's default.
   */
  writtenAsName(elementType: string): string {
    const name = this.#text
      .replace(/->/g, "→")
      .replace(/\+(?=['<>])/g, FULLWIDTH_PLUS)
      .trim()
      .replace(/^\{/, FULLWIDTH_LEFT_BRACE);
    return (
      new DslText(new DslText(name).lineBreaksAsWritten()).escapeCommentMarkers() ||
      DslText.#defaultName(elementType)
    );
  }

  /** A name as written, without the line breaks and spaces around it. */
  withoutOuterLineBreaks(): string {
    return new DslText(this.readLineBreaks().trim()).lineBreaksAsWritten();
  }
}

const DIVISION_SLASH = "∕";
const FULLWIDTH_PLUS = "＋";
const FULLWIDTH_LEFT_BRACE = "｛";

/** Hands out names that are unique within the DSL: a repeated name gets a suffix (`Name 2`). */
export class UniqueNames {
  private readonly used = new Set<string>();

  claim(base: string): string {
    let name = base;
    let suffix = 2;
    while (this.used.has(name)) name = `${base} ${suffix++}`;
    this.used.add(name);
    return name;
  }

  /** Takes a name as it is, even when it is already taken (a name the source text already uses). */
  reserve(name: string): void {
    this.used.add(name);
  }
}
