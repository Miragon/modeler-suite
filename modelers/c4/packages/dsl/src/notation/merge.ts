import { parseWorkspace } from "../parse.js";
import { MergeConflictError, mergeTextLines } from "@miragon/modeler-api";

/**
 * The three-way merge of two Structurizr DSL texts (`ModelTextMerge` of `@miragon/modeler-api`).
 * The DSL is the document itself, kept as written, and an element without an identifier has no key
 * to merge it by, so the texts merge line by line (`mergeTextLines`): changes to different regions
 * are all kept, and two different changes of one region conflict. So does a result the parser
 * finds something in that neither side had (a relationship to an element the other side removed).
 */
export class C4TextMerge {
  readonly #lastSyncedText: string;
  readonly #externalText: string;
  readonly #draftText: string;

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    this.#lastSyncedText = lastSyncedText;
    this.#externalText = externalText;
    this.#draftText = draftText;
  }

  merged(): string {
    const known = new Set([
      ...C4TextMerge.#findingsOf(this.#externalText, "the outside text"),
      ...C4TextMerge.#findingsOf(this.#draftText, "the draft"),
    ]);
    const result = mergeTextLines(this.#lastSyncedText, this.#externalText, this.#draftText);
    if (result.conflictingIds) throw new MergeConflictError(result.conflictingIds);
    const added = [...C4TextMerge.#findingsOf(result.merged, "the merged text")].filter(
      (finding) => !known.has(finding),
    );
    if (added.length > 0) throw new MergeConflictError([], `the merged text ${added.join("; ")}`);
    return result.merged;
  }

  /** The parser's findings on `text`; throws a conflict when it is no workspace at all. */
  static #findingsOf(text: string, what: string): Set<string> {
    const parsed = parseWorkspace(text);
    if (!parsed.ok) {
      const first = parsed.diagnostics.find((diagnostic) => diagnostic.rejects);
      throw new MergeConflictError(
        [],
        `${what} is no workspace: ${first?.message ?? "it does not parse"}`,
      );
    }
    return new Set(parsed.diagnostics.map((diagnostic) => diagnostic.message));
  }
}
