import { MergeConflictError, mergeRecord } from "@miragon/modeler-api";
import { Topology } from "../topology.js";
import type { TtDocument } from "../types.js";

/**
 * The three-way merge of two `.tt` texts, field by field and element by id. Two changes of one
 * element, a change against its removal and an annotation pinned to a removed shape throw a
 * `MergeConflictError`.
 */
export class TopologyMerge {
  readonly #lastSyncedText: string;
  readonly #externalText: string;
  readonly #draftText: string;

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    this.#lastSyncedText = lastSyncedText;
    this.#externalText = externalText;
    this.#draftText = draftText;
  }

  static #documentOf(text: string): TtDocument {
    try {
      return Topology.parse(text).document;
    } catch (error) {
      throw new MergeConflictError([], `the text is no Team Topologies diagram: ${String(error)}`);
    }
  }

  result(): string {
    const [base, external, draft] = [this.#lastSyncedText, this.#externalText, this.#draftText].map(
      TopologyMerge.#documentOf,
    ) as [TtDocument, TtDocument, TtDocument];
    const result = mergeRecord(base, external, draft, {
      keyedLists: ["nodes", "interactions", "flows", "annotations"],
    });
    if (result.conflictingIds) throw new MergeConflictError(result.conflictingIds);
    const { nodes, interactions, flows, annotations } = result.merged;
    const shapes = new Set([...nodes, ...interactions, ...flows].map((shape) => shape.id));
    const dangling = annotations
      .filter(
        (annotation) => annotation.attachedTo !== undefined && !shapes.has(annotation.attachedTo),
      )
      .map((annotation) => annotation.id);
    if (dangling.length > 0) throw new MergeConflictError(dangling);
    const merged = Topology.of(result.merged).text();
    TopologyMerge.#documentOf(merged);
    return merged;
  }
}
