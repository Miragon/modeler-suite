import type {
  AttitudeElement,
  AttitudeKind,
  ComponentDecorators,
  Method,
} from "@miragon/wardley-schema-model";
import { DefinedFields } from "./defined-fields.js";
import { ParseFinding } from "./diagnostics.js";
import { DslLine, METHODS, parseLabelOffset, type InlineDecorators } from "./lexer.js";
import type { IdAllocator } from "./id-allocator.js";
import type { ParsedNode, PendingEvolve, PipelineChild } from "./pending-statements.js";
import {
  SuffixReader,
  EVOLVE_SUFFIXES,
  PIPELINE_CHILD_SUFFIXES,
  type Report,
  type SuffixSlots,
} from "./suffix-reader.js";

const MISPLACED_EVOLVE_SUFFIX_RE = /(?:\((build|buy|outsource)\)|\binertia)$/i;

const NUMBER_TOKEN_RE = /(^|\s)([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?)(?=\s|\(|$)/gi;

/** The parts of a statement after its keyword, read with the findings they report. */
export class StatementParts {
  readonly #report: Report;

  constructor(report: Report) {
    this.#report = report;
  }

  /**
   * Parses `<name> [a, b] <suffixes>`. Suffixes are looked up ONLY AFTER the coordinates —
   * parentheses (`Tea (green)`) or words like "inertia" inside the name stay untouched.
   */
  node(after: string, suffixes: SuffixSlots, keywordMethod?: Method): ParsedNode | null {
    const report = this.#report;
    const split = new DslLine(after).splitAtCoords();
    if (!split || !split.name) return null;
    const suffix = new SuffixReader(suffixes, report).read(
      split.suffix,
      "after the coordinates",
      keywordMethod,
    );
    return new DefinedFields({
      name: split.name,
      coords: split.coords,
      decorators: suffix.decorators,
      labelOffset: suffix.labelOffset,
      urlRef: suffix.urlRef,
      color: suffix.color,
    }).fields as ParsedNode;
  }

  /**
   * Parses a pipeline block child line: `<name> [maturity]` (+ optional decorators/offset). The
   * first numeric tuple decides, so the name may hold other brackets: a `[visibility, maturity]`
   * component is not a child.
   */
  blockChild(after: string): Omit<PipelineChild, "lineNo" | "text"> | null {
    const report = this.#report;
    const split = new DslLine(after).splitAtFirstChildTuple();
    if (!split?.before || split.values.length !== 1) return null;
    const maturity = Number(split.values[0]);
    if (Number.isNaN(maturity)) return null;
    const suffix = new SuffixReader(PIPELINE_CHILD_SUFFIXES, report).read(split.after);
    return new DefinedFields({
      name: split.before,
      maturity,
      decorators: suffix.decorators,
      labelOffset: suffix.labelOffset,
      color: suffix.color,
    }).fields as Omit<PipelineChild, "lineNo" | "text">;
  }

  /**
   * Parses `evolve <name>[-><new name>] <target> [label [dx, dy]] [(build|buy|outsource)]` from the
   * end: the target is the last number, so numbers and parentheses inside the name stay part of it.
   */
  evolve(after: string): Omit<PendingEvolve, "raw" | "lineNo" | "text" | "notes"> | null {
    const report = this.#report;
    const lo = parseLabelOffset(after);
    let targetMatch: RegExpExecArray | undefined;
    for (const match of lo.rest.matchAll(NUMBER_TOKEN_RE)) targetMatch = match;
    if (!targetMatch) return null;
    const targetAt = targetMatch.index + targetMatch[1]!.length;
    const namePart = lo.rest.slice(0, targetAt).trim();
    const target = Number(targetMatch[2]);
    if (!namePart || !Number.isFinite(target)) return null;
    if (lo.unreadable) {
      const { code, message } = ParseFinding.unreadableNumber(lo.unreadable);
      report(code, message);
    }
    const tail = new SuffixReader(EVOLVE_SUFFIXES, report).read(
      lo.rest.slice(targetAt + targetMatch[2]!.length),
      "after the evolve target",
    );
    const renameIdx = namePart.indexOf("->");
    const name = renameIdx >= 0 ? namePart.slice(0, renameIdx).trim() : namePart;
    const newLabel = renameIdx >= 0 ? namePart.slice(renameIdx + 2).trim() : undefined;
    return new DefinedFields({
      name,
      newLabel: newLabel || undefined,
      target,
      method: tail.decorators.method,
      labelOffset: lo.labelOffset ?? undefined,
    }).fields as Omit<PendingEvolve, "raw" | "lineNo" | "text" | "notes">;
  }

  /** Builds an AttitudeElement from two (arbitrarily oriented) corners; normalizes to TL/BR. */
  static attitude(
    ids: IdAllocator,
    kind: AttitudeKind,
    [v1, m1, v2, m2]: readonly [number, number, number, number],
    color?: string,
  ): AttitudeElement {
    return {
      id: ids.alloc("attitude", kind),
      elementType: "attitude",
      kind,
      label: "",
      ...(color ? { color } : {}),
      position: {
        visibility: Math.max(v1, v2),
        evolution: Math.min(m1, m2),
      },
      corner2: {
        visibility: Math.min(v1, v2),
        evolution: Math.max(m1, m2),
      },
    };
  }

  /** `market`/`ecosystem` and `build`/`buy`/`outsource` as the statement keyword (legacy OWM). */
  static mergeLegacy(kw: string, dec: InlineDecorators): ComponentDecorators {
    const merged: Record<string, unknown> = { ...dec };
    if (kw === "market") merged["market"] = true;
    if (kw === "ecosystem") merged["ecosystem"] = true;
    if (METHODS.has(kw)) merged["method"] = kw;
    return new DefinedFields(merged).fields as ComponentDecorators;
  }

  /** A method group or `inertia` at the end of an evolve name, which older maps wrote there. */
  static splitMisplacedEvolveSuffix(name: string): { name: string; suffix: string } | null {
    const m = MISPLACED_EVOLVE_SUFFIX_RE.exec(name);
    if (!m) return null;
    const rest = name.slice(0, m.index).trimEnd();
    return rest ? { name: rest, suffix: m[0] } : null;
  }
}
