import { eventStormingBoardSchema } from "./schema.js";
import { migrate, CURRENT_SCHEMA_VERSION } from "./migrations.js";
import { HOST_STICKY_KINDS } from "./attachments.js";
import { DrawableRange } from "./drawable.js";
import { CodeUnitOrder } from "./order.js";
import type { BoardConfig, EventStormingBoard } from "./types.js";

/** Number of decimal places for coordinates in serialization. */
const COORD_PRECISION = 3;

/**
 * Entries the serializer may write again for an object or array that sits in several places: a
 * board that nests one container twice per level would double the memory with every level. No real
 * board repeats this many; one that shares nothing counts none.
 */
const MAX_REPEATED_ENTRIES = 1_000_000;

// The sticky kinds, the only legal arrow ends: an edge to a note or drawing would be lost on the
// next DSL round-trip.
const CONNECTABLE_TYPES: ReadonlySet<string> = new Set([
  "event",
  "command",
  "actor",
  "aggregate",
  "policy",
  "readmodel",
  "external",
  "hotspot",
]);

const HOST_TYPES: ReadonlySet<string> = new Set(HOST_STICKY_KINDS);

/** The checks a board passes beyond its schema. */
class BoardValidation {
  readonly #data: unknown;

  constructor(data: unknown) {
    this.#data = data;
  }

  static #withArticle(elementType: string | undefined): string {
    return `${/^[aeiou]/.test(elementType ?? "") ? "an" : "a"} ${elementType}`;
  }

  validated(): EventStormingBoard {
    const parsed = eventStormingBoardSchema.parse(this.#data);

    const ids = new Set<string>();
    const typeById = new Map<string, string>();
    for (const el of parsed.elements) {
      if (ids.has(el.id)) throw new Error(`Duplicate element id: ${el.id}`);
      ids.add(el.id);
      typeById.set(el.id, el.elementType);
    }

    // Pinning: the host must exist and be of a host kind — actor/hotspot/note/drawing are never
    // hosts (no attach chains), which also rules out self-attachment.
    for (const el of parsed.elements) {
      if (!("attachedTo" in el) || el.attachedTo === undefined) continue;
      if (!ids.has(el.attachedTo)) {
        throw new Error(`Element ${el.id}: attachedTo "${el.attachedTo}" references no element.`);
      }
      if (!HOST_TYPES.has(typeById.get(el.attachedTo)!)) {
        throw new Error(
          `Element ${el.id}: attachedTo "${el.attachedTo}" is ${BoardValidation.#withArticle(typeById.get(el.attachedTo))}, but actors/hotspots/notes may only attach to host stickies.`,
        );
      }
    }

    // Shared ID namespace: diagram-js' ElementRegistry has only ONE namespace for
    // shapes and connections — an edge with an element ID would crash the import midway.
    const edgeIds = new Set<string>();
    for (const edge of parsed.edges) {
      if (edgeIds.has(edge.id)) throw new Error(`Duplicate edge id: ${edge.id}`);
      if (ids.has(edge.id)) throw new Error(`Edge id collides with element id: ${edge.id}`);
      edgeIds.add(edge.id);
      if (!ids.has(edge.from)) {
        throw new Error(`Edge ${edge.id}: source "${edge.from}" references no element.`);
      }
      if (!ids.has(edge.to)) {
        throw new Error(`Edge ${edge.id}: target "${edge.to}" references no element.`);
      }
      if (!CONNECTABLE_TYPES.has(typeById.get(edge.from)!)) {
        throw new Error(
          `Edge ${edge.id}: source "${edge.from}" is ${BoardValidation.#withArticle(typeById.get(edge.from))}, but arrows may only connect stickies.`,
        );
      }
      if (!CONNECTABLE_TYPES.has(typeById.get(edge.to)!)) {
        throw new Error(
          `Edge ${edge.id}: target "${edge.to}" is ${BoardValidation.#withArticle(typeById.get(edge.to))}, but arrows may only connect stickies.`,
        );
      }
    }

    return parsed as unknown as EventStormingBoard;
  }
}

/** Validates data against the schema and the cross-field invariants (unique ids, arrow ends). */
export function validateBoard(data: unknown): EventStormingBoard {
  return new BoardValidation(data).validated();
}

/**
 * Reads a stored board (JSON): migrates and validates it, and refuses one with a coordinate or size
 * beyond ±1e38, which the canvas could not draw and would stop importing half-way through.
 */
export function loadBoard(data: unknown): EventStormingBoard {
  const migrated = migrate(data);
  // Ahead of the schema: a JSON number too large for a double (1e400) reads as Infinity, which the
  // schema refuses without saying that the board lies beyond the canvas.
  new DrawableRange(migrated["elements"]).assert();
  return validateBoard(migrated);
}

export function parseBoardJSON(json: string): EventStormingBoard {
  return loadBoard(JSON.parse(json) as unknown);
}

/**
 * Deterministic serialization: sorted keys, elements and edges sorted by id in UTF-16 code units,
 * coordinates rounded to 3 decimals, for clean diffs. It throws past 1,000,000 repeated entries of
 * a shared object or array and for a value that contains itself.
 */
export function serializeBoard(board: EventStormingBoard): string {
  return new BoardSerializer(board).json();
}

/**
 * The containers the serializer is inside of, shared by the rounded and the sorted copy, so a value
 * in several places counts at each, without adding to the recursion's depth.
 */
class ContainerPath {
  // Only the containers on the current path: one object in several places is no cycle.
  private readonly ancestors = new Set<object>();
  private readonly writtenContainers = new WeakSet<object>();
  private repeatedEntries = 0;

  enter(container: object): void {
    if (this.ancestors.has(container)) throw new Error("Cyclic reference in EventStormingBoard.");
    if (this.writtenContainers.has(container)) {
      this.repeatedEntries += Array.isArray(container)
        ? container.length
        : Object.keys(container).length;
      if (this.repeatedEntries > MAX_REPEATED_ENTRIES) {
        throw new Error(
          `Cannot serialize a board whose shared objects and arrays would repeat more than ${MAX_REPEATED_ENTRIES} entries.`,
        );
      }
    } else {
      this.writtenContainers.add(container);
    }
    this.ancestors.add(container);
  }

  leave(container: object): void {
    this.ancestors.delete(container);
  }
}

/** Writes a board deterministically: sorted keys, elements and edges by id, rounded numbers. */
class BoardSerializer {
  readonly #board: EventStormingBoard;
  readonly #path = new ContainerPath();

  constructor(board: EventStormingBoard) {
    this.#board = board;
  }

  json(): string {
    return this.#stableStringify(this.#canonicalize());
  }

  static #round(n: number, digits = COORD_PRECISION): number {
    const f = 10 ** digits;
    return Math.round(n * f) / f;
  }

  #canonicalize(): EventStormingBoard {
    const board = this.#board;
    const elements = new CodeUnitOrder(board.elements)
      .sorted()
      .map((el) => this.#roundNumbers(el) as EventStormingBoard["elements"][number]);
    const edges = new CodeUnitOrder(board.edges).sorted();
    return {
      ...board,
      config: this.#roundNumbers(board.config) as BoardConfig,
      elements,
      edges,
    };
  }

  #roundNumbers<T>(value: T): T {
    const path = this.#path;
    if (typeof value === "number") return BoardSerializer.#round(value) as unknown as T;
    if (!value || typeof value !== "object") return value;
    path.enter(value);
    let out: unknown;
    if (Array.isArray(value)) {
      out = value.map((v) => this.#roundNumbers(v));
    } else {
      const record: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        record[k] = this.#roundNumbers(v);
      }
      out = record;
    }
    path.leave(value);
    return out as T;
  }

  #stableStringify(value: unknown): string {
    const path = this.#path;
    const sortDeep = (v: unknown): unknown => {
      if (!v || typeof v !== "object") return v;
      path.enter(v);
      let out: unknown;
      if (Array.isArray(v)) {
        out = v.map(sortDeep);
      } else {
        const record: Record<string, unknown> = {};
        for (const key of Object.keys(v as Record<string, unknown>).sort()) {
          record[key] = sortDeep((v as Record<string, unknown>)[key]);
        }
        out = record;
      }
      path.leave(v);
      return out;
    };
    return JSON.stringify(sortDeep(value), null, 2) + "\n";
  }
}

export function createEmptyBoard(title = "Untitled Board"): EventStormingBoard {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    config: { title },
    elements: [],
    edges: [],
  };
}
