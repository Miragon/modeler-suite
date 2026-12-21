import type { Box, ElementId, Point } from "@miragon/c4-schema-model";
import { LABEL_SIZE } from "./autoLayout.js";
import { Rect, Coordinate, Polyline } from "./geometry.js";

export interface DrawnRelationship {
  readonly key: string;
  readonly sourceId: ElementId;
  readonly destinationId: ElementId;
}

export interface RelationshipGeometry {
  readonly vertices: Map<string, readonly Point[]>;
  readonly routes: Map<string, readonly Point[]>;
  readonly labelBoxes: Map<string, Box>;
}

/** Between two labels. */
const LABEL_GAP = 8;
/**
 * The most a drawn label covers, centred on its slot: the renderer's `LABEL_REACH`, to which a
 * label's ground grows before its text is cut. The bends of a fan keep this far apart, since the
 * layout reads no text and so cannot know how far a label grows.
 */
const LABEL_REACH = { width: 240, height: 72 } as const;
/** A label slides along its line between a quarter and three quarters of the way, in twentieths. */
const SLIDE_FIRST_STEP = 5;
const SLIDE_LAST_STEP = 15;
const SLIDE_STEPS = 20;

/** The lines and labels of relationships between one set of element boxes. */
export class RelationshipRoutes {
  readonly #boxes: ReadonlyMap<string, Box>;

  constructor(boxes: ReadonlyMap<string, Box>) {
    this.#boxes = boxes;
  }

  /**
   * The user's vertices in every mode, never dagre's bends, so pinning changes no line (SPEC 4.3).
   * A pair's several lines without vertices fan out with one unstored bend each. A label sits
   * halfway (a fanned one at its bend), or as near as it clears earlier labels and strangers; no
   * text is read, so a rename moves no label.
   */
  geometry(
    relationships: readonly DrawnRelationship[],
    stored: ReadonlyMap<string, readonly Point[]>,
  ): RelationshipGeometry {
    const boxes = this.#boxes;
    const drawn: DrawnRelationship[] = [];
    const vertices = new Map<string, readonly Point[]>();
    for (const relationship of relationships) {
      if (vertices.has(relationship.key)) continue;
      if (!boxes.has(relationship.sourceId) || !boxes.has(relationship.destinationId)) continue;
      drawn.push(relationship);
      vertices.set(relationship.key, stored.get(relationship.key) ?? []);
    }
    const routes = this.#fannedRoutes(drawn, vertices);
    const labelBoxes = this.#placedLabels(drawn, vertices, routes);
    return { vertices, routes, labelBoxes };
  }

  /**
   * One bend per line, halfway across the gap, bends a label's reach and a gap apart (in height
   * across, in width up or down), so no line runs through another's label. An odd count keeps its
   * middle line straight.
   */
  #fannedRoutes(
    drawn: readonly DrawnRelationship[],
    vertices: ReadonlyMap<string, readonly Point[]>,
  ): Map<string, readonly Point[]> {
    const boxes = this.#boxes;
    const routes = new Map<string, readonly Point[]>();
    const pairs = new Map<string, DrawnRelationship[]>();
    for (const relationship of drawn) {
      const own = vertices.get(relationship.key) ?? [];
      routes.set(relationship.key, own);
      if (own.length > 0 || relationship.sourceId === relationship.destinationId) continue;
      const pair = JSON.stringify(RelationshipRoutes.#endsInOrder(relationship));
      const lines = pairs.get(pair);
      if (lines) lines.push(relationship);
      else pairs.set(pair, [relationship]);
    }
    for (const lines of pairs.values()) {
      const [first] = lines;
      if (!first || lines.length < 2) continue;
      const [lowId, highId] = RelationshipRoutes.#endsInOrder(first);
      const low = boxes.get(lowId);
      const high = boxes.get(highId);
      if (!low || !high) continue;
      const from = new Rect(low).centre();
      const to = new Rect(high).centre();
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length === 0) continue;
      const direction = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
      const normal = { x: -direction.y, y: direction.x };
      const start = new Rect(low).dockOnBox(to);
      const end = new Rect(high).dockOnBox(from);
      const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
      const spacing =
        Math.abs(direction.x) >= Math.abs(direction.y)
          ? (LABEL_REACH.height + LABEL_GAP) / Math.abs(direction.x)
          : (LABEL_REACH.width + LABEL_GAP) / Math.abs(direction.y);
      lines.forEach((line, index) => {
        const offset = index - (lines.length - 1) / 2;
        if (offset === 0) return;
        const bend = {
          x: new Coordinate(middle.x + normal.x * offset * spacing).rounded(),
          y: new Coordinate(middle.y + normal.y * offset * spacing).rounded(),
        };
        if (!RelationshipRoutes.#contains(low, bend) && !RelationshipRoutes.#contains(high, bend))
          routes.set(line.key, [bend]);
      });
    }
    return routes;
  }

  /** The ends of a pair in one order whichever way a line runs, so A -> B and B -> A share a fan. */
  static #endsInOrder(relationship: DrawnRelationship): [ElementId, ElementId] {
    const { sourceId, destinationId } = relationship;
    return sourceId < destinationId ? [sourceId, destinationId] : [destinationId, sourceId];
  }

  #placedLabels(
    drawn: readonly DrawnRelationship[],
    vertices: ReadonlyMap<string, readonly Point[]>,
    routes: ReadonlyMap<string, readonly Point[]>,
  ): Map<string, Box> {
    const boxes = this.#boxes;
    const labelBoxes = new Map<string, Box>();
    for (const relationship of drawn) {
      const source = boxes.get(relationship.sourceId);
      const destination = boxes.get(relationship.destinationId);
      if (!source || !destination) continue;
      const route = routes.get(relationship.key) ?? [];
      if (relationship.sourceId === relationship.destinationId && route.length === 0) {
        labelBoxes.set(
          relationship.key,
          RelationshipRoutes.#labelBoxAt({
            x: new Rect(source).right() + LABEL_SIZE.width / 2,
            y: new Rect(source).centre().y,
          }),
        );
        continue;
      }
      const strangers = [...boxes]
        .filter(([id]) => id !== relationship.sourceId && id !== relationship.destinationId)
        .map(([, box]) => box);
      const path = new Rect(source).dockedPath(destination, route);
      // The fan keeps its bends apart, not the halfway points of its lines: those drift towards
      // each other where a diagonal pair's two segments differ in length.
      const fanned = route.length > 0 && (vertices.get(relationship.key) ?? []).length === 0;
      const anchor = fanned ? RelationshipRoutes.#fractionAt(path, 1) : 0.5;
      labelBoxes.set(
        relationship.key,
        RelationshipRoutes.#slidLabel(path, anchor, [...labelBoxes.values()], strangers),
      );
    }
    return labelBoxes;
  }

  /** Where the label of a line without a fan sits: halfway, or slid as `geometry` slides it. */
  static labelSlotOn(
    path: readonly Point[],
    labels: readonly Box[],
    strangers: readonly Box[],
  ): Box {
    return RelationshipRoutes.#slidLabel(path, 0.5, labels, strangers);
  }

  /** How far along `path` its point at `index` lies, as a fraction of the whole length. */
  static #fractionAt(path: readonly Point[], index: number): number {
    let before = 0;
    let total = 0;
    for (let at = 1; at < path.length; at++) {
      const from = path[at - 1];
      const to = path[at];
      if (!from || !to) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      total += length;
      if (at <= index) before += length;
    }
    return total === 0 ? 0.5 : before / total;
  }

  /**
   * The first spot along the route, nearest `anchor` first, where the label clears the labels
   * placed before it by a gap and every stranger; where none does, the spot that covers least.
   */
  static #slidLabel(
    path: readonly Point[],
    anchor: number,
    labels: readonly Box[],
    strangers: readonly Box[],
  ): Box {
    const spots = new Set<number>([anchor]);
    for (let step = SLIDE_FIRST_STEP; step <= SLIDE_LAST_STEP; step++)
      spots.add(step / SLIDE_STEPS);
    const ordered = [...spots].sort(
      (left, right) => Math.abs(left - anchor) - Math.abs(right - anchor) || left - right,
    );
    let best: Box | undefined;
    let bestCover = Number.POSITIVE_INFINITY;
    for (const spot of ordered) {
      const box = RelationshipRoutes.#labelBoxAt(new Polyline(path).pointAlong(spot));
      const cover =
        RelationshipRoutes.#coverOf(box, labels, LABEL_GAP / 2) +
        RelationshipRoutes.#coverOf(box, strangers, 0);
      if (cover === 0) return box;
      if (cover < bestCover) {
        best = box;
        bestCover = cover;
      }
    }
    return best ?? RelationshipRoutes.#labelBoxAt(new Polyline(path).pointAlong(anchor));
  }

  /** The area of `box`, grown by `clearance`, that the others cover. */
  static #coverOf(box: Box, others: readonly Box[], clearance: number): number {
    let cover = 0;
    for (const other of others) {
      if (!new Rect(box).overlaps(other, clearance)) continue;
      const width =
        Math.min(box.x + box.width + clearance, other.x + other.width) -
        Math.max(box.x - clearance, other.x);
      const height =
        Math.min(box.y + box.height + clearance, other.y + other.height) -
        Math.max(box.y - clearance, other.y);
      cover += Math.max(width, 0) * Math.max(height, 0);
    }
    return cover;
  }

  static #contains(box: Box, point: Point): boolean {
    return (
      point.x >= box.x &&
      point.x <= box.x + box.width &&
      point.y >= box.y &&
      point.y <= box.y + box.height
    );
  }

  static #labelBoxAt(anchor: Point): Box {
    return {
      x: new Coordinate(anchor.x - LABEL_SIZE.width / 2).rounded(),
      y: new Coordinate(anchor.y - LABEL_SIZE.height / 2).rounded(),
      width: LABEL_SIZE.width,
      height: LABEL_SIZE.height,
    };
  }
}
