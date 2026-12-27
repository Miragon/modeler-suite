/**
 * The canvas places shapes with 32-bit SVG transforms, which overflow near 3.4e38 and would make
 * an import throw half-way; 1e38 leaves room for a corner half a note's size beyond its centre.
 */
export const LARGEST_DRAWABLE_NUMBER = 1e38;

const DRAWABLE_RANGE = `±${LARGEST_DRAWABLE_NUMBER.toExponential().replace("e+", "e")}`;

/** A board with a coordinate or size the canvas cannot draw (beyond ±1e38). */
export class UndrawableBoardError extends RangeError {
  override readonly name = "UndrawableBoardError";

  constructor(
    readonly elementId: string,
    /** Where the number sits in the element: `position.x`, `points[2].y`, `size.width`. */
    readonly field: string,
    readonly value: number,
  ) {
    super(
      `Element ${elementId}: ${field} ${value} lies beyond ${DRAWABLE_RANGE}, more than the canvas can draw.`,
    );
  }
}

type Fields = Readonly<Record<string, unknown>>;

/** The check that every coordinate and size of a board lies within what the canvas can draw. */
export class DrawableRange {
  readonly #elements: unknown;

  /** Takes elements the schema has not checked yet too. */
  constructor(elements: unknown) {
    this.#elements = elements;
  }

  static #isFields(value: unknown): value is Fields {
    return typeof value === "object" && value !== null;
  }

  static *#pairOf(
    path: string,
    value: unknown,
    keys: readonly [string, string],
  ): Generator<readonly [string, unknown]> {
    if (!DrawableRange.#isFields(value)) return;
    for (const key of keys) yield [`${path}.${key}`, value[key]];
  }

  static *#numbersOf(element: Fields): Generator<readonly [string, unknown]> {
    const { elementType, position, points, size } = element;
    yield* DrawableRange.#pairOf("position", position, ["x", "y"]);
    if (elementType === "drawing" && Array.isArray(points)) {
      const pointList: readonly unknown[] = points;
      for (const [index, point] of pointList.entries()) {
        yield* DrawableRange.#pairOf(`points[${index}]`, point, ["x", "y"]);
      }
    }
    if (elementType === "note") yield* DrawableRange.#pairOf("size", size, ["width", "height"]);
  }

  /**
   * Throws an `UndrawableBoardError` for the first coordinate or size beyond ±1e38. An element
   * without an id to name is left to the schema.
   */
  assert(): void {
    if (!Array.isArray(this.#elements)) return;
    const elementList: readonly unknown[] = this.#elements;
    for (const element of elementList) {
      if (!DrawableRange.#isFields(element)) continue;
      const { id } = element;
      if (typeof id !== "string" || id === "") continue;
      for (const [field, value] of DrawableRange.#numbersOf(element)) {
        // Negated so that NaN, which a board built in code can hold, is refused as well.
        if (typeof value === "number" && !(Math.abs(value) <= LARGEST_DRAWABLE_NUMBER)) {
          throw new UndrawableBoardError(id, field, value);
        }
      }
    }
  }
}
