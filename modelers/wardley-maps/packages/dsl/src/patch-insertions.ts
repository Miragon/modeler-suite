import type { WardleyMap } from "@miragon/wardley-schema-model";
import type { KeyedLine } from "./serializer.js";
import type { PatchSource } from "./patch-source.js";

export interface Insertion {
  readonly text: string;
  readonly order: number;
}

/** The edited map, its lines as the serializer writes them, and what changed against the source. */
export interface PlannedEdit {
  readonly edited: WardleyMap;
  readonly after: readonly KeyedLine[];
  readonly textBefore: ReadonlyMap<string, string>;
  readonly textAfter: ReadonlyMap<string, string>;
  readonly reparented: ReadonlySet<string>;
}

/** An anchor line, or why a statement gets none: it needs no insertion, or the edit cannot go in. */
type Anchor = number | "skip" | "impossible";

/**
 * Where the statements the source does not hold yet go: after the last statement of the same kind
 * (children at the end of their pipeline's block), else after related statements, else at the end
 * (config at the top). Keyed by the 0-based line they follow; -1 is the top of the file.
 */
export class InsertionPlan {
  readonly #source: PatchSource;
  readonly #edit: PlannedEdit;
  readonly #sourceElementTypes: ReadonlyMap<string, string>;
  readonly #editedElementById: ReadonlyMap<string, WardleyMap["elements"][number]>;

  constructor(source: PatchSource, edit: PlannedEdit) {
    this.#source = source;
    this.#edit = edit;
    this.#sourceElementTypes = new Map(source.map.elements.map((el) => [el.id, el.elementType]));
    this.#editedElementById = new Map(edit.edited.elements.map((el) => [el.id, el]));
  }

  /** The insertions after each line; null when the source's layout cannot take them. */
  plan(): Map<number, Insertion[]> | null {
    const insertions = new Map<number, Insertion[]>();
    const { after } = this.#edit;
    for (let order = 0; order < after.length; order++) {
      const { key, text } = after[order]!;
      const anchor = this.#anchorOf(key);
      if (anchor === "impossible") return null;
      if (anchor !== "skip") InsertionPlan.add(insertions, { afterLine: anchor, text, order });
    }
    return insertions;
  }

  static add(
    insertions: Map<number, Insertion[]>,
    { afterLine, text, order }: { readonly afterLine: number } & Insertion,
  ): void {
    const list = insertions.get(afterLine) ?? [];
    list.push({ text, order });
    insertions.set(afterLine, list);
  }

  #anchorOf(key: string): Anchor {
    if (key.startsWith("raw:")) return "skip";
    const separator = key.indexOf(":");
    const kind = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (kind === "block-open" || kind === "block-close") return this.#anchorOfBlock(id);
    if (!this.#needsInsertion(key)) return "skip";
    switch (kind) {
      case "config":
        return this.#settle(this.#firstOf(this.#lastLineOf("config:"), -1));
      case "url":
        return this.#settle(
          this.#firstOf(this.#lastLineOf("url:"), this.#lastLineOf("config:"), -1),
        );
      case "element":
        return this.#anchorOfElement(id);
      case "child":
        return this.#anchorOfChild(id);
      case "evolve":
        return this.#settle(
          this.#firstOf(this.#lastLineOf("evolve:"), this.#endOf(`element:${id}`)),
        );
      case "edge":
        return this.#settle(this.#firstOf(this.#lastLineOf("edge:")));
      default:
        return "impossible";
    }
  }

  #anchorOfBlock(pipelineId: string): Anchor {
    if (this.#edit.textBefore.has(`block-open:${pipelineId}`)) return "skip";
    if (this.#hasSourceBlock(pipelineId)) {
      // The source holds an empty block: the new children go into it.
      return this.#anchorInBlock(pipelineId) === null ? "impossible" : "skip";
    }
    return this.#anchorOfNewBlock(pipelineId);
  }

  #anchorOfChild(id: string): Anchor {
    const child = this.#editedElementById.get(id);
    const pipelineId = child?.elementType === "component" ? child.pipelineId : undefined;
    if (pipelineId === undefined) return "impossible";
    if (!this.#hasSourceBlock(pipelineId)) return this.#anchorOfNewBlock(pipelineId);
    return this.#anchorInBlock(pipelineId) ?? "impossible";
  }

  #needsInsertion(key: string): boolean {
    const { reparented, textBefore, textAfter } = this.#edit;
    return (
      reparented.has(key) ||
      (!this.#source.sourceMap.primaryLineOf.has(key) && textBefore.get(key) !== textAfter.get(key))
    );
  }

  #anchorOfElement(id: string): number {
    const type = this.#editedElementById.get(id)?.elementType ?? "";
    return this.#settle(
      this.#firstOf(
        this.#lastLineOf((key) => this.#isElementOfType(key, type)),
        this.#lastLineOf("element:"),
        this.#lastLineOf("url:"),
        this.#lastLineOf("config:"),
      ),
    );
  }

  /** A new block goes right after its pipeline line, as the parser binds it only there. */
  #anchorOfNewBlock(pipelineId: string): number {
    return this.#pipelineLineOf(pipelineId) ?? this.#anchorOfElement(pipelineId);
  }

  #lineOf(key: string): number | undefined {
    const line = this.#source.sourceMap.primaryLineOf.get(key);
    return line === undefined ? undefined : line - 1;
  }

  #pipelineLineOf(pipelineId: string): number | undefined {
    return this.#lineOf(`element:${pipelineId}`);
  }

  #childLinesOf(pipelineId: string): number[] {
    return this.#source.map.elements.flatMap((el) => {
      if (el.elementType !== "component" || el.pipelineId !== pipelineId) return [];
      const line = this.#lineOf(`child:${el.id}`);
      return line === undefined ? [] : [line];
    });
  }

  /** The last line of a pipeline's block in the source, if it has one. */
  #blockEndOf(pipelineId: string): number | undefined {
    const block = this.#source.sourceMap.blocks.get(pipelineId);
    if (block?.open === undefined || this.#pipelineLineOf(pipelineId) === undefined)
      return undefined;
    if (block.close !== undefined) return block.close - 1;
    return Math.max(block.open - 1, ...this.#childLinesOf(pipelineId));
  }

  /** Where a child joins its pipeline's source block; null when the block's layout cannot take it. */
  #anchorInBlock(pipelineId: string): number | null {
    const { shapes, sourceMap } = this.#source;
    const block = sourceMap.blocks.get(pipelineId)!;
    let anchor: number;
    if (block.close === undefined) anchor = this.#blockEndOf(pipelineId)!;
    else if (block.close !== block.open && shapes[block.close - 1]!.code === "}") {
      anchor = block.close - 2;
    } else return null;
    return shapes[anchor]?.endsInBlockComment ? null : anchor;
  }

  #hasSourceBlock(pipelineId: string): boolean {
    return this.#blockEndOf(pipelineId) !== undefined;
  }

  /** The last line a statement occupies: a pipeline reaches to the end of its block. */
  #endOf(key: string): number | undefined {
    const line = this.#lineOf(key);
    if (line === undefined || !key.startsWith("element:")) return line;
    return Math.max(line, this.#blockEndOf(key.slice("element:".length)) ?? line);
  }

  /** The last line of the statements a key prefix or a test accepts. */
  #lastLineOf(accepts: string | ((key: string) => boolean)): number | undefined {
    const accepted =
      typeof accepts === "string" ? (key: string) => key.startsWith(accepts) : accepts;
    let last: number | undefined;
    for (const key of this.#source.sourceMap.primaryLineOf.keys()) {
      if (!accepted(key) || !this.#edit.textBefore.has(key)) continue;
      const end = this.#endOf(key);
      if (end !== undefined && (last === undefined || end > last)) last = end;
    }
    return last;
  }

  #isElementOfType(key: string, type: string): boolean {
    return (
      key.startsWith("element:") &&
      this.#sourceElementTypes.get(key.slice("element:".length)) === type
    );
  }

  /** Never between a pipeline and its block, never inside a block or a block comment. */
  #settle(line: number): number {
    if (line < 0) return -1;
    const { shapes, sourceMap } = this.#source;
    const lastLine = this.#lastLine();
    let settled = line;
    for (const pipelineId of sourceMap.blocks.keys()) {
      const start = this.#pipelineLineOf(pipelineId);
      const end = this.#blockEndOf(pipelineId);
      if (start === undefined || end === undefined) continue;
      if (settled >= start && settled < end) settled = end;
    }
    while (settled < lastLine && shapes[settled]!.endsInBlockComment) settled++;
    return settled;
  }

  #lastLine(): number {
    return this.#source.lines.length - 1;
  }

  #firstOf(...candidates: (number | undefined)[]): number {
    for (const candidate of candidates) if (candidate !== undefined) return candidate;
    return this.#lastLine();
  }
}
