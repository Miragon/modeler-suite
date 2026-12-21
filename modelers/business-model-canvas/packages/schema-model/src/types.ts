import type { BlockId } from "./blocks.js";

/** Any value JSON can hold: what a field the canvas does not know may carry. */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/** A field this version does not know, kept with its value; written after the known ones. */
export interface Attribute {
  readonly key: string;
  readonly value: JsonValue;
}

/** A remark on the canvas, a block or a sticky: its text, and any field of its own. */
export interface Note {
  readonly text: string;
  readonly attributes: readonly Attribute[];
}

export interface Sticky {
  readonly id: string;
  readonly text: string;
  /** Its tape: a palette colour by name (`sky`), or a `#RGB` / `#RRGGBB` of the person's own. */
  readonly color?: string | undefined;
  readonly attributes: readonly Attribute[];
  readonly notes: readonly Note[];
}

export interface Block {
  readonly blockId: BlockId;
  readonly items: readonly Sticky[];
  /** The notes on the block as a whole. */
  readonly notes: readonly Note[];
  readonly attributes: readonly Attribute[];
}

export interface CanvasDocument {
  /** The fields of the file's `canvas`: the known ones as text, any other with its value. */
  readonly header: readonly Attribute[];
  /** The notes on the canvas as a whole, written as `canvas.notes`. */
  readonly notes: readonly Note[];
  readonly blocks: readonly Block[];
  /** Root fields that name no building block. */
  readonly extras: readonly Attribute[];
}

/** Where a note hangs: on the whole canvas, on a block, on a sticky. */
export type NotesScope =
  | { readonly kind: "canvas" }
  | { readonly kind: "block"; readonly blockId: BlockId }
  | { readonly kind: "sticky"; readonly id: string };

/** The `version` every file is written with. */
export const FORMAT_VERSION = 1;
