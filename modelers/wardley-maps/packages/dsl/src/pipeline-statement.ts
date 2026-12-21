import type { ComponentElement, PipelineElement } from "@miragon/wardley-schema-model";
import { DslNumber } from "./dsl-number.js";
import { DefinedFields } from "./defined-fields.js";
import { DslLine } from "./lexer.js";
import type { IdAllocator } from "./id-allocator.js";
import type { PendingPipeline, PipelinePlacement, PipelineRange } from "./pending-statements.js";

/** A pipeline line the parser has read, with the children of its block. */
export class PipelineStatement {
  readonly #pending: PendingPipeline;

  constructor(pending: PendingPipeline) {
    this.#pending = pending;
  }

  /** The range the line writes, or the one its children span. */
  range(): PipelineRange | null {
    const p = this.#pending;
    if (p.start !== undefined && p.end !== undefined) {
      return {
        start: new DslNumber(p.start).roundedAsWritten(),
        end: new DslNumber(p.end).roundedAsWritten(),
      };
    }
    const [first, ...others] = p.children;
    if (!first) return null;
    let start = first.maturity;
    let end = first.maturity;
    for (const child of others) {
      start = Math.min(start, child.maturity);
      end = Math.max(end, child.maturity);
    }
    return {
      start: new DslNumber(start).roundedAsWritten(),
      end: new DslNumber(end).roundedAsWritten(),
      fromChildren: true,
    };
  }

  /** The pipeline and its block's children, named as the serializer writes them. */
  elements(
    { id, visibility, range }: PipelinePlacement,
    ids: IdAllocator,
    childNames: readonly string[],
  ): { pipeline: PipelineElement; children: ComponentElement[] } {
    const p = this.#pending;
    const children = p.children.map(
      (c, index) =>
        new DefinedFields({
          id: ids.alloc("cmp", childNames[index]!),
          elementType: "component",
          label: childNames[index]!,
          position: { visibility, evolution: c.maturity },
          labelOffset: c.labelOffset,
          decorators: Object.keys(c.decorators).length ? c.decorators : undefined,
          pipelineId: id,
          color: c.color,
        }).fields as ComponentElement,
    );
    const pipeline: PipelineElement = {
      id,
      elementType: "pipeline",
      label: p.name,
      position: { visibility, evolution: (range.start + range.end) / 2 },
      evolutionStart: range.start,
      evolutionEnd: range.end,
      childIds: children.map((child) => child.id),
      ...(p.color ? { color: p.color } : {}),
    };
    return { pipeline, children };
  }

  /**
   * Splits `<name> [start, end] <suffixes>`; without a range, trailing `(color …)`/`(y …)` are the
   * suffixes. `misplaced` are such groups written at the end of the name before a range.
   */
  static splitLine(body: string): {
    name: string;
    range: { tuple: string; coords: { a: number; b: number } | null } | null;
    suffixText: string;
    misplaced: readonly string[];
  } {
    const kinds = { color: true, height: true };
    const split = new DslLine(body).splitAtTuple();
    if (split) {
      return {
        name: split.before,
        range: { tuple: split.tuple, coords: split.coords },
        suffixText: split.after,
        misplaced: new DslLine(split.before).splitTrailingGroups(kinds).groups,
      };
    }
    const { rest, groups } = new DslLine(body).splitTrailingGroups(kinds);
    return { name: rest, range: null, suffixText: groups.join(" "), misplaced: [] };
  }

  /** The model needs end > start; OWM keeps empty or reversed ranges as written. */
  static widenEmptyRange({ start, end }: PipelineRange): PipelineRange {
    if (end > start) return { start, end };
    const widenedStart = start >= 1 ? 0.95 : start;
    return {
      start: widenedStart,
      end: new DslNumber(Math.min(1, widenedStart + 0.05)).roundedAsWritten(),
    };
  }
}
