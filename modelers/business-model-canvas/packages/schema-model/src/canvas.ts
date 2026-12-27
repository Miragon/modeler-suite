import { METHOD_ORDER, type BlockId } from "./blocks.js";
import { DEFAULT_STICKY_COLUMNS, isStickyColumns, type StickyColumns } from "./columns.js";
import { CanvasLayoutBuilder, type CanvasLayout } from "./layout.js";
import type {
  Attribute,
  Block,
  CanvasDocument,
  JsonValue,
  Note,
  NotesScope,
  Sticky,
} from "./types.js";

export interface PlacedSticky {
  readonly blockId: BlockId;
  readonly index: number;
  readonly sticky: Sticky;
}

/** A block with nothing in it: no sticky, no note and no field of its own. */
export function isEmptyBlock(block: Block): boolean {
  return block.items.length === 0 && block.notes.length === 0 && block.attributes.length === 0;
}

/**
 * A Business Model Canvas with what it can do: read its title, columns, blocks, stickies and notes,
 * lay itself out, and make a changed canvas. The data stays the read-only `CanvasDocument` that
 * files and diagram-js read (`document`); every change returns a new `BusinessModelCanvas`.
 */
export class BusinessModelCanvas {
  private constructor(readonly document: CanvasDocument) {}

  static of(document: CanvasDocument): BusinessModelCanvas {
    return new BusinessModelCanvas(document);
  }

  static #emptyBlock(blockId: BlockId): Block {
    return { blockId, items: [], notes: [], attributes: [] };
  }

  /** A canvas with no block, no note and, without a title, no field. */
  static empty(title?: string): BusinessModelCanvas {
    const header: Attribute[] = title === undefined ? [] : [{ key: "title", value: title }];
    return new BusinessModelCanvas({ header, notes: [], blocks: [], extras: [] });
  }

  title(): string | undefined {
    const value = this.#field("title");
    return typeof value === "string" ? value : undefined;
  }

  columns(): StickyColumns {
    const value = this.#field("columns");
    return isStickyColumns(value) ? value : DEFAULT_STICKY_COLUMNS;
  }

  block(blockId: BlockId): Block | undefined {
    return this.document.blocks.find((block) => block.blockId === blockId);
  }

  stickiesIn(blockId: BlockId): readonly Sticky[] {
    return this.block(blockId)?.items ?? [];
  }

  /** Every sticky, block by block in the file's order. */
  stickies(): readonly Sticky[] {
    return this.document.blocks.flatMap((block) => block.items);
  }

  sticky(id: string): PlacedSticky | undefined {
    for (const block of this.document.blocks) {
      const index = block.items.findIndex((sticky) => sticky.id === id);
      if (index >= 0) return { blockId: block.blockId, index, sticky: block.items[index]! };
    }
    return undefined;
  }

  notesAt(scope: NotesScope): readonly Note[] {
    switch (scope.kind) {
      case "canvas":
        return this.document.notes;
      case "block":
        return this.block(scope.blockId)?.notes ?? [];
      case "sticky":
        return this.sticky(scope.id)?.sticky.notes ?? [];
    }
  }

  /**
   * No sticky, no note, no field of its own and no title but `newTitle`, the one a new canvas
   * has: a canvas without stickies is still worth keeping once it has a title or a note.
   */
  isBlank(newTitle: string): boolean {
    const { header, notes, blocks, extras } = this.document;
    const [field, ...otherFields] = header;
    const fieldsOfNewCanvas =
      field === undefined ||
      (otherFields.length === 0 && field.key === "title" && field.value === newTitle);
    return (
      fieldsOfNewCanvas && notes.length === 0 && extras.length === 0 && blocks.every(isEmptyBlock)
    );
  }

  layout(): CanvasLayout {
    return new CanvasLayoutBuilder(this).build();
  }

  /** Sets the title in place, or after the canvas's other fields; a blank title removes it. */
  withTitle(title: string): BusinessModelCanvas {
    const trimmed = title.trim();
    return this.#withField("title", trimmed === "" ? undefined : trimmed);
  }

  /** Sets the columns in place, or after the canvas's other fields; the default removes them. */
  withColumns(columns: StickyColumns): BusinessModelCanvas {
    return this.#withField("columns", columns === DEFAULT_STICKY_COLUMNS ? undefined : columns);
  }

  /** A block the file does not have yet goes to its place in the method's order. */
  #withBlock(blockId: BlockId): BusinessModelCanvas {
    if (this.block(blockId)) return this;
    const rank = METHOD_ORDER.indexOf(blockId);
    const laterIndex = this.document.blocks.findIndex(
      (block) => METHOD_ORDER.indexOf(block.blockId) > rank,
    );
    const blocks = [...this.document.blocks];
    blocks.splice(
      laterIndex >= 0 ? laterIndex : blocks.length,
      0,
      BusinessModelCanvas.#emptyBlock(blockId),
    );
    return this.#with({ blocks });
  }

  withoutSticky(id: string): BusinessModelCanvas {
    return this.#with({
      blocks: this.document.blocks.map((block) =>
        block.items.some((sticky) => sticky.id === id)
          ? { ...block, items: block.items.filter((sticky) => sticky.id !== id) }
          : block,
      ),
    });
  }

  /**
   * Puts the sticky before the block's `index`-th sticky, or after its last one; throws for an id
   * the canvas already holds.
   */
  withStickyInserted(blockId: BlockId, index: number, sticky: Sticky): BusinessModelCanvas {
    if (this.sticky(sticky.id)) {
      throw new Error(`The canvas already holds a sticky "${sticky.id}".`);
    }
    return this.#withItems(blockId, (items) => {
      const next = [...items];
      next.splice(Math.min(Math.max(0, index), items.length), 0, sticky);
      return next;
    });
  }

  /**
   * The sticky after the block's last one, under its id or, when the canvas holds that one, the
   * first free of `id-2`, `id-3`, …
   */
  withStickyAdded(blockId: BlockId, sticky: Sticky): BusinessModelCanvas {
    return this.withStickyInserted(blockId, Number.MAX_SAFE_INTEGER, {
      ...sticky,
      id: this.#unusedId(sticky.id),
    });
  }

  /** The sticky taken out and put before the `index`-th sticky of `blockId`, its notes with it. */
  withStickyMoved(id: string, blockId: BlockId, index: number): BusinessModelCanvas {
    const placed = this.sticky(id);
    if (!placed) return this;
    return this.withoutSticky(id).withStickyInserted(blockId, index, placed.sticky);
  }

  withStickyText(id: string, text: string): BusinessModelCanvas {
    return this.#withStickyChanged(id, (sticky) => ({ ...sticky, text }));
  }

  /** The sticky's tape: a palette name or a colour of the person's own, none when undefined. */
  withStickyColor(id: string, color: string | undefined): BusinessModelCanvas {
    return this.#withStickyChanged(id, (sticky) => ({ ...sticky, color }));
  }

  #withStickyChanged(id: string, change: (sticky: Sticky) => Sticky): BusinessModelCanvas {
    return this.#with({
      blocks: this.document.blocks.map((block) => ({
        ...block,
        items: block.items.map((sticky) => (sticky.id === id ? change(sticky) : sticky)),
      })),
    });
  }

  /** The notes of one place replaced; a block left with nothing in it goes from the file. */
  withNotesAt(scope: NotesScope, notes: readonly Note[]): BusinessModelCanvas {
    switch (scope.kind) {
      case "canvas":
        return this.#with({ notes });
      case "block":
        return this.#withBlockNotes(scope.blockId, notes);
      case "sticky":
        return this.#withStickyChanged(scope.id, (sticky) => ({ ...sticky, notes }));
    }
  }

  #unusedId(id: string): string {
    if (!this.sticky(id)) return id;
    let suffix = 2;
    while (this.sticky(`${id}-${suffix}`)) suffix += 1;
    return `${id}-${suffix}`;
  }

  #field(key: string): JsonValue | undefined {
    return this.document.header.find((field) => field.key === key)?.value;
  }

  /** The field set in place, or after the canvas's other fields; `undefined` removes it. */
  #withField(key: string, value: JsonValue | undefined): BusinessModelCanvas {
    const { header } = this.document;
    const others = header.filter((field) => field.key !== key);
    if (value === undefined) return this.#with({ header: others });
    if (others.length === header.length) return this.#with({ header: [...header, { key, value }] });
    return this.#with({
      header: header.map((field) => (field.key === key ? { ...field, value } : field)),
    });
  }

  #withItems(
    blockId: BlockId,
    change: (items: readonly Sticky[]) => readonly Sticky[],
  ): BusinessModelCanvas {
    const withTarget = this.#withBlock(blockId);
    return withTarget.#with({
      blocks: withTarget.document.blocks.map((block) =>
        block.blockId === blockId ? { ...block, items: change(block.items) } : block,
      ),
    });
  }

  #withBlockNotes(blockId: BlockId, notes: readonly Note[]): BusinessModelCanvas {
    const { blocks } = this.document;
    const current = this.block(blockId);
    const next = { ...(current ?? BusinessModelCanvas.#emptyBlock(blockId)), notes };
    if (isEmptyBlock(next)) {
      return this.#with({ blocks: blocks.filter((block) => block.blockId !== blockId) });
    }
    if (!current) return this.#with({ blocks: [...blocks, next] });
    return this.#with({ blocks: blocks.map((block) => (block === current ? next : block)) });
  }

  #with(change: Partial<CanvasDocument>): BusinessModelCanvas {
    return new BusinessModelCanvas({ ...this.document, ...change });
  }
}
