import { readText } from "../parse.js";
import { serializeText } from "../serialize.js";
import {
  isEmptyBlock,
  type Attribute,
  type Block,
  type BlockId,
  type CanvasDocument,
  type Note,
} from "@miragon/business-model-canvas-schema-model";
import {
  MergeConflictError,
  mergeItemsById,
  mergeItemsByOccurrence,
  sameJsonValue,
  type MergeResult,
} from "@miragon/modeler-api";

/** The last synced version, the external one and the draft, in this order. */
type Versions<T> = readonly [T, T, T];

/**
 * The three-way merge of two `.bmc` texts (`ModelTextMerge`): canvas fields by key, blocks by
 * their building block, items by id, notes as they are. Two different changes of one of them, a
 * change against its removal, or a result the canvas would reject throw a `MergeConflictError`
 * that names them (`canvas.<field>`, `<block>.<field>`, `<block>.note:…`, a sticky's id). The
 * result is canonical.
 */
export class CanvasTextMerge {
  readonly #sides: Versions<CanvasDocument>;
  readonly #conflicts: string[] = [];

  constructor(lastSyncedText: string, externalText: string, draftText: string) {
    this.#sides = CanvasTextMerge.#mapVersions(
      [lastSyncedText, externalText, draftText],
      CanvasTextMerge.#documentOf,
    );
  }

  merged(): string {
    const pick = <T>(value: (document: CanvasDocument) => T) =>
      CanvasTextMerge.#mapVersions(this.#sides, value);
    const merged: CanvasDocument = {
      header: this.#mergeById(
        pick((document) => document.header),
        CanvasTextMerge.#idOfField("canvas"),
      ),
      notes: this.#mergeNotes(
        pick((document) => document.notes),
        "canvas",
      ),
      blocks: this.#mergeBlocks(pick((document) => document.blocks)),
      extras: this.#mergeById(
        pick((document) => document.extras),
        (extra) => extra.key,
      ),
    };
    this.#conflicts.push(...CanvasTextMerge.#stickiesMovedAndRemoved(this.#sides));
    if (this.#conflicts.length === 0)
      this.#conflicts.push(...CanvasTextMerge.#stickiesInTwoPlaces(merged.blocks));
    if (this.#conflicts.length > 0) throw new MergeConflictError([...new Set(this.#conflicts)]);
    return serializeText(merged);
  }

  static #mapVersions<T, U>(versions: Versions<T>, change: (value: T) => U): Versions<U> {
    return [change(versions[0]), change(versions[1]), change(versions[2])];
  }

  /** Collects conflicts instead of throwing, so the error names all of them. */
  #collectConflicts<T>(result: MergeResult<T[]>): T[] {
    if (result.conflictingIds) {
      this.#conflicts.push(...result.conflictingIds);
      return [];
    }
    return result.merged;
  }

  /** Merges three lists by `idOf`, which also names an entry in a conflict. */
  #mergeById<T>(lists: Versions<readonly T[]>, idOf: (value: T) => string): T[] {
    return this.#collectConflicts(mergeItemsById(...lists, { idOf }));
  }

  /** Notes have no ids: a note is all it says, and equal notes are told apart by their occurrence. */
  #mergeNotes(lists: Versions<readonly Note[]>, owner: string): Note[] {
    const noteKey = (note: Note) => `${owner}.note:${JSON.stringify([note.text, note.attributes])}`;
    return this.#collectConflicts(mergeItemsByOccurrence(...lists, noteKey));
  }

  static #idOfField(owner: string) {
    return (field: Attribute) => `${owner}.${field.key}`;
  }

  #mergeBlock(blockId: BlockId, versions: Versions<Block | undefined>): Block {
    const listOf = <T>(pick: (block: Block) => readonly T[]) =>
      CanvasTextMerge.#mapVersions(versions, (block) => (block ? pick(block) : []));
    return {
      blockId,
      items: this.#mergeById(
        listOf((block) => block.items),
        (sticky) => sticky.id,
      ),
      notes: this.#mergeNotes(
        listOf((block) => block.notes),
        blockId,
      ),
      attributes: this.#mergeById(
        listOf((block) => block.attributes),
        CanvasTextMerge.#idOfField(blockId),
      ),
    };
  }

  /** A block one side removed stays removed if the other only emptied it or left it as it was. */
  #mergeBlocks(sides: Versions<readonly Block[]>): Block[] {
    const [base, external, draft] = CanvasTextMerge.#mapVersions(
      sides,
      (blocks) => new Map(blocks.map((block) => [block.blockId, block])),
    );
    const order = mergeItemsById(
      ...CanvasTextMerge.#mapVersions(sides, (blocks) =>
        blocks.map(({ blockId }) => ({ id: blockId })),
      ),
    );
    for (const [blockId, block] of base) {
      if (external.has(blockId) === draft.has(blockId)) continue;
      const kept = (external.get(blockId) ?? draft.get(blockId))!;
      if (!isEmptyBlock(kept) && !sameJsonValue(kept, block)) this.#conflicts.push(blockId);
    }
    return (order.merged ?? []).map(({ id }) =>
      this.#mergeBlock(id, [base.get(id), external.get(id), draft.get(id)]),
    );
  }

  /** A sticky one side moved and the other removed would come back: a change against a removal. */
  static #stickiesMovedAndRemoved(sides: Versions<CanvasDocument>): string[] {
    const [base, external, draft] = CanvasTextMerge.#mapVersions(
      sides,
      (document) =>
        new Map(
          document.blocks.flatMap((block) =>
            block.items.map((sticky) => [sticky.id, block.blockId] as const),
          ),
        ),
    );
    return [...base].flatMap(([id, block]) => {
      const movedOnOneSide = [external.get(id), draft.get(id)].some(
        (place) => place !== undefined && place !== block,
      );
      const removedOnTheOther = !external.has(id) || !draft.has(id);
      return movedOnOneSide && removedOnTheOther ? [id] : [];
    });
  }

  /** A sticky each side moved to another block lands twice. */
  static #stickiesInTwoPlaces(blocks: readonly Block[]): string[] {
    const seen = new Set<string>();
    const twice = new Set<string>();
    for (const sticky of blocks.flatMap((block) => block.items)) {
      if (seen.has(sticky.id)) twice.add(sticky.id);
      seen.add(sticky.id);
    }
    return [...twice];
  }

  static #documentOf(text: string): CanvasDocument {
    try {
      return readText(text).document;
    } catch (error) {
      throw new MergeConflictError([], `the text is no business model canvas: ${String(error)}`);
    }
  }
}
