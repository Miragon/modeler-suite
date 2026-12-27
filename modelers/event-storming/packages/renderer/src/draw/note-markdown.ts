/**
 * The Markdown subset of a note's label: `**bold**`, `*italic*`, `***bold italic***` and `- `
 * bullet lines. The label stays one string; this module translates it for the renderer and the
 * editor. An unmatched marker is literal text, parsing never throws, and one parse and serialize
 * makes any input canonical and stable.
 */

export interface NoteRun {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
}

export interface NoteLine {
  /** Line started with the `- ` marker (stripped from the runs). */
  readonly bullet: boolean;
  readonly runs: NoteRun[];
}

// Longest marker first: `***` must win over `**`/`*` so the combined form parses as one run.
const MARKERS = [
  { marker: "***", bold: true, italic: true },
  { marker: "**", bold: true, italic: false },
  { marker: "*", bold: false, italic: true },
] as const;

/** One entry per '\n' line; bullet lines have the `- ` marker stripped. */
export function parseNoteMarkdown(label: string): NoteLine[] {
  return label.split("\n").map((raw) => {
    const bullet = raw.startsWith("- ");
    return { bullet, runs: NoteRuns.parseInline(bullet ? raw.slice(2) : raw) };
  });
}

/** Exact inverse of `parseNoteMarkdown`: canonical markers, adjacent same-style runs merged. */
export function serializeNoteMarkdown(lines: NoteLine[]): string {
  return lines
    .map((line) => {
      const text = new NoteRuns(line.runs)
        .merged()
        .map((run) => {
          const marker = run.bold && run.italic ? "***" : run.bold ? "**" : run.italic ? "*" : "";
          return marker + run.text + marker;
        })
        .join("");
      return (line.bullet ? "- " : "") + text;
    })
    .join("\n");
}

/** Markers stripped, bullets as '• ' prefix — the string the text measurement sees. */
export function plainNoteText(label: string): string {
  return parseNoteMarkdown(label)
    .map((line) => (line.bullet ? "• " : "") + line.runs.map((run) => run.text).join(""))
    .join("\n");
}

/** The styled runs of one note line: read from its markers, and in canonical form. */
class NoteRuns {
  readonly #runs: readonly NoteRun[];

  constructor(runs: readonly NoteRun[]) {
    this.#runs = runs;
  }

  static parseInline(text: string): NoteRun[] {
    const runs: NoteRun[] = [];
    let literal = "";
    const flushLiteral = () => {
      if (literal) runs.push({ text: literal, bold: false, italic: false });
      literal = "";
    };
    let i = 0;
    while (i < text.length) {
      const span = text[i] === "*" ? NoteRuns.#matchSpan(text, i) : undefined;
      if (!span) {
        literal += text[i];
        i++;
        continue;
      }
      flushLiteral();
      runs.push({ text: span.content, bold: span.bold, italic: span.italic });
      i = span.end;
    }
    flushLiteral();
    return new NoteRuns(runs).merged();
  }

  /**
   * A styled span at `i`: the longest opening marker with a closer of its length and content. Only
   * the first closer counts, so inner `*` stay literal and the string serializes back the same.
   */
  static #matchSpan(
    text: string,
    i: number,
  ): { content: string; bold: boolean; italic: boolean; end: number } | undefined {
    for (const { marker, bold, italic } of MARKERS) {
      if (!text.startsWith(marker, i)) continue;
      const close = text.indexOf(marker, i + marker.length);
      if (close <= i + marker.length) continue; // no closer (-1) or empty content
      return {
        content: text.slice(i + marker.length, close),
        bold,
        italic,
        end: close + marker.length,
      };
    }
    return undefined;
  }

  /** Drops empty runs and joins style-identical neighbors — the canonical run form. */
  merged(): NoteRun[] {
    const merged: Array<{ text: string; bold: boolean; italic: boolean }> = [];
    for (const run of this.#runs) {
      if (!run.text) continue;
      const last = merged[merged.length - 1];
      if (last && last.bold === run.bold && last.italic === run.italic) last.text += run.text;
      else merged.push({ text: run.text, bold: run.bold, italic: run.italic });
    }
    return merged;
  }
}
