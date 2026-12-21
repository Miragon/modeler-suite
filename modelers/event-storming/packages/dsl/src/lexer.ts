// Line-oriented helpers of the `.storm` DSL, which needs no tokenizer.

import { LARGEST_DRAWABLE_NUMBER } from "@miragon/event-storming-schema-model";

export interface ParsedCoords {
  readonly a: number;
  readonly b: number;
}

const COORDS_RE = /\[\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\]/;

/** Order stays raw (a, b). */
export function parseCoords(line: string): ParsedCoords | null {
  const m = COORDS_RE.exec(line);
  if (!m) return null;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (!Lexer.drawablePair(a, b)) return null;
  return { a, b };
}

// `[^[\]]` (tuples cannot contain '[') + bounded whitespace keep the scan linear (ReDoS-safe).
const MULTI_COORDS_RE = /\[\s{0,8}(\[[^[\]]*\](?:\s{0,8},\s{0,8}\[[^[\]]*\])+)\s{0,8}\]/;

// `(color #rrggbb)` or `(color green)`, read after the coordinates so a name may hold parentheses.
const COLOR_RE = /\(\s*color\s+(#[0-9a-fA-F]{3,8}|[a-zA-Z][\w-]*)\s*\)/i;

// `(on <Host Name>)`, the last suffix: the host name runs to the line's final `)`, so it may hold
// parentheses. Read before the other suffixes, which a host name may contain.
const ON_RE = /\(\s*on\s+/i;

// `(id <id>)`, in a charset that cannot collide with the line grammar (no `)`, whitespace or `#`).
export const ID_CHARSET_RE = /^[A-Za-z0-9_-]+$/;

const ID_RE = /\(\s*id\s+([A-Za-z0-9_-]+)\s*\)/i;

// Any `(id …)` group — catches malformed variants so the caller can report a diagnostic.
const ID_PRESENT_RE = /\(\s*id\b[^)]*\)/i;

// `(size <w>x<h>)` on a note, read after the coordinates so `(size 1x1)` in the text survives.
const SIZE_RE = /\(\s*size\s+([\d.]+)\s*x\s*([\d.]+)\s*\)/i;

// Any `(size …)` group — catches malformed variants so the caller can report a diagnostic.
const SIZE_PRESENT_RE = /\(\s*size\b[^)]*\)/i;

// `(align <horizontal> <vertical>)` on a note, read after the coordinates so the text may hold it.
const ALIGN_RE = /\(\s*align\s+(left|center|right)\s+(top|middle|bottom)\s*\)/i;

// Any `(align …)` group — catches malformed variants so the caller can report a diagnostic.
const ALIGN_PRESENT_RE = /\(\s*align\b[^)]*\)/i;

/** First word (keyword) of a line, lowercased. */
export function keywordOf(line: string): string {
  const m = /^\s*([A-Za-z][\w-]*)/.exec(line);
  return m ? m[1]!.toLowerCase() : "";
}

export function slug(label: string): string {
  return (
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_/, "")
      .replace(/_$/, "") || "x"
  );
}
/** The line-oriented readers of the `.storm` DSL over one line: tuples, suffixes, comments and names. */
export class Lexer {
  readonly #line: string;

  constructor(line: string) {
    this.#line = line;
  }

  // A number beyond the canvas's range is unreadable like `1.2.3`, so its line stays in
  // rawPassthrough; JSON boards share the bound.
  static #isDrawable(value: number): boolean {
    return Math.abs(value) <= LARGEST_DRAWABLE_NUMBER;
  }

  static drawablePair(a: number, b: number): boolean {
    return Lexer.#isDrawable(a) && Lexer.#isDrawable(b);
  }

  /** Splits the line at its first `[a, b]` tuple; the suffixes are read after it only. */
  splitAtCoords(): { name: string; coords: ParsedCoords; suffix: string } | null {
    const m = COORDS_RE.exec(this.#line);
    if (!m) return null;
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (!Lexer.drawablePair(a, b)) return null;
    return {
      name: this.#line.slice(0, m.index).trim(),
      coords: { a, b },
      suffix: this.#line.slice(m.index + m[0].length),
    };
  }

  /** Extracts a tuple list `[[a,b],[c,d],…]` (freeform `line` drawing) — or null. */
  parseMultiCoords(): { tuples: ParsedCoords[]; rest: string } | null {
    const m = MULTI_COORDS_RE.exec(this.#line);
    if (!m) return null;
    const tuples: ParsedCoords[] = [];
    const inner = /\[\s{0,8}([-\d.]+)\s{0,8},\s{0,8}([-\d.]+)\s{0,8}\]/g;
    let t: RegExpExecArray | null;
    while ((t = inner.exec(m[1]!))) {
      const a = Number(t[1]);
      const b = Number(t[2]);
      if (!Lexer.drawablePair(a, b)) return null;
      tuples.push({ a, b });
    }
    if (!tuples.length) return null;
    return { tuples, rest: this.#line.replace(MULTI_COORDS_RE, " ") };
  }

  /** Splits off a `//` comment, outside quotes and not after `:` (`https://`). */
  splitLineComment(): { code: string; comment: string | null } {
    let inQuote = false;
    for (let i = 0; i < this.#line.length - 1; i++) {
      const ch = this.#line[i];
      if (ch === "'") inQuote = !inQuote;
      else if (!inQuote && ch === "/" && this.#line[i + 1] === "/" && this.#line[i - 1] !== ":") {
        return { code: this.#line.slice(0, i), comment: this.#line.slice(i) };
      }
    }
    return { code: this.#line, comment: null };
  }

  /** First occurrence of `needle` outside `'…'` quotes — or -1. */
  indexOfOutsideQuotes(needle: string): number {
    let inQuote = false;
    for (let i = 0; i + needle.length <= this.#line.length; i++) {
      const ch = this.#line[i];
      if (ch === "'") {
        inQuote = !inQuote;
        continue;
      }
      if (!inQuote && this.#line.startsWith(needle, i)) return i;
    }
    return -1;
  }

  parseColor(): { color?: string; rest: string } {
    const m = COLOR_RE.exec(this.#line);
    if (!m || !m[1]) return { rest: this.#line };
    return { color: m[1], rest: this.#line.replace(COLOR_RE, " ") };
  }

  parseOn(): { host?: string; rest: string } {
    const m = ON_RE.exec(this.#line);
    if (!m) return { rest: this.#line };
    const start = m.index + m[0].length;
    const close = this.#line.lastIndexOf(")");
    if (close < start) return { rest: this.#line };
    const host = this.#line.slice(start, close).trim();
    if (!host) return { rest: this.#line };
    return { host, rest: `${this.#line.slice(0, m.index)} ${this.#line.slice(close + 1)}` };
  }

  parseId(): {
    id?: string;
    /** The matched `(id …)` text when present but unreadable (illegal charset). */
    invalid?: string;
    rest: string;
  } {
    const m = ID_RE.exec(this.#line);
    if (m?.[1]) return { id: m[1], rest: this.#line.replace(ID_RE, " ") };
    const p = ID_PRESENT_RE.exec(this.#line);
    if (!p) return { rest: this.#line };
    return { invalid: p[0], rest: this.#line.replace(ID_PRESENT_RE, " ") };
  }

  parseSize(): {
    size?: { width: number; height: number };
    /** The matched `(size …)` text when present but unreadable (malformed or non-positive). */
    invalid?: string;
    rest: string;
  } {
    const m = SIZE_RE.exec(this.#line);
    if (m) {
      const width = Number(m[1]);
      const height = Number(m[2]);
      // Non-positive, NaN (`1.2.3`) or beyond the canvas falls through to the malformed branch.
      if (width > 0 && height > 0 && Lexer.#isDrawable(width) && Lexer.#isDrawable(height)) {
        return { size: { width, height }, rest: this.#line.replace(SIZE_RE, " ") };
      }
    }
    const p = SIZE_PRESENT_RE.exec(this.#line);
    if (!p) return { rest: this.#line };
    return { invalid: p[0], rest: this.#line.replace(SIZE_PRESENT_RE, " ") };
  }

  parseAlign(): {
    align?: {
      horizontal: "left" | "center" | "right";
      vertical: "top" | "middle" | "bottom";
    };
    /** The matched `(align …)` text when present but unreadable (unknown/missing axis words). */
    invalid?: string;
    rest: string;
  } {
    const m = ALIGN_RE.exec(this.#line);
    if (m) {
      return {
        align: {
          horizontal: m[1]!.toLowerCase() as "left" | "center" | "right",
          vertical: m[2]!.toLowerCase() as "top" | "middle" | "bottom",
        },
        rest: this.#line.replace(ALIGN_RE, " "),
      };
    }
    const p = ALIGN_PRESENT_RE.exec(this.#line);
    if (!p) return { rest: this.#line };
    return { invalid: p[0], rest: this.#line.replace(ALIGN_PRESENT_RE, " ") };
  }

  /** Undoes the serializer's `\n` name escaping (line-based DSL, multi-line labels). */
  decodeName(): string {
    return this.#line.replace(/\\n/g, "\n");
  }
}
