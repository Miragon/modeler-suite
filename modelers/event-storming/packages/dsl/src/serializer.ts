import type {
  BoardElement,
  EventStormingBoard,
  NoteElement,
} from "@miragon/event-storming-schema-model";
import { IdAllocator, STICKY_ID_PREFIXES } from "./ids.js";
import { ID_CHARSET_RE, slug, Lexer } from "./lexer.js";

/** Types referenced BY THEIR NAME in the DSL (arrow endpoints + namespace) — all sticky kinds. */
const NAMED_TYPES: ReadonlySet<string> = new Set([
  "event",
  "command",
  "actor",
  "aggregate",
  "policy",
  "readmodel",
  "external",
  "hotspot",
]);

const DEFAULT_NAMES: Readonly<Record<string, string>> = {
  event: "Domain Event",
  command: "Command",
  actor: "Actor",
  aggregate: "Aggregate",
  policy: "Policy",
  readmodel: "Read Model",
  external: "External System",
  hotspot: "Hotspot",
};

/**
 * Serializes an EventStormingBoard into `.storm` text. Deterministic; writes only syntax the
 * parser reads back. `rawPassthrough` is appended unchanged. Coordinates are `[x, y]` in board
 * pixels (x FIRST), rounded to 3 decimals.
 */
export function serializeDSL(board: EventStormingBoard): string {
  const lines: string[] = [];
  const writer = new LineWriter(board);
  const names = writer.names;

  // A `#…` token in a reference position reads as an id, so a sticky whose name is shared or starts
  // with `#` is referenced as `#id`; every other reference stays a name.
  const nameCount = new Map<string, number>();
  for (const name of names.values()) nameCount.set(name, (nameCount.get(name) ?? 0) + 1);
  const referencedById = (id: string): boolean => {
    const name = names.get(id);
    return name !== undefined && (nameCount.get(name)! > 1 || name.startsWith("#"));
  };

  // An id outside the DSL's charset (a board from JSON) would write unparsable syntax and lose its
  // arrows, so a collision-checked slug stands in for it in the suffix and every reference.
  const emitIds = new Map<string, string>();
  const taken = new Set(board.elements.map((e) => e.id));
  for (const el of board.elements) {
    if (!referencedById(el.id) || ID_CHARSET_RE.test(el.id)) continue;
    let candidate = slug(el.id);
    for (let i = 2; taken.has(candidate); i++) candidate = `${slug(el.id)}_${i}`;
    taken.add(candidate);
    emitIds.set(el.id, candidate);
  }
  const idOf = (id: string): string => emitIds.get(id) ?? id;
  const declaredIds = writer.idsToDeclare(referencedById, idOf);
  const ref = (id: string): string => (referencedById(id) ? `#${idOf(id)}` : (names.get(id) ?? id));

  lines.push(`title ${board.config.title}`);
  if (board.config.style) lines.push(`style ${board.config.style}`);
  if (board.config.level) lines.push(`level ${board.config.level}`);

  // `(on …)` is always the last suffix: the parser reads the host name up to the final `)`, so a
  // host name may hold parentheses.
  const onSuffix = (el: BoardElement): string => {
    const hostId =
      el.elementType === "actor" || el.elementType === "hotspot" || el.elementType === "note"
        ? el.attachedTo
        : undefined;
    return hostId ? ` (on ${ref(hostId)})` : "";
  };

  for (const el of board.elements) {
    const idSuffix = declaredIds.has(el.id) ? ` (id ${idOf(el.id)})` : "";
    lines.push(writer.elementLine(el, idSuffix, onSuffix(el)));
  }

  // validateBoard guarantees arrow endpoints are sticky kinds, so the name map always covers
  // them — `ref`'s raw-id fallback is purely defensive for unvalidated input.
  for (const edge of board.edges) {
    const annotation = edge.label ? `; ${edge.label}` : "";
    lines.push(`${ref(edge.from)} -> ${ref(edge.to)}${annotation}`);
  }

  // The config lines were written above from the board; a passthrough line with the same keyword
  // would contradict them, so it goes.
  if (board.rawPassthrough) {
    const emitted = new Set<string>(["title"]);
    if (board.config.style) emitted.add("style");
    if (board.config.level) emitted.add("level");
    for (const raw of board.rawPassthrough) {
      if (emitted.has(raw.trim().split(/\s+/)[0]!)) continue;
      lines.push(raw);
    }
  }

  return lines.join("\n") + "\n";
}

/** Writes the parts of a board's `.storm` lines: coordinates, escaped names, suffixes, element lines. */
export class LineWriter {
  readonly #board: EventStormingBoard;
  /** The DSL name of each sticky by its id. */
  readonly names: ReadonlyMap<string, string>;

  constructor(board: EventStormingBoard) {
    this.#board = board;
    this.names = LineWriter.#serializedNames(board);
  }

  /**
   * Rounded to 3 decimals, never in exponent notation, which the parser cannot read (`1e+21`). From
   * 1e21 on a double is an integer, so BigInt writes it losslessly without rounding.
   */
  static #coordinate(n: number): string {
    const v = Math.abs(n) < 1e21 ? Math.round(n * 1000) / 1000 : n;
    return Math.abs(v) < 1e21 ? String(v) : BigInt(v).toString();
  }

  /**
   * Free text in the line grammar: a line break becomes the literal `\n` and a comment starter gets
   * the division slash, or the parser would split the line or cut it. `//` after `:` stays (URLs).
   */
  static escapeText(label: string): string {
    return label
      .trim()
      .replace(/\n/g, "\\n")
      .replace(/(?<!:)\/\//g, "∕∕")
      .replace(/\/\*/g, "∕*");
  }

  /** Names are additionally arrow-safe: a literal `->` inside a name would break `A -> B` lines. */
  static #escapeName(label: string): string {
    return LineWriter.escapeText(label).replace(/->/g, "→");
  }

  static #defaultName(type: string): string {
    return DEFAULT_NAMES[type] ?? "Sticky";
  }

  /**
   * The DSL name of each sticky: the escaped label, or its kind's default for an empty one. A
   * shared name is told apart by `(id …)` and `#id` references, never renamed.
   */
  static #serializedNames(board: EventStormingBoard): Map<string, string> {
    const byId = new Map<string, string>();
    for (const el of board.elements) {
      if (!NAMED_TYPES.has(el.elementType)) continue;
      byId.set(el.id, LineWriter.#escapeName(el.label) || LineWriter.#defaultName(el.elementType));
    }
    return byId;
  }

  /** Color override extension: `(color …)` after the coordinates. */
  static #colorSuffix(el: { color?: string }): string {
    return el.color ? ` (color ${el.color})` : "";
  }

  /** `(align <h> <v>)`, both words, only when an axis differs from the default left top. */
  static #alignSuffix(el: NoteElement): string {
    const horizontal = el.align?.horizontal ?? "left";
    const vertical = el.align?.vertical ?? "top";
    return horizontal === "left" && vertical === "top" ? "" : ` (align ${horizontal} ${vertical})`;
  }

  /**
   * The elements whose line carries `(id …)`: stickies referenced as `#id`, and every element whose
   * id the parser would not allocate again at its line (created on the canvas, renamed, or declared
   * with an id). Hosts anchor todos, presence and links to these ids. Replays the parser's
   * allocation in emit order; an id it would allocate anyway stays implicit.
   */
  idsToDeclare(
    referencedById: (id: string) => boolean,
    emittedId: (id: string) => string,
  ): Set<string> {
    const allocator = new IdAllocator();
    const declared = new Set<string>();
    for (const el of this.#board.elements) {
      const prefix = STICKY_ID_PREFIXES[el.elementType];
      if (prefix === undefined) {
        const freePrefix = el.elementType === "note" ? "note" : "draw";
        const derivedId = allocator.peek(freePrefix, LineWriter.#noteOrDrawingName(el));
        if (derivedId !== el.id && ID_CHARSET_RE.test(el.id) && allocator.claim(el.id)) {
          declared.add(el.id);
        } else {
          allocator.alloc(freePrefix, LineWriter.#noteOrDrawingName(el));
        }
        continue;
      }
      const parsedName = new Lexer(this.#nameOf(el)).decodeName();
      const declare =
        referencedById(el.id) ||
        (ID_CHARSET_RE.test(el.id) && allocator.peek(prefix, parsedName) !== el.id);
      if (declare) {
        declared.add(el.id);
        allocator.claim(emittedId(el.id));
      } else {
        allocator.alloc(prefix, parsedName);
      }
    }
    return declared;
  }

  /** The label the parser allocates a note's or a drawing's id from. */
  static #noteOrDrawingName(el: BoardElement): string {
    if (el.elementType === "drawing") return "line";
    return new Lexer(LineWriter.escapeText(el.label)).decodeName() || "note";
  }

  #nameOf(el: BoardElement): string {
    return this.names.get(el.id) ?? el.label;
  }

  elementLine(el: BoardElement, idSuffix: string, attach: string): string {
    const name = this.#nameOf(el);
    const p = el.position;
    switch (el.elementType) {
      case "event":
      case "command":
      case "actor":
      case "aggregate":
      case "policy":
      case "readmodel":
      case "external":
      case "hotspot":
        // Canonical suffix order: `(color …) (id …) (on …)` — `(on …)` stays last (see above).
        return `${el.elementType} ${name} [${LineWriter.#coordinate(p.x)}, ${LineWriter.#coordinate(p.y)}]${LineWriter.#colorSuffix(el)}${idSuffix}${attach}`;
      case "note": {
        // The suffixes in their canonical order, `(on …)` last; `->` may stay in a note, which is
        // never an arrow's end.
        const size = el.size
          ? ` (size ${LineWriter.#coordinate(el.size.width)}x${LineWriter.#coordinate(el.size.height)})`
          : "";
        return `note ${LineWriter.escapeText(name)} [${LineWriter.#coordinate(p.x)}, ${LineWriter.#coordinate(p.y)}]${LineWriter.#colorSuffix(el)}${idSuffix}${size}${LineWriter.#alignSuffix(el)}${attach}`;
      }
      case "drawing": {
        // Project extension (freeform drawing): tuple list + style flags.
        const pts = el.points
          .map((q) => `[${LineWriter.#coordinate(q.x)}, ${LineWriter.#coordinate(q.y)}]`)
          .join(", ");
        const closed = el.closed ? " (closed)" : "";
        const stroke = el.strokeStyle && el.strokeStyle !== "solid" ? ` (${el.strokeStyle})` : "";
        return `line [${pts}]${closed}${stroke}${LineWriter.#colorSuffix(el)}${idSuffix}`;
      }
    }
  }
}
