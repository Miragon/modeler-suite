import { PLOT_MAX, PLOT_MIN, drawnPlotLength } from "@miragon/wardley-schema-model";
import { DslLine, type TextSpan } from "./lexer.js";
import { DslText } from "./names.js";

/*
 * What the parser reports: the code of each kind of finding, the diagnostic that carries it, and
 * the words of the findings the parser puts together from parts.
 */

/**
 * Every kind of finding the parser reports, as the `code` of a `ParseDiagnostic`. A code names one
 * kind and stays as it is; the message says it in words and may be reworded, so a consumer that
 * sorts findings switches on the code. The README lists what each one means.
 */
export const PARSE_DIAGNOSTIC_CODES = [
  "statement-unknown",
  "line-unreadable",
  "link-name-missing",
  "flow-direction-missing",
  "number-unreadable",
  "link-element-not-found",
  "keyword-link-element-not-found",
  "evolve-component-not-found",
  "method-component-not-found",
  "url-reference-not-found",
  "name-duplicate",
  "name-empty",
  "name-reserved-text-escaped",
  "comment-marker-escaped",
  "text-before-ignored",
  "text-after-ignored",
  "suffix-misplaced",
  "coordinate-clamped",
  "method-name-missing",
  "annotation-position-missing",
  "annotations-box-position-missing",
  "pipeline-range-missing",
  "evolution-stages-unreadable",
  "y-axis-label-missing",
  "config-repeated",
  "evolve-repeated",
  "url-definition-repeated",
  "method-replaced",
  "y-axis-labels-unreadable",
  "pipeline-range-empty",
  "size-outside-limits",
  "size-not-whole-pixels",
  "block-open-ignored",
  "block-close-ignored",
  "pipeline-block-unclosed",
  "block-component-misplaced",
  "block-comment-unclosed",
  "comment-close-ignored",
] as const;

export type ParseDiagnosticCode = (typeof PARSE_DIAGNOSTIC_CODES)[number];

/** Finding produced while parsing — line is 1-based; `text` is that source line, trimmed. */
export interface ParseDiagnostic {
  readonly line: number;
  readonly message: string;
  readonly text: string;
  /** The kind of finding, one of `PARSE_DIAGNOSTIC_CODES`: it stays, while the message may change. */
  readonly code: ParseDiagnosticCode;
}

/** A finding before it is placed on a line. */
export interface Finding {
  readonly code: ParseDiagnosticCode;
  readonly message: string;
}

/** A finding the parser puts together from parts. */
export class ParseFinding implements Finding {
  readonly code: ParseDiagnosticCode;
  readonly message: string;

  constructor(code: ParseDiagnosticCode, message: string) {
    this.code = code;
    this.message = message;
  }

  static unknownStatement(line: string): ParseFinding {
    const core = new DslLine(line).linkCore();
    if (/->|\+('[^']*')?(<>|>|<)/.test(core)) {
      return new ParseFinding("link-name-missing", "Link needs a name on both sides");
    }
    const flowValue = /\+'[^']*'/.exec(core);
    if (flowValue) {
      const message = `Flow ${flowValue[0]} has no direction: add ">", "<" or "<>"`;
      return new ParseFinding("flow-direction-missing", message);
    }
    return new ParseFinding("statement-unknown", `Unknown statement "${line.split(/\s/)[0]}"`);
  }

  static duplicateName(sourceName: string, name: string): ParseFinding {
    return new ParseFinding(
      "name-duplicate",
      `Duplicate name "${sourceName}": renamed to "${name}"; links bind to the first "${sourceName}"`,
    );
  }

  /**
   * Why the parser changed a name, or nothing when it only dropped the line breaks around it: those
   * go without a diagnostic, like the spaces around a name.
   */
  static renameDiagnostic(sourceName: string, name: string): ParseFinding | undefined {
    const trimmed = new DslText(sourceName).withoutOuterLineBreaks();
    if (!trimmed) {
      const message = `Name "${sourceName}" has only line breaks: renamed to "${name}"`;
      return new ParseFinding("name-empty", message);
    }
    if (name === trimmed) return undefined;
    return new ParseFinding(
      "name-reserved-text-escaped",
      `Name "${sourceName}" renamed to "${name}", because a name cannot hold link operators ("->", "+>", "+<", "+'"), comment markers or a leading "{"`,
    );
  }

  static unreadableNumber(text: string): ParseFinding {
    return new ParseFinding("number-unreadable", `Unreadable number in "${text}": ignored`);
  }

  static yAxisLabelsUnreadable(read: readonly string[]): ParseFinding {
    return new ParseFinding(
      "y-axis-labels-unreadable",
      `y-axis takes "Label" or "Label->Bottom->Top": read as "${read.join("->")}"`,
    );
  }

  /** The spans as they stand in the text, neighbours separated only by spaces joined into one. */
  static quotedSpans(text: string, spans: readonly TextSpan[]): string {
    const pieces: string[] = [];
    let start = spans[0]!.at;
    let end = start + spans[0]!.text.length;
    for (let i = 1; i < spans.length; i++) {
      const span = spans[i]!;
      if (text.slice(end, span.at).trim() !== "") {
        pieces.push(text.slice(start, end));
        start = span.at;
      }
      end = span.at + span.text.length;
    }
    pieces.push(text.slice(start, end));
    return pieces.map((piece) => `"${piece}"`).join(", ");
  }

  static misplacedEvolveSuffixHint(misplaced: { name: string; suffix: string }): string {
    const { name, suffix } = misplaced;
    return suffix.startsWith("(")
      ? `; for component "${name}", write "${suffix}" after the target`
      : `; for component "${name}", write "${suffix}" on its component line`;
  }

  static sizeOutsideLimits(width: number, height: number): ParseFinding | null {
    const below = width < PLOT_MIN.width || height < PLOT_MIN.height;
    const above = width > PLOT_MAX.width || height > PLOT_MAX.height;
    if (!below && !above) return null;
    const drawnWidth = drawnPlotLength(width, "width");
    const drawnHeight = drawnPlotLength(height, "height");
    const minimum = `${PLOT_MIN.width}×${PLOT_MIN.height}`;
    const maximum = `${PLOT_MAX.width}×${PLOT_MAX.height}`;
    const limit =
      below && above
        ? `outside ${minimum} to ${maximum}`
        : below
          ? `below the minimum ${minimum}`
          : `above the maximum ${maximum}`;
    return new ParseFinding(
      "size-outside-limits",
      `Map size ${width}×${height} is ${limit}: drawn at ${drawnWidth}×${drawnHeight}`,
    );
  }
}
