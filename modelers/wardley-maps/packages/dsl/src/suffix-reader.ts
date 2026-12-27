import type { DrawingStrokeStyle, Method } from "@miragon/wardley-schema-model";
import { DefinedFields } from "./defined-fields.js";
import { DslNumber } from "./dsl-number.js";
import type { ParseDiagnosticCode } from "./diagnostics.js";
import { ParseFinding } from "./diagnostics.js";
import {
  DslLine,
  METHODS,
  type InlineDecorators,
  type LabelOffsetToken,
  type MutableDecorators,
  type SuffixToken,
  type TextSpan,
} from "./lexer.js";

export type Report = (code: ParseDiagnosticCode, message: string) => void;

/** The suffixes a statement can hold after its coordinates; anything else is reported and dropped. */
type Suffix = "color" | "decorators" | "method" | "label" | "url" | "height" | "stroke";
export type SuffixSlots = ReadonlySet<Suffix>;

export const COMPONENT_SUFFIXES: ReadonlySet<Suffix> = new Set([
  "color",
  "decorators",
  "label",
  "url",
]);
export const PIPELINE_CHILD_SUFFIXES: ReadonlySet<Suffix> = new Set([
  "color",
  "decorators",
  "label",
]);
export const ANCHOR_SUFFIXES: ReadonlySet<Suffix> = new Set(["color", "label"]);
export const SUBMAP_SUFFIXES: ReadonlySet<Suffix> = new Set(["color", "url"]);
export const ACCELERATOR_SUFFIXES: ReadonlySet<Suffix> = new Set(["color"]);
export const NOTE_SUFFIXES: ReadonlySet<Suffix> = new Set(["color"]);
export const ATTITUDE_SUFFIXES: ReadonlySet<Suffix> = new Set(["color"]);
export const PIPELINE_SUFFIXES: ReadonlySet<Suffix> = new Set(["color", "height"]);
export const DRAWING_SUFFIXES: ReadonlySet<Suffix> = new Set(["color", "stroke"]);
export const EVOLVE_SUFFIXES: ReadonlySet<Suffix> = new Set(["method"]);
export const NO_SUFFIXES: ReadonlySet<Suffix> = new Set();

interface SuffixReading {
  readonly color?: string;
  readonly decorators: InlineDecorators;
  readonly labelOffset?: LabelOffsetToken;
  readonly urlRef?: string;
  readonly height?: number;
  readonly closed?: boolean;
  readonly strokeStyle?: DrawingStrokeStyle;
}

/** Reads the suffixes after a statement's coordinates into what the statement can hold. */
export class SuffixReader {
  readonly #slots: SuffixSlots;
  readonly #report: Report;

  constructor(slots: SuffixSlots, report: Report) {
    this.#slots = slots;
    this.#report = report;
  }

  /**
   * Reads the suffixes a statement can hold. The first of each single-valued suffix wins (a method
   * given as the statement keyword comes first); repeats and everything the statement cannot hold
   * are reported as ignored text, unreadable numbers as such.
   */
  read(text: string, place = "after the coordinates", keywordMethod?: Method): SuffixReading {
    const slots = this.#slots;
    const report = this.#report;
    const reading: {
      color?: string;
      labelOffset?: LabelOffsetToken;
      urlRef?: string;
      height?: number;
      closed?: boolean;
      strokeStyle?: DrawingStrokeStyle;
    } = {};
    const decorators: MutableDecorators = keywordMethod ? { method: keywordMethod } : {};
    const seen = new Set<SuffixToken["kind"]>();
    const ignored: TextSpan[] = [];
    /** Whether a group item fits the statement; sets it when it does. */
    const readGroupItem = (item: string): boolean => {
      if (
        slots.has("decorators") &&
        (item === "market" || item === "ecosystem" || item === "inertia")
      ) {
        decorators[item] = true;
        return true;
      }
      if ((slots.has("decorators") || slots.has("method")) && METHODS.has(item)) {
        decorators.method ??= item as Method;
        return decorators.method === item;
      }
      if (slots.has("stroke") && item === "closed") {
        reading.closed = true;
        return true;
      }
      if (slots.has("stroke") && (item === "dashed" || item === "dotted")) {
        reading.strokeStyle ??= item;
        return reading.strokeStyle === item;
      }
      return false;
    };
    const firstOf = (token: SuffixToken, slot: Suffix): boolean => {
      if (!slots.has(slot) || seen.has(token.kind)) return false;
      seen.add(token.kind);
      return true;
    };

    for (const token of new DslLine(text).scanSuffix()) {
      switch (token.kind) {
        case "color":
          if (firstOf(token, "color")) reading.color = token.color;
          else ignored.push(token);
          break;
        case "height":
          if (firstOf(token, "height")) {
            const height = new DslNumber(Number(token.value)).roundTrippableOrNull();
            if (height === null) SuffixReader.#reportUnreadable(report, token.text);
            else reading.height = height;
          } else ignored.push(token);
          break;
        case "label":
          if (firstOf(token, "label")) {
            const dx = new DslNumber(Number(token.dx)).roundTrippableOrNull();
            const dy = new DslNumber(Number(token.dy)).roundTrippableOrNull();
            if (dx === null || dy === null) SuffixReader.#reportUnreadable(report, token.text);
            else reading.labelOffset = { dx, dy };
          } else ignored.push(token);
          break;
        case "url":
          if (token.ref && firstOf(token, "url")) reading.urlRef = token.ref;
          else ignored.push(token);
          break;
        case "inertia":
          if (slots.has("decorators")) decorators.inertia = true;
          else ignored.push(token);
          break;
        case "group": {
          const unfit = token.items.filter((item) => !readGroupItem(item.text.toLowerCase()));
          if (unfit.length === token.items.length) ignored.push(token);
          else for (const item of unfit) ignored.push(item);
          break;
        }
        case "word":
          ignored.push(token);
      }
    }
    if (ignored.length) {
      report(
        "text-after-ignored",
        `Ignored text ${place}: ${ParseFinding.quotedSpans(text, ignored)}`,
      );
    }
    return new DefinedFields({ ...reading, decorators }).fields;
  }

  static #reportUnreadable(report: Report, text: string): void {
    const { code, message } = ParseFinding.unreadableNumber(text);
    report(code, message);
  }
}
