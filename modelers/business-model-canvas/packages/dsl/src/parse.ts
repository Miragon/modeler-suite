import {
  CST,
  Lexer,
  Parser,
  isCollection,
  isMap,
  isScalar,
  isSeq,
  parseDocument,
  visit,
  type Document,
  type YAMLMap,
} from "yaml";
import {
  FORMAT_VERSION,
  StickyId,
  blockIdOf,
  isKnownColor,
  isStickyColumns,
  type Attribute,
  type Block,
  type BlockId,
  type CanvasDocument,
  type JsonValue,
  type Note,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import {
  BLOCK_FIELDS,
  CANVAS_FIELDS,
  NOTE_FIELDS,
  ROOT_FIELDS,
  STICKY_FIELDS,
  type JsonObject,
} from "./fields.js";

/** Where in the file a finding is: the keys and list indexes from the root, `[]` for the text. */
export type JsonPath = readonly (string | number)[];

/** Offsets into the text, the end excluded. */
export type TextRange = [start: number, end: number];

export interface Diagnostic {
  /** What the finding is, `<subject>-<problem>`, such as `item-id-duplicate`: it stays. */
  readonly code: string;
  readonly path: JsonPath;
  /** For people; it may be reworded. */
  readonly message: string;
  /** An error keeps the text from opening as a canvas; a warning is something kept as it is. */
  readonly severity: "error" | "warning";
  /** What the finding is about in the text: the value at `path`, or a mark without a path. */
  readonly range: TextRange;
}

export interface ParseResult {
  /** The canvas the text describes; empty when an error left no canvas to read. */
  readonly document: CanvasDocument;
  readonly diagnostics: readonly Diagnostic[];
}

/** How deep a field the canvas does not know may nest: deeper ones would overflow the stack. */
const MAX_NESTING_DEPTH = 32;

/** Far above any canvas, and short enough that no text of this size stalls the YAML reader. */
export const MAX_TEXT_LENGTH = 1024 * 1024;

/** The findings a text reports at most, so a text of thousands of mistakes stays quick to show. */
const MAX_FINDINGS = 100;

const NESTING_ERROR = `Nests deeper than ${MAX_NESTING_DEPTH} levels.`;
const COMMENT_WARNING = "Comments are not kept when the canvas saves; write a note instead.";

const NOTE_EXAMPLE = "{ text: … }";
const ITEM_EXAMPLE = "{ id: shop, text: Shop }";

export function describeDiagnostic({ path, message }: Diagnostic): string {
  return path.length > 0 ? `${Reader.labelOf(path)}: ${message}` : message;
}

type Severity = Diagnostic["severity"];

type Ranged = { range?: [number, number, number] | null } | null | undefined;

class Reader {
  readonly #diagnostics: Diagnostic[] = [];
  private foundError = false;
  private readonly entriesOf = new WeakMap<YAMLMap, Map<string, unknown>>();

  constructor(private readonly yaml: Document) {}

  diagnostics(): readonly Diagnostic[] {
    return [...this.#diagnostics];
  }

  error(code: string, path: JsonPath, message: string): void {
    this.report(code, path, message, "error");
  }

  warn(code: string, path: JsonPath, message: string): void {
    this.report(code, path, message, "warning");
  }

  /** A finding at a mark of the text that has no path of its own, such as a comment. */
  reportAt(code: string, range: TextRange, message: string, severity: Severity): void {
    this.add(severity, () => ({ code, path: [], message, severity, range }));
  }

  get hasErrors(): boolean {
    return this.foundError;
  }

  private report(code: string, path: JsonPath, message: string, severity: Severity): void {
    this.add(severity, () => ({ code, path, message, severity, range: this.rangeOf(path) }));
  }

  private add(severity: Severity, finding: () => Diagnostic): void {
    if (severity === "error") this.foundError = true;
    if (this.#diagnostics.length < MAX_FINDINGS) this.#diagnostics.push(finding());
  }

  /** The node at `path`, a key found by its text, since `toJS` turns `1:` into the key "1". */
  private nodeAt(path: JsonPath): unknown {
    let node: unknown = this.yaml.contents;
    for (const key of path) {
      if (isSeq(node) && typeof key === "number") node = node.items[key];
      else if (isMap(node)) node = this.entries(node).get(String(key));
      else return undefined;
    }
    return node;
  }

  /** A map's values by their key's text, found once per map. */
  private entries(map: YAMLMap): Map<string, unknown> {
    let entries = this.entriesOf.get(map);
    if (!entries) {
      entries = new Map(map.items.map((pair) => [Reader.#keyText(pair.key) ?? "", pair.value]));
      this.entriesOf.set(map, entries);
    }
    return entries;
  }

  /** The value at `path`; for a missing one, the first mark of the map or list that lacks it. */
  private rangeOf(path: JsonPath): TextRange {
    for (let depth = path.length; depth >= 0; depth -= 1) {
      const node = this.nodeAt(path.slice(0, depth));
      const mark = Reader.#markOf(node as Ranged);
      if (!mark) continue;
      return depth < path.length && isCollection(node) ? [mark[0], mark[0] + 1] : mark;
    }
    return [0, 1];
  }

  /** A text field as written: YAML would read `1.50` as a number, so it stays "1.50". */
  textOf(value: JsonValue | undefined, path: JsonPath): string | undefined {
    if (typeof value === "string") return value;
    if (typeof value !== "number" && typeof value !== "boolean") return undefined;
    const node = this.nodeAt(path);
    return isScalar(node) && typeof node.source === "string" ? node.source : String(value);
  }

  /** Reports the first place of a kept value that could not be written back, such as `.inf`. */
  checkKept(value: JsonValue, path: JsonPath): boolean {
    if (path.length > MAX_NESTING_DEPTH) {
      this.error("nesting-outside-limits", path, NESTING_ERROR);
      return true;
    }
    if (typeof value === "number" && !Number.isFinite(value)) {
      this.error(
        "number-unreadable",
        path,
        "A number the canvas cannot keep, such as .inf or .nan.",
      );
      return true;
    }
    if (Array.isArray(value)) {
      return value.some((entry, index) => this.checkKept(entry, [...path, index]));
    }
    if (Reader.isObject(value)) {
      return Object.entries(value).some(([key, entry]) => this.checkKept(entry, [...path, key]));
    }
    return false;
  }

  /** The fields of `object` outside `known`, in the order of the text. */
  foreignFields(object: JsonObject, known: readonly string[], path: JsonPath): Attribute[] {
    return Object.entries(object)
      .filter(([key]) => !known.includes(key))
      .map(([key, value]) => {
        this.checkKept(value, [...path, key]);
        return { key, value };
      });
  }

  /** The `canvas` map: its title, the notes on the canvas as a whole and fields of its own. */
  #readCanvas(value: JsonValue): Pick<CanvasDocument, "header" | "notes"> {
    const path = ["canvas"];
    if (!Reader.isObject(value)) {
      this.error(
        "canvas-unreadable",
        path,
        "A map with the canvas's title and notes, such as title: Shop.",
      );
      return { header: [], notes: [] };
    }
    const title = "title" in value ? this.textOf(value["title"], [...path, "title"]) : undefined;
    if ("title" in value && title === undefined)
      this.error("title-unreadable", [...path, "title"], "Text: title: ….");
    const columns = value["columns"];
    const knownColumns = isStickyColumns(columns) ? columns : undefined;
    if ("columns" in value && knownColumns === undefined) {
      this.error(
        "columns-unknown",
        [...path, "columns"],
        "2, 3 or 4 stickies side by side: columns: 3.",
      );
    }
    return {
      header: [
        ...(title === undefined ? [] : [{ key: "title", value: title }]),
        ...(knownColumns === undefined ? [] : [{ key: "columns", value: knownColumns }]),
        ...this.foreignFields(value, CANVAS_FIELDS, path),
      ],
      notes: this.#readNotes(value["notes"], [...path, "notes"]),
    };
  }

  #readNotes(value: JsonValue | undefined, path: JsonPath): Note[] {
    if (value === undefined) return [];
    if (!Array.isArray(value)) {
      this.error("notes-unreadable", path, `A list of notes: [${NOTE_EXAMPLE}].`);
      return [];
    }
    return value.flatMap((entry, index): Note[] => {
      const notePath = [...path, index];
      const text = Reader.isObject(entry)
        ? this.textOf(entry["text"], [...notePath, "text"])
        : undefined;
      if (!Reader.isObject(entry) || text === undefined) {
        this.error("note-unreadable", notePath, `A note is ${NOTE_EXAMPLE}.`);
        return [];
      }
      return [{ text, attributes: this.foreignFields(entry, NOTE_FIELDS, notePath) }];
    });
  }

  #readSticky(entry: JsonValue, path: JsonPath, seen: Map<string, JsonPath>): Sticky | undefined {
    if (!Reader.isObject(entry)) {
      this.error("item-unreadable", path, `An item is a map: ${ITEM_EXAMPLE}.`);
      return undefined;
    }
    const { color } = entry;
    const id = this.textOf(entry["id"], [...path, "id"]);
    const text = this.textOf(entry["text"], [...path, "text"]);
    const attributes = this.foreignFields(entry, STICKY_FIELDS, path);
    const notes = this.#readNotes(entry["notes"], [...path, "notes"]);
    if (id === undefined)
      this.error("item-id-missing", path, "An item needs an id as text: id: shop.");
    else if (!StickyId.parse(id)) {
      this.error(
        "item-id-unreadable",
        [...path, "id"],
        `"${id}" is no usable id: letters, digits, - and _.`,
      );
    } else if (seen.has(id)) {
      this.error(
        "item-id-duplicate",
        [...path, "id"],
        `Duplicate sticky id "${id}", also at ${Reader.labelOf(seen.get(id)!)}.`,
      );
    } else seen.set(id, path);
    if (text === undefined) this.error("item-text-missing", path, "An item needs a text: text: ….");
    const sticky: Sticky = { id: id ?? "", text: text ?? "", attributes, notes };
    if (typeof color === "string" && isKnownColor(color)) return { ...sticky, color };
    if (color === null) {
      this.warn(
        "item-color-empty",
        [...path, "color"],
        'No colour. A hex colour needs quotes, # starts a comment: color: "#RRGGBB".',
      );
    } else if (color !== undefined) {
      this.warn(
        "item-color-unknown",
        [...path, "color"],
        `${JSON.stringify(color)} is no palette colour, #RGB or #RRGGBB; kept as it is.`,
      );
      return { ...sticky, attributes: [...attributes, { key: "color", value: color }] };
    }
    return sticky;
  }

  #readBlock(blockId: BlockId, value: JsonValue, seen: Map<string, JsonPath>): Block | undefined {
    if (!Reader.isObject(value)) {
      this.error("block-unreadable", [blockId], `A block is a map: { items: [${ITEM_EXAMPLE}] }.`);
      return undefined;
    }
    const { items } = value;
    if (items !== undefined && !Array.isArray(items)) {
      this.error("items-unreadable", [blockId, "items"], `A list of items: [${ITEM_EXAMPLE}].`);
    }
    const block: Block = {
      blockId,
      items: Array.isArray(items)
        ? items.flatMap(
            (entry, index) => this.#readSticky(entry, [blockId, "items", index], seen) ?? [],
          )
        : [],
      notes: this.#readNotes(value["notes"], [blockId, "notes"]),
      attributes: this.foreignFields(value, BLOCK_FIELDS, [blockId]),
    };
    for (const { key } of block.attributes) {
      this.warn(
        "block-field-unknown",
        [blockId, key],
        "No field of a block (items, notes); kept as it is.",
      );
    }
    return block;
  }

  readRoot(root: JsonObject): CanvasDocument {
    const seen = new Map<string, JsonPath>();
    if (root["version"] !== undefined && root["version"] !== FORMAT_VERSION) {
      this.error(
        "version-unknown",
        ["version"],
        `The modeler reads version: ${FORMAT_VERSION}, not ${JSON.stringify(root["version"])}.`,
      );
    }
    const { header, notes } =
      root["canvas"] === undefined ? { header: [], notes: [] } : this.#readCanvas(root["canvas"]);
    const blocks = Object.entries(root).flatMap(([key, value]) => {
      const blockId = blockIdOf(key);
      return blockId ? (this.#readBlock(blockId, value, seen) ?? []) : [];
    });
    const others = Object.entries(root).filter(([key]) => blockIdOf(key) === undefined);
    const extras = this.foreignFields(Object.fromEntries(others), ROOT_FIELDS, []);
    for (const { key } of extras) {
      this.warn("block-unknown", [key], "No building block of the canvas; kept as it is.");
    }
    return { header, notes, blocks, extras };
  }

  /** Anchors, aliases, tags, keys that are maps or lists, and repeated keys; stops at the first. */
  rejectWhatTheFormatHasNot(yaml: Document): void {
    const error = (code: string, node: Ranged, message: string) => {
      this.reportAt(code, Reader.#markOf(node) ?? [0, 1], message, "error");
      return visit.BREAK;
    };
    /** A key written twice in one map, also as `1` and `"1"`, which `toJS` would merge. */
    const repeatedKey = (map: YAMLMap) => {
      const keys = new Set<string>();
      for (const pair of map.items) {
        if (isCollection(pair.key))
          return error("key-unreadable", pair.key, "A key is a word, not a list or a map.");
        const key = Reader.#keyText(pair.key);
        if (key === undefined) continue;
        if (keys.has(key))
          return error("key-duplicate", pair.key as Ranged, `The key "${key}" is written twice.`);
        keys.add(key);
      }
      return undefined;
    };
    visit(yaml, {
      Alias(_, alias) {
        return error(
          "alias-not-allowed",
          alias,
          `Aliases such as *${alias.source} are no part of the format.`,
        );
      },
      Node(_, node) {
        if (node.anchor) {
          return error(
            "anchor-not-allowed",
            node,
            `Anchors such as &${node.anchor} are no part of the format.`,
          );
        }
        if (node.tag)
          return error(
            "tag-not-allowed",
            node,
            `Tags such as ${node.tag} are no part of the format.`,
          );
        return isMap(node) ? repeatedKey(node) : undefined;
      },
    });
  }

  /** `channels.items[2].id`, the way a person names a place in the file. */
  static labelOf(path: JsonPath): string {
    return path.reduce<string>(
      (label, key) =>
        typeof key === "number" ? `${label}[${key}]` : label ? `${label}.${key}` : key,
      "",
    );
  }

  static isObject(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  /** A key as `toJS` names it: `1`, `true` and `~` become "1", "true" and "". */
  static #keyText(key: unknown): string | undefined {
    return isScalar(key) ? String(key.value ?? "") : undefined;
  }

  /** The mark of a node: its value, at least one character. */
  static #markOf(node: Ranged): TextRange | undefined {
    const range = node?.range;
    return range ? [range[0], Math.max(range[1], range[0] + 1)] : undefined;
  }
}

/**
 * The text as a whole: its limits, its YAML syntax and its comments.
 */
class CanvasText {
  readonly #text: string;

  constructor(text: string) {
    this.#text = text;
  }

  parse(): ParseResult {
    const text = this.#text;
    // trim() takes a byte order mark too.
    if (text.trim() === "") return CanvasText.#emptyResult([]);
    const whole = (code: string, message: string): ParseResult =>
      CanvasText.#emptyResult([{ code, path: [], message, severity: "error", range: [0, 1] }]);
    if (text.length > MAX_TEXT_LENGTH) {
      return whole(
        "text-outside-limits",
        `A canvas text is at most ${MAX_TEXT_LENGTH.toLocaleString("en")} characters.`,
      );
    }
    // YAML 1.2 reads a lone carriage return as a line break, the yaml library does not.
    const lines = text.replace(/\r(?!\n)/g, "\n");
    if (CanvasText.#flowNestsTooDeep(lines)) return whole("nesting-outside-limits", NESTING_ERROR);
    try {
      return CanvasText.#readYaml(lines);
    } catch (error) {
      // The YAML reader descends one call per level: a text nested thousands deep overflows it.
      if (!(error instanceof RangeError)) throw error;
      return whole("nesting-outside-limits", NESTING_ERROR);
    }
  }

  static #readYaml(text: string): ParseResult {
    const yaml = parseDocument(text, { schema: "core", prettyErrors: false, uniqueKeys: false });
    const reader = new Reader(yaml);
    const [syntaxError] = yaml.errors;
    if (syntaxError) {
      const [start, end] = syntaxError.pos;
      const [code, message] =
        syntaxError.code === "RESOURCE_EXHAUSTION"
          ? ["nesting-outside-limits", NESTING_ERROR]
          : ["yaml-unreadable", `The text is no YAML: ${syntaxError.message}`];
      reader.reportAt(code, [start, Math.max(end, start + 1)], message, "error");
      return CanvasText.#emptyResult(reader.diagnostics());
    }
    reader.rejectWhatTheFormatHasNot(yaml);
    if (reader.hasErrors) return CanvasText.#emptyResult(reader.diagnostics());
    const root = yaml.toJS() as JsonValue;
    if (!Reader.isObject(root)) {
      reader.error(
        "canvas-unreadable",
        [],
        `A canvas is a YAML map: version: ${FORMAT_VERSION}, canvas: { … }, then the building blocks.`,
      );
      return CanvasText.#emptyResult(reader.diagnostics());
    }
    const document = reader.readRoot(root);
    if (text.includes("#")) {
      for (const range of CanvasText.#commentsOf(text)) {
        reader.reportAt("comment-ignored", range, COMMENT_WARNING, "warning");
      }
    }
    return reader.hasErrors
      ? CanvasText.#emptyResult(reader.diagnostics())
      : { document, diagnostics: reader.diagnostics() };
  }

  /** Whether flow lists and maps open deeper than the limit, found by the lexer before any parse. */
  static #flowNestsTooDeep(text: string): boolean {
    let depth = 0;
    for (const token of new Lexer().lex(text)) {
      const type = CST.tokenType(token);
      if (type === "flow-seq-start" || type === "flow-map-start") depth += 1;
      else if (type === "flow-seq-end" || type === "flow-map-end") depth -= 1;
      if (depth > MAX_NESTING_DEPTH) return true;
    }
    return false;
  }

  /** The comments of the text, found in its syntax tree, so a `#` inside a text is none. */
  static #commentsOf(text: string): TextRange[] {
    const comments: TextRange[] = [];
    const walk = (token: unknown): void => {
      if (Array.isArray(token)) return token.forEach(walk);
      if (typeof token !== "object" || token === null) return;
      const { type, offset, source } = token as {
        type?: unknown;
        offset?: unknown;
        source?: unknown;
      };
      if (type === "comment" && typeof offset === "number" && typeof source === "string") {
        comments.push([offset, offset + source.length]);
        return;
      }
      Object.values(token).forEach(walk);
    };
    walk([...new Parser().parse(text)]);
    return comments;
  }

  static #emptyResult(diagnostics: readonly Diagnostic[]): ParseResult {
    return {
      document: { header: [], notes: [], blocks: [], extras: [] },
      diagnostics,
    };
  }
}

/**
 * Reads a `.bmc` text and never throws. A field it does not know comes back on export; a blank text
 * is an empty canvas; a comment warns, since nothing keeps it.
 */
export function parseText(text: string): ParseResult {
  return new CanvasText(text).parse();
}

/** A text that is a canvas, with its warnings; throws with every error when it is none. */
export function readText(text: string): ParseResult {
  const result = parseText(text);
  const errors = result.diagnostics.filter((diagnostic) => diagnostic.severity === "error");
  if (errors.length > 0) throw new Error(errors.map(describeDiagnostic).join(" "));
  return result;
}
