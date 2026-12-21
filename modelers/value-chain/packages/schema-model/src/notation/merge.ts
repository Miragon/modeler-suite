import { MergeConflictError, mergeRecord } from "@miragon/modeler-api";
import { documentFromText } from "../new-model.js";
import { serializeDocument } from "../serialize.js";
import type { ValueChainDocument } from "../types.js";

/** Two writes of one value chain, made into one. */
export class ValueChainTextMerge {
  readonly #versions: readonly [string, string, string];

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    this.#versions = [lastSyncedText, externalText, draftText];
  }

  /**
   * The three-way merge of two `.vc.json` texts (`ModelTextMerge` of `@miragon/modeler-api`): the
   * document's fields one by one, steps, org units and connections by id. Two different changes of
   * one of them, a change against its removal, and a connection left without its source or target
   * throw a `MergeConflictError`, and so does a result that breaks a rule between elements (a
   * connection its kinds may not have). The result is canonical, as `serializeDocument` writes it.
   */
  merged(): string {
    const [base, external, draft] = this.#versions.map(ValueChainTextMerge.#documentOf) as [
      ValueChainDocument,
      ValueChainDocument,
      ValueChainDocument,
    ];
    const result = mergeRecord(base, external, draft, { keyedLists: ["elements", "connections"] });
    if (result.conflictingIds) throw new MergeConflictError(result.conflictingIds);
    const ids = new Set(result.merged.elements.map((element) => element.id));
    const dangling = result.merged.connections
      .filter((connection) => !ids.has(connection.source) || !ids.has(connection.target))
      .map((connection) => connection.id);
    if (dangling.length > 0) throw new MergeConflictError(dangling);
    const merged = serializeDocument(result.merged);
    ValueChainTextMerge.#documentOf(merged);
    return merged;
  }

  static #documentOf(text: string): ValueChainDocument {
    try {
      return documentFromText(text);
    } catch (error) {
      throw new MergeConflictError([], `the text is no value chain: ${String(error)}`);
    }
  }
}
