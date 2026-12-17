import { PLOT_MAX, PLOT_MIN, drawnPlotLength } from "@miragon/wardley-schema-model";
import { linkCore, type TextSpan } from "./lexer.js";
import { withoutOuterLineBreaks } from "./names.js";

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
  "unknown-statement",
  "line-not-understood",
  "link-missing-name",
  "flow-without-direction",
  "unreadable-number",
  "link-element-not-found",
  "link-read-as-statement",
  "evolve-component-not-found",
  "method-component-not-found",
  "url-reference-not-found",
  "duplicate-name",
  "name-only-line-breaks",
  "reserved-text-in-name",
  "comment-marker-escaped",
  "ignored-text-before",
  "ignored-text-after",
  "misplaced-suffix",
  "coordinate-clamped",
  "method-without-name",
  "annotation-without-position",
  "annotations-box-without-position",
  "pipeline-without-range",
  "evolution-stage-count",
  "y-axis-without-label",
  "repeated-config",
  "repeated-evolve",
  "repeated-url-definition",
  "method-replaced",
  "y-axis-shape",
  "pipeline-range-empty",
  "size-outside-limits",
  "size-not-whole-pixels",
  "ignored-block-open",
  "ignored-block-close",
  "unclosed-pipeline-block",
  "block-component-not-child",
  "unclosed-block-comment",
  "ignored-comment-close",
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

export function unknownStatement(line: string): Finding {
  const core = linkCore(line);
  if (/->|\+('[^']*')?(<>|>|<)/.test(core)) {
    return { code: "link-missing-name", message: "Link needs a name on both sides" };
  }
  const flowValue = /\+'[^']*'/.exec(core);
  if (flowValue) {
    const message = `Flow ${flowValue[0]} has no direction: add ">", "<" or "<>"`;
    return { code: "flow-without-direction", message };
  }
  return { code: "unknown-statement", message: `Unknown statement "${line.split(/\s/)[0]}"` };
}

export function duplicateName(sourceName: string, name: string): Finding {
  return {
    code: "duplicate-name",
    message: `Duplicate name "${sourceName}": renamed to "${name}"; links bind to the first "${sourceName}"`,
  };
}

/**
 * Why the parser changed a name, or nothing when it only dropped the line breaks around it: those
 * go without a diagnostic, like the spaces around a name.
 */
export function renameDiagnostic(sourceName: string, name: string): Finding | undefined {
  const trimmed = withoutOuterLineBreaks(sourceName);
  if (!trimmed) {
    const message = `Name "${sourceName}" has only line breaks: renamed to "${name}"`;
    return { code: "name-only-line-breaks", message };
  }
  if (name === trimmed) return undefined;
  return {
    code: "reserved-text-in-name",
    message: `Name "${sourceName}" renamed to "${name}", because a name cannot hold link operators ("->", "+>", "+<", "+'"), comment markers or a leading "{"`,
  };
}

export function unreadableNumberMessage(text: string): string {
  return `Unreadable number in "${text}": ignored`;
}

/** The spans as they stand in the text, neighbours separated only by spaces joined into one. */
export function quotedSpans(text: string, spans: readonly TextSpan[]): string {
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

export function misplacedEvolveSuffixHint(misplaced: { name: string; suffix: string }): string {
  const { name, suffix } = misplaced;
  return suffix.startsWith("(")
    ? `; for component "${name}", write "${suffix}" after the target`
    : `; for component "${name}", write "${suffix}" on its component line`;
}

export function sizeOutsideLimits(width: number, height: number): string | null {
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
  return `Map size ${width}×${height} is ${limit}: drawn at ${drawnWidth}×${drawnHeight}`;
}
