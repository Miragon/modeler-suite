import { DrawableRange } from "./drawable.js";
import { TimelineOrder } from "./layout.js";
import { isStickyElementType, type StickyElementType } from "./stickies.js";
import type { BoardElement, Coordinate, EventStormingBoard } from "./types.js";

export interface MoveDelta {
  readonly dx: number;
  readonly dy: number;
}

export interface TimelineSpread {
  /** Horizontal distance between neighbouring stickies in board pixels. */
  readonly gap?: number;
}

// The lane of each sticky kind in the classic row layout, top to bottom; command and aggregate
// share one.
const LANE_Y: Readonly<Record<StickyElementType, number>> = {
  readmodel: 120,
  actor: 220,
  command: 320,
  aggregate: 320,
  event: 420,
  policy: 520,
  external: 620,
  hotspot: 720,
};

/**
 * An Event Storming board and what it can do. The data stays the read-only `EventStormingBoard`
 * that files, Yjs and diagram-js read (`document`); every change returns a new `Board`.
 */
export class Board {
  private constructor(readonly document: EventStormingBoard) {}

  static of(document: EventStormingBoard): Board {
    return new Board(document);
  }

  element(id: string): BoardElement | undefined {
    return this.document.elements.find((element) => element.id === id);
  }

  /** The elements left to right, then top to bottom, then by id in UTF-16 code units. */
  timeline(): BoardElement[] {
    return new TimelineOrder(this.document.elements).sorted();
  }

  /** Throws an `UndrawableBoardError` for the first coordinate or size beyond ±1e38. */
  assertDrawable(): void {
    new DrawableRange(this.document.elements).assert();
  }

  /** The board with the element centred at `position`. */
  withElementAt(id: string, position: Coordinate): Board {
    const current = this.element(id);
    if (!current) throw new Error(`Element "${id}" not found.`);
    return this.withElementMovedBy(id, {
      dx: position.x - current.position.x,
      dy: position.y - current.position.y,
    });
  }

  /** The board with the element moved by a delta; the canvas is free, any finite target is valid. */
  withElementMovedBy(id: string, { dx, dy }: MoveDelta): Board {
    return this.#withElement(id, (element) => {
      const position = { x: element.position.x + dx, y: element.position.y + dy };
      if (element.elementType !== "drawing") return { ...element, position };
      // A drawing's points are absolute and `position` mirrors the first one: they move together.
      const points = element.points.map((point) => ({ x: point.x + dx, y: point.y + dy }));
      return { ...element, position, points };
    });
  }

  /** The board with a sticky of another kind, keeping its id, label, position and colour. */
  withStickyKind(id: string, kind: StickyElementType): Board {
    if (!isStickyElementType(kind)) {
      throw new Error(`withStickyKind cannot retype to "${kind as string}"; not a sticky kind.`);
    }
    return this.#withElement(id, (element) => {
      if (!isStickyElementType(element.elementType)) {
        throw new Error(
          `withStickyKind only applies to stickies; "${id}" is ${element.elementType}.`,
        );
      }
      // From the shared base fields only, so nothing kind-specific leaks across a retype.
      const { label, position, color } = element;
      return Board.#withoutUndefined({
        id,
        elementType: kind,
        label,
        position,
        color,
      }) as BoardElement;
    });
  }

  /** The board with the element's colour override (a CSS colour, typically a sticky fill's hex). */
  withColor(id: string, color: string): Board {
    return this.#withElement(id, (element) => ({ ...element, color }));
  }

  /** The board with the element back on its kind's default fill. */
  withoutColor(id: string): Board {
    return this.#withElement(id, ({ color: _removed, ...element }) => element as BoardElement);
  }

  /** The board with every sticky on its kind's lane, `x` kept; notes and drawings stay. */
  withRowsAligned(): Board {
    const elements = this.document.elements.map((element) =>
      isStickyElementType(element.elementType)
        ? { ...element, position: { x: element.position.x, y: LANE_Y[element.elementType] } }
        : element,
    );
    return new Board({ ...this.document, elements });
  }

  /** The board with its stickies spread evenly from the leftmost one, each `y` kept. */
  withTimelineSpread({ gap = 180 }: TimelineSpread = {}): Board {
    const stickies = this.timeline().filter((element) => isStickyElementType(element.elementType));
    if (stickies.length === 0) return this;
    const startX = Math.min(...stickies.map((element) => element.position.x));
    const targetX: ReadonlyMap<string, number> = new Map(
      stickies.map((element, index) => [element.id, startX + index * gap]),
    );
    const elements = this.document.elements.map((element) => {
      const x = targetX.get(element.id);
      return x === undefined ? element : { ...element, position: { x, y: element.position.y } };
    });
    return new Board({ ...this.document, elements });
  }

  /**
   * The fields of an element without the ones whose value is `undefined`
   * (exactOptionalPropertyTypes).
   */
  static #withoutUndefined<T extends object>(fields: T): T {
    return Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    ) as T;
  }

  #withElement(id: string, change: (element: BoardElement) => BoardElement): Board {
    if (!this.element(id)) throw new Error(`Element "${id}" not found.`);
    const elements = this.document.elements.map((element) =>
      element.id === id ? change(element) : element,
    );
    return new Board({ ...this.document, elements });
  }
}
