import { Document } from "yaml";
import {
  FORMAT_VERSION,
  METHOD_ORDER,
  type Attribute,
  type Block,
  type CanvasDocument,
  type JsonValue,
  type Note,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { BLOCK_FIELDS, CANVAS_FIELDS, NOTE_FIELDS, ROOT_FIELDS, STICKY_FIELDS } from "./fields.js";

/** What becomes the YAML: plain values, and maps that keep their entries in the order given. */
type Written = JsonValue | Written[] | Map<string, Written>;
type Values = Partial<Record<string, Written | undefined>>;

/**
 * Writes a canvas document as its canonical YAML text.
 */
class CanvasWriter {
  readonly #document: CanvasDocument;

  constructor(document: CanvasDocument) {
    this.#document = document;
  }

  text(): string {
    const document = this.#document;
    if (this.#isEmpty()) return "";
    const blocks = new Map(
      document.blocks.map((block) => [block.blockId, CanvasWriter.#blockOf(block)]),
    );
    const root = CanvasWriter.#objectOf(
      [...ROOT_FIELDS, ...METHOD_ORDER],
      {
        version: FORMAT_VERSION,
        canvas: this.#canvas(),
        ...Object.fromEntries(blocks),
      },
      document.extras,
    );
    const yaml = new Document(root);
    return yaml.toString({ indent: 2, lineWidth: 0, flowCollectionPadding: false });
  }

  static #byKey(first: Attribute, second: Attribute): number {
    return first.key < second.key ? -1 : first.key > second.key ? 1 : 0;
  }

  /**
   * A foreign field named like a known one takes its place while the known value is not set. A
   * `Map`, never an object, which would put `"2"` first and take `__proto__` as its prototype.
   */
  static #objectOf(known: readonly string[], values: Values, foreign: readonly Attribute[]) {
    const foreignByKey = new Map(foreign.map((field) => [field.key, field.value]));
    const fields = known.flatMap((key): [string, Written][] => {
      const value = values[key] ?? foreignByKey.get(key);
      return value === undefined ? [] : [[key, value]];
    });
    const others = foreign
      .filter(({ key }) => !known.includes(key))
      .sort(CanvasWriter.#byKey)
      .map(({ key, value }): [string, Written] => [key, value]);
    return new Map([...fields, ...others]);
  }

  static #listOf<T>(values: readonly T[], write: (value: T) => Written) {
    return values.length > 0 ? values.map(write) : undefined;
  }

  static #noteOf(note: Note): Written {
    return CanvasWriter.#objectOf(NOTE_FIELDS, { text: note.text }, note.attributes);
  }

  static #stickyOf(sticky: Sticky): Written {
    return CanvasWriter.#objectOf(
      STICKY_FIELDS,
      {
        id: sticky.id,
        text: sticky.text,
        color: sticky.color,
        notes: CanvasWriter.#listOf(sticky.notes, CanvasWriter.#noteOf),
      },
      sticky.attributes,
    );
  }

  static #blockOf(block: Block): Written {
    return CanvasWriter.#objectOf(
      BLOCK_FIELDS,
      {
        items: CanvasWriter.#listOf(block.items, CanvasWriter.#stickyOf),
        notes: CanvasWriter.#listOf(block.notes, CanvasWriter.#noteOf),
      },
      block.attributes,
    );
  }

  #canvas(): Written | undefined {
    const { header, notes } = this.#document;
    return header.length > 0 || notes.length > 0
      ? CanvasWriter.#objectOf(
          CANVAS_FIELDS,
          { notes: CanvasWriter.#listOf(notes, CanvasWriter.#noteOf) },
          header,
        )
      : undefined;
  }

  #isEmpty(): boolean {
    return (
      this.#canvas() === undefined &&
      this.#document.blocks.length === 0 &&
      this.#document.extras.length === 0
    );
  }
}

/**
 * The canonical text: known fields in a fixed order, the others sorted after them, no line folded.
 * A fixpoint of the parser, so opening a canonical file never rewrites it.
 */
export function serializeText(document: CanvasDocument): string {
  return new CanvasWriter(document).text();
}
