import { parseDSL } from "../parser.js";
import { serializeDSL } from "../serializer.js";
import type {
  BoardConfig,
  BoardEdge,
  BoardElement,
  EventStormingBoard,
} from "@miragon/event-storming-schema-model";
import {
  MergeConflictError,
  mergeItemsById,
  mergeItemsByOccurrence,
  mergeValue,
} from "@miragon/modeler-api";

type ArrowEnds = Pick<BoardEdge, "from" | "to" | "label">;

/** The three-way merge of two `.storm` texts against the text they were last in sync with. */
export class StormTextMerge {
  readonly #base: EventStormingBoard;
  readonly #external: EventStormingBoard;
  readonly #draft: EventStormingBoard;

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    [this.#base, this.#external, this.#draft] = [lastSyncedText, externalText, draftText].map(
      parseDSL,
    ) as [EventStormingBoard, EventStormingBoard, EventStormingBoard];
  }

  static #arrowEnds(edge: ArrowEnds): string {
    return `${edge.from}->${edge.to}`;
  }

  /** The parser numbers arrows by their line, so the number is no part of what an arrow is. */
  static #withoutPositionalId(edge: BoardEdge): ArrowEnds {
    return edge.label === undefined
      ? { from: edge.from, to: edge.to }
      : { from: edge.from, to: edge.to, label: edge.label };
  }

  #mergeConfig(conflicts: string[]): BoardConfig {
    const merged: Record<string, unknown> = {};
    for (const field of ["title", "style", "level"] as const) {
      const result = mergeValue(
        this.#base.config[field],
        this.#external.config[field],
        this.#draft.config[field],
      );
      if ("conflict" in result) conflicts.push(`config.${field}`);
      else if (result.merged !== undefined) merged[field] = result.merged;
    }
    return merged as unknown as BoardConfig;
  }

  static #danglingReferences(
    elements: readonly BoardElement[],
    edges: readonly ArrowEnds[],
  ): string[] {
    const ids = new Set(elements.map((element) => element.id));
    const pinned = elements.flatMap((element) =>
      "attachedTo" in element && element.attachedTo !== undefined && !ids.has(element.attachedTo)
        ? [element.id]
        : [],
    );
    const arrows = edges
      .filter((edge) => !ids.has(edge.from) || !ids.has(edge.to))
      .map(StormTextMerge.#arrowEnds);
    return [...pinned, ...arrows];
  }

  /**
   * The three-way merge of two `.storm` texts (`ModelTextMerge` of `@miragon/modeler-api`): the
   * board's title, style and level field by field, the elements by id (notes and drawings carry
   * theirs since the DSL writes `(id …)` for them), the arrows by their ends and the lines the
   * parser keeps unread as they are. Two different changes of one of them, a change against its
   * removal, and an arrow or a pin left pointing at a removed element throw a `MergeConflictError`.
   */
  merged(): string {
    const [base, external, draft] = [this.#base, this.#external, this.#draft];
    const conflicts: string[] = [];
    const config = this.#mergeConfig(conflicts);
    const elements = mergeItemsById(base.elements, external.elements, draft.elements);
    conflicts.push(...(elements.conflictingIds ?? []));
    const arrows = mergeItemsByOccurrence(
      base.edges.map(StormTextMerge.#withoutPositionalId),
      external.edges.map(StormTextMerge.#withoutPositionalId),
      draft.edges.map(StormTextMerge.#withoutPositionalId),
      StormTextMerge.#arrowEnds,
    );
    conflicts.push(...(arrows.conflictingIds ?? []));
    const edges = (arrows.merged ?? []).map((edge, index): BoardEdge => ({
      id: `arrow_${index + 1}`,
      edgeType: "arrow",
      ...edge,
    }));
    const rawPassthrough = mergeItemsByOccurrence(
      base.rawPassthrough ?? [],
      external.rawPassthrough ?? [],
      draft.rawPassthrough ?? [],
      (line) => line,
    );
    conflicts.push(...(rawPassthrough.conflictingIds ?? []));
    const mergedRawPassthrough = rawPassthrough.merged ?? [];
    const mergedElements = elements.merged ?? [];
    if (conflicts.length === 0)
      conflicts.push(...StormTextMerge.#danglingReferences(mergedElements, edges));
    if (conflicts.length > 0) throw new MergeConflictError(conflicts);
    return serializeDSL({
      schemaVersion: draft.schemaVersion,
      config,
      elements: mergedElements,
      edges,
      ...(mergedRawPassthrough.length > 0 ? { rawPassthrough: mergedRawPassthrough } : {}),
    });
  }
}
