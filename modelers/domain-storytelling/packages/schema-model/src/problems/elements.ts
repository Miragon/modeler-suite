import { JsonChecks, type Place } from "./findings.js";
import { GroupNesting, NESTING_LIMIT } from "./nesting.js";

/**
 * The elements as egon-core's import checks them (`validateElements`, then
 * `validateRetainedGeometry` once it dropped the edges that dangle, then the depth of its groups).
 * Each finding here is a reason that import refuses the text on its own.
 */

const DOMAIN_STORY_PREFIX = "domainStory:";
const EDGE_PREFIXES = ["domainStory:activity", "domainStory:connection"] as const;
const SHAPE_PREFIXES = [
  "domainStory:actor",
  "domainStory:workObject",
  "domainStory:group",
  "domainStory:textAnnotation",
] as const;
const ANNOTATION_PREFIX = "domainStory:textAnnotation";

/** diagram-js names the canvas root with this prefix, so no element may take it. */
const RESERVED_ID_PREFIX = "__implicitroot";

const OPTIONAL_TEXT_PROPERTIES = ["name", "text", "pickedColor", "parent"] as const;

/** One element the file holds, and where its fields are written. */
interface ListedElement {
  readonly record: Record<string, unknown>;
  readonly place: Place;
}

/** An entry the file lists as an element, and where it is written. */
export interface ListedEntry {
  readonly value: unknown;
  readonly place: Place;
}

/** The checks of every entry the file lists as an element, each with where it is written. */
export class ElementChecks extends JsonChecks {
  constructor(private readonly entries: readonly ListedEntry[]) {
    super();
  }

  check(): void {
    const seen = new Set<string>();
    const listed: ListedElement[] = [];
    for (const { value, place } of this.entries) {
      if (!this.isRecord(value)) {
        place.error("element-unreadable", "An element is a JSON object.");
        continue;
      }
      const element = { record: value, place };
      listed.push(element);
      this.#idProblems(element, seen);
      this.#typeProblems(element);
      this.#propertyProblems(element);
      const { type } = value;
      if (ElementChecks.#isEdgeType(type)) this.#endProblems(element, type as string);
      else if (ElementChecks.#isShapeType(type)) this.#shapeGeometryProblems(element);
    }
    this.#retainedEdgeProblems(listed);
    this.#groupNestingProblems(listed);
  }

  static #isEdgeType(type: unknown): boolean {
    return typeof type === "string" && EDGE_PREFIXES.some((prefix) => type.startsWith(prefix));
  }

  static #isShapeType(type: unknown): boolean {
    return typeof type === "string" && SHAPE_PREFIXES.some((prefix) => type.startsWith(prefix));
  }

  static #edgeName(type: string): string {
    return type.startsWith("domainStory:activity") ? "activity" : "connection";
  }

  static #isNonEmptyText(value: unknown): value is string {
    return typeof value === "string" && value !== "";
  }

  #idProblems({ record, place }: ListedElement, seen: Set<string>): void {
    const { id } = record;
    if (!ElementChecks.#isNonEmptyText(id)) {
      place.error("id-missing", "The element has no id.", ["id"]);
    } else if (seen.has(id)) {
      place.error("id-duplicate", `The id "${id}" is used by another element.`, ["id"]);
    } else {
      seen.add(id);
      if (id.startsWith(RESERVED_ID_PREFIX)) {
        place.error(
          "id-reserved",
          `Ids starting with "${RESERVED_ID_PREFIX}" are kept for the canvas itself.`,
          ["id"],
        );
      } else if (id in Object.prototype) {
        place.error(
          "id-reserved",
          `"${id}" is a name every JavaScript object already has, so the canvas cannot take it as an id.`,
          ["id"],
        );
      }
    }
  }

  #typeProblems({ record, place }: ListedElement): void {
    const { type } = record;
    if (type === undefined || type === null || type === "") {
      place.error("type-missing", "The element has no type.");
    } else if (
      typeof type !== "string" ||
      !type.startsWith(DOMAIN_STORY_PREFIX) ||
      !(ElementChecks.#isEdgeType(type) || ElementChecks.#isShapeType(type))
    ) {
      place.error("type-unknown", `${JSON.stringify(type)} is not an element of a domain story.`, [
        "type",
      ]);
    }
  }

  #propertyProblems({ record, place }: ListedElement): void {
    for (const property of OPTIONAL_TEXT_PROPERTIES) {
      if (record[property] !== undefined && typeof record[property] !== "string") {
        place.error("property-unreadable", `${property} must be a text.`, [property]);
      }
    }
    const { children, number, multipleNumberAllowed } = record;
    if (
      children !== undefined &&
      (!Array.isArray(children) || !children.every((child) => typeof child === "string"))
    ) {
      place.error("property-unreadable", "children must be a list of ids.", ["children"]);
    }
    if (number !== undefined && number !== null && !this.isFiniteNumber(number)) {
      place.error("property-unreadable", "number must be a number.", ["number"]);
    }
    if (multipleNumberAllowed !== undefined && typeof multipleNumberAllowed !== "boolean") {
      place.error("property-unreadable", "multipleNumberAllowed must be true or false.", [
        "multipleNumberAllowed",
      ]);
    }
  }

  #endProblems({ record, place }: ListedElement, type: string): void {
    for (const end of ["source", "target"] as const) {
      if (!ElementChecks.#isNonEmptyText(record[end])) {
        place.error(`${end}-missing`, `The ${ElementChecks.#edgeName(type)} has no ${end}.`, [end]);
      }
    }
  }

  #shapeGeometryProblems({ record, place }: ListedElement): void {
    for (const axis of ["x", "y"] as const) {
      const position = record[axis];
      if (!this.isFiniteNumber(position)) {
        place.error(
          "position-unreadable",
          `${axis} must be a number, the element's place on the canvas.`,
          [axis],
        );
      } else if (!Number.isFinite(Math.fround(position))) {
        // The canvas places a shape through SVG's setTranslate, which takes a 32-bit float: egon-core's
        // import fails on a coordinate that rounds past it, although its validator takes any number.
        place.error(
          "position-outside-limits",
          `${axis} lies further out than the canvas places a shape, about ±3.4e38.`,
          [axis],
        );
      }
    }
    for (const side of ["width", "height"] as const) {
      const value = record[side];
      if (value !== undefined && (!this.isFiniteNumber(value) || value <= 0)) {
        place.error("size-unreadable", `${side} must be a number above 0.`, [side]);
      }
    }
    const legacyHeight = record["number"];
    if (
      String(record["type"]).startsWith(ANNOTATION_PREFIX) &&
      record["height"] === undefined &&
      this.isFiniteNumber(legacyHeight) &&
      legacyHeight <= 0
    ) {
      place.error(
        "size-unreadable",
        "An annotation without a height takes its number as the height, which must be above 0.",
        ["number"],
      );
    }
  }

  #isPoint(value: unknown): boolean {
    return (
      this.isRecord(value) && this.isFiniteNumber(value["x"]) && this.isFiniteNumber(value["y"])
    );
  }

  #waypointProblems({ record, place }: ListedElement, type: string): void {
    const { waypoints } = record;
    if (!Array.isArray(waypoints) || waypoints.length < 2) {
      place.error(
        "waypoints-unreadable",
        `The ${ElementChecks.#edgeName(type)} needs at least two waypoints, the points its line runs through.`,
        ["waypoints"],
      );
      return;
    }
    waypoints.forEach((waypoint: unknown, index) => {
      const original = this.isRecord(waypoint) ? waypoint["original"] : undefined;
      if (!this.#isPoint(waypoint) || (original !== undefined && !this.#isPoint(original))) {
        place.error("waypoints-unreadable", "A waypoint is an object with the numbers x and y.", [
          "waypoints",
          index,
        ]);
      }
    });
  }

  /** A group deeper than egon-core nests groups, at the `parent` that puts it there. */
  #groupNestingProblems(elements: readonly ListedElement[]): void {
    const placeOf = new Map(elements.map(({ record, place }) => [record, place]));
    for (const group of new GroupNesting(elements.map(({ record }) => record)).tooDeep()) {
      placeOf
        .get(group)
        ?.error(
          "group-nesting-outside-limits",
          `The group lies in ${JSON.stringify(group["parent"])} at nesting depth ${NESTING_LIMIT + 1}: groups nest at most ${NESTING_LIMIT} deep.`,
          ["parent"],
        );
    }
  }

  /**
   * An edge whose ends are both shapes of the story is drawn, so its line must read; an edge to
   * anything else is dropped on import with a warning, and its line never matters.
   */
  #retainedEdgeProblems(elements: readonly ListedElement[]): void {
    const shapeIds = new Set(
      elements
        .filter(({ record }) => !ElementChecks.#isEdgeType(record["type"]))
        .map(({ record }) => record["id"]),
    );
    for (const element of elements) {
      const { type, source, target } = element.record;
      if (ElementChecks.#isEdgeType(type) && shapeIds.has(source) && shapeIds.has(target)) {
        this.#waypointProblems(element, type as string);
      }
    }
  }
}
