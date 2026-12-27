import { parseDocumentText } from "../schema.js";
import { serializeDocumentText } from "../serialize.js";
import type { CmDocument } from "../types.js";
import { MergeConflictError, mergeRecord } from "@miragon/modeler-api";

/** The three-way merge of two `.cm` texts against the text they were last in sync with. */
export class ContextMapMerge {
  readonly #texts: readonly [string, string, string];

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    this.#texts = [lastSyncedText, externalText, draftText];
  }

  /**
   * Field by field, contexts and relationships by id. Two changes of one, a change against its
   * removal and a relationship left without a context throw a `MergeConflictError`.
   */
  merged(): string {
    const [base, external, draft] = this.#texts.map(ContextMapMerge.#documentOf) as [
      CmDocument,
      CmDocument,
      CmDocument,
    ];
    const result = mergeRecord(base, external, draft, {
      keyedLists: ["contexts", "relationships"],
    });
    if (result.conflictingIds) throw new MergeConflictError(result.conflictingIds);
    const ids = new Set(result.merged.contexts.map((context) => context.id));
    const dangling = result.merged.relationships
      .filter((relationship) => !ids.has(relationship.from) || !ids.has(relationship.to))
      .map((relationship) => relationship.id);
    if (dangling.length > 0) throw new MergeConflictError(dangling);
    const merged = serializeDocumentText(result.merged);
    ContextMapMerge.#documentOf(merged);
    return merged;
  }

  static #documentOf(text: string): CmDocument {
    const parsed = parseDocumentText(text);
    if (!parsed.ok) throw new MergeConflictError([], `the text is no context map: ${parsed.error}`);
    return parsed.document;
  }
}
