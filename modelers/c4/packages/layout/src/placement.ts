/*
 * Placement of the elements a pinned view has no stored box for (SPEC 4.3). A free place keeps its
 * distance from every box and stays out of foreign frames; a place in the clear also keeps its
 * lines and labels off other boxes, and a roomy one keeps its frames off strangers. The order of
 * preference is in the modeler's CLAUDE.md ("Pinning").
 */
import type { Box, ElementId, Point, Size } from "@miragon/c4-schema-model";
import type { ClusterKey, ClusterTree } from "./clusters.js";
import { CAPTION_BAND, FRAME_PADDING, type Frame, Frames } from "./frames.js";
import { Rect, Coordinate, Polyline } from "./geometry.js";
import { type DrawnRelationship, RelationshipRoutes } from "./relationships.js";
import { HORIZONTAL_GAP, ItemSlots, LABEL_MARGIN, SEARCH_STEP, VERTICAL_GAP } from "./slots.js";

/** Half the narrower gap: a new box keeps it from every box but the neighbour it was put next to. */
const CLEARANCE = VERTICAL_GAP / 2;
const MAX_ANCHORS = 16;
const MIN_ROW_WIDTH = 4 * (240 + HORIZONTAL_GAP);
const MAX_ROW_STEPS = 10_000;
/** A line in the clear passes another box or label at least this far off, so it never grazes one. */
const LINE_CLEARANCE = 8;
/**
 * A frame a new box grows keeps this far from what it does not hold, as the box keeps from a box:
 * a stranger on a frame's edge reads as one of its members.
 */
const FRAME_ROOM = CLEARANCE;

/**
 * A place for a box: not free or not in the clear (`taken`), in the clear with a frame it grows
 * coming within `FRAME_ROOM` of a stranger or the box too close to a frame it does not belong to
 * (`cramped`), or in the clear with room (`roomy`).
 */
type ClearPlace = "taken" | "cramped" | "roomy";

interface Candidate {
  readonly box: Box;
  readonly distance: number;
}

export interface PlacementItem {
  /** An element id, or a leaf boundary's cluster key. */
  readonly key: string;
  readonly size: Size;
  /** Taken before any slot while nothing covers it: where the item was drawn before. */
  readonly preferred?: Box | undefined;
}

export interface PlacementContext {
  readonly tree: ClusterTree;
  readonly relationships: readonly {
    readonly key?: string;
    readonly sourceId: ElementId;
    readonly destinationId: ElementId;
  }[];
  /** The stored vertices by relationship key, which the lines already drawn run through. */
  readonly vertices?: ReadonlyMap<string, readonly Point[]>;
}

/** The lines and labels drawn between the placed elements: what a place in the clear keeps off. */
interface DrawnLines {
  readonly paths: readonly (readonly Point[])[];
  readonly labels: readonly Box[];
}

/** What one item's search for a place in the clear tests every candidate against. */
interface Surroundings {
  readonly key: string;
  readonly neighbours: readonly Box[];
  /** The other elements, nearest the first neighbour first: a line meets those first. */
  readonly others: readonly Box[];
  /** Every box and every frame the item does not belong to, which it keeps its clearance from. */
  readonly obstacles: readonly Box[];
  /** The frames the item does not belong to. */
  readonly foreignFrames: readonly Box[];
}

interface Row {
  readonly left: number;
  readonly limit: number;
  y: number;
  cursor: number;
  height: number;
}

export class Placement {
  private readonly emptyAtStart: boolean;
  private readonly adjacent = new Map<string, string[]>();
  private frames: Map<ClusterKey, Frame>;
  private row: Row | undefined;
  private drawn: DrawnLines | undefined;

  constructor(
    private readonly boxes: Map<string, Box>,
    private readonly context: PlacementContext,
  ) {
    this.emptyAtStart = boxes.size === 0;
    this.frames = new Frames(context.tree).derive(boxes);
    for (const { sourceId, destinationId } of context.relationships) {
      if (sourceId === destinationId) continue;
      this.adjacent.set(sourceId, [...(this.adjacent.get(sourceId) ?? []), destinationId]);
      this.adjacent.set(destinationId, [...(this.adjacent.get(destinationId) ?? []), sourceId]);
    }
  }

  /** No clearance: the item already stood there, so keeping it there moves nothing. */
  atPreferred(item: PlacementItem): boolean {
    const preferred = item.preferred;
    if (!preferred) return false;
    const box = { x: preferred.x, y: preferred.y, ...item.size };
    if (!this.isClear(item.key, box, 0) || !this.growsFramesFreely(item.key, box)) return false;
    this.put(item.key, box);
    return true;
  }

  besideNeighbours(item: PlacementItem): boolean {
    return this.besideAny(item, this.neighbours(item.key));
  }

  besideNeighboursInTheClear(item: PlacementItem): boolean {
    const surroundings = this.surroundings(item.key);
    if (!surroundings) return false;
    for (const anchor of surroundings.neighbours) {
      for (const candidate of new ItemSlots(item.size).beside(anchor)) {
        if (this.placeInTheClear(candidate, surroundings) === "roomy") {
          this.put(item.key, candidate);
          return true;
        }
      }
    }
    return false;
  }

  /**
   * The place in the clear nearest the first placed neighbour with a label's room to each: beside
   * a neighbour or a sibling, else on the grid ring by ring. The nearest roomy place wins, else
   * the nearest cramped one.
   */
  nearNeighboursInTheClear(item: PlacementItem): boolean {
    const surroundings = this.surroundings(item.key);
    const anchor = surroundings?.neighbours[0];
    if (!surroundings || !anchor) return false;
    const middle = new Rect(anchor).centre();
    let roomy: Candidate | undefined;
    let cramped: Candidate | undefined;
    const consider = (box: Box): void => {
      const distance = Polyline.distance(new Rect(box).centre(), middle);
      if (roomy && distance >= roomy.distance) return;
      if (!Placement.#roomForLabels(box, surroundings.neighbours)) return;
      const place = this.placeInTheClear(box, surroundings);
      if (place === "roomy") roomy = { box, distance };
      if (place !== "taken" && (!cramped || distance < cramped.distance)) {
        cramped = { box, distance };
      }
    };
    for (const slotAnchor of [...surroundings.neighbours, ...this.siblingAnchors(item)]) {
      for (const slot of new ItemSlots(item.size).beside(slotAnchor)) consider(slot);
    }
    const start = {
      x: new Coordinate(middle.x - item.size.width / 2).onGrid(),
      y: new Coordinate(middle.y - item.size.height / 2).onGrid(),
    };
    const window = this.searchWindow(item.size);
    const slots = new ItemSlots(item.size);
    const rings = window ? slots.ringsToCover(start, window) : 0;
    for (let ring = 1; window && ring <= rings; ring++) {
      if (roomy && ring * SEARCH_STEP > roomy.distance) break;
      for (const box of slots.onRing(start, ring)) if (new Rect(box).within(window)) consider(box);
    }
    const best = roomy ?? cramped;
    if (!best) return false;
    this.put(item.key, best.box);
    return true;
  }

  /** Inside a frame, the members it already holds are the next best neighbours. */
  besideSiblings(item: PlacementItem): boolean {
    return this.besideAny(item, this.siblingAnchors(item));
  }

  private siblingAnchors(item: PlacementItem): Box[] {
    const anchors: Box[] = [];
    for (const key of this.context.tree.ancestors(item.key)) {
      const cluster = this.context.tree.clusters.get(key);
      if (!cluster) continue;
      const boxes = [
        ...[...cluster.members, ...cluster.elements].map((id) => this.boxes.get(id)),
        ...cluster.children.map((child) => this.frames.get(child)?.frame),
      ];
      for (const box of boxes) {
        if (box && !anchors.includes(box)) anchors.push(box);
      }
    }
    return anchors.slice(0, MAX_ANCHORS);
  }

  inRow(item: PlacementItem): void {
    const row = this.row ?? this.startRow();
    this.row = row;
    for (let step = 0; step < MAX_ROW_STEPS; step++) {
      if (row.cursor > row.left && row.cursor + item.size.width > row.left + row.limit) {
        row.y = new Coordinate(row.y + row.height + VERTICAL_GAP).ceiledToGrid();
        row.cursor = row.left;
        row.height = 0;
      }
      const candidate = { x: row.cursor, y: row.y, ...item.size };
      row.cursor = new Coordinate(row.cursor + item.size.width + HORIZONTAL_GAP).ceiledToGrid();
      if (this.isFree(item.key, candidate)) {
        row.height = Math.max(row.height, item.size.height);
        this.put(item.key, candidate);
        return;
      }
    }
    const content = this.content();
    this.put(item.key, {
      x: content ? new Coordinate(content.x).flooredToGrid() : 0,
      y: content ? new Coordinate(new Rect(content).bottom() + VERTICAL_GAP).ceiledToGrid() : 0,
      ...item.size,
    });
  }

  private besideAny(item: PlacementItem, anchors: readonly Box[]): boolean {
    for (const anchor of anchors) {
      for (const candidate of new ItemSlots(item.size).beside(anchor)) {
        if (this.fits(item.key, candidate)) {
          this.put(item.key, candidate);
          return true;
        }
      }
    }
    return false;
  }

  private fits(key: string, candidate: Box): boolean {
    return this.isFree(key, candidate) && this.growsFramesFreely(key, candidate);
  }

  /** `isFree`, the lines, then the frames, the dearest test, for one item's surroundings. */
  private placeInTheClear(candidate: Box, surroundings: Surroundings): ClearPlace {
    if (!this.emptyAtStart && candidate.x === 0 && candidate.y === 0) return "taken";
    for (const obstacle of surroundings.obstacles) {
      if (new Rect(candidate).overlaps(obstacle, CLEARANCE)) return "taken";
    }
    if (!this.inTheClear(candidate, surroundings.neighbours, surroundings.others)) return "taken";
    const growth = this.frameGrowth(surroundings.key, candidate);
    if (growth !== "roomy") return growth;
    return this.roomFromForeignFrames(candidate, surroundings) ? "roomy" : "cramped";
  }

  /** A stranger close to a frame reads as its member, a label across its edge as neither. */
  private roomFromForeignFrames(candidate: Box, surroundings: Surroundings): boolean {
    const frames = surroundings.foreignFrames;
    if (frames.length === 0) return true;
    if (!Placement.#roomForLabels(candidate, frames)) return false;
    const labels = this.drawnLines().labels;
    for (const neighbour of surroundings.neighbours) {
      const strangers = surroundings.others.filter((other) => other !== neighbour);
      const path = new Rect(neighbour).dockedPath(candidate, []);
      const label = RelationshipRoutes.labelSlotOn(path, labels, strangers);
      if (frames.some((frame) => new Rect(label).nearEdgeOf(frame, LABEL_MARGIN))) return false;
    }
    return true;
  }

  /** Undefined for an item without a placed neighbour: it has no line to keep clear. */
  private surroundings(key: string): Surroundings | undefined {
    const neighbours = this.neighbours(key);
    const [anchor] = neighbours;
    if (!anchor) return undefined;
    const middle = new Rect(anchor).centre();
    const others = this.elementBoxes(key)
      .map((box) => ({ box, distance: Polyline.distance(new Rect(box).centre(), middle) }))
      .sort((first, second) => first.distance - second.distance)
      .map(({ box }) => box);
    const own = new Set(this.context.tree.ancestors(key));
    const foreignFrames: Box[] = [];
    for (const [cluster, frame] of this.frames) {
      if (cluster === key || own.has(cluster) || this.lists(cluster, key)) continue;
      foreignFrames.push(frame.frame);
    }
    const obstacles = [...this.boxes.values(), ...foreignFrames];
    return { key, neighbours, others, obstacles, foreignFrames };
  }

  /**
   * The lines from the box to its placed neighbours cross no other element and no label, and no
   * line or label already drawn runs over the box: a line through a stranger reads as its own.
   */
  private inTheClear(candidate: Box, neighbours: readonly Box[], others: readonly Box[]): boolean {
    const drawn = this.drawnLines();
    for (const neighbour of neighbours) {
      const from = new Rect(neighbour).dockOnBox(new Rect(candidate).centre());
      const to = new Rect(candidate).dockOnBox(new Rect(neighbour).centre());
      for (const other of others) {
        if (other === neighbour) continue;
        if (new Rect(other).crossedBy(from, to, LINE_CLEARANCE)) return false;
      }
      for (const label of drawn.labels) {
        if (new Rect(label).crossedBy(from, to, LINE_CLEARANCE)) return false;
      }
    }
    for (const label of drawn.labels) {
      if (new Rect(candidate).overlaps(label, LINE_CLEARANCE)) return false;
    }
    for (const path of drawn.paths) {
      for (let index = 1; index < path.length; index++) {
        const from = path[index - 1];
        const to = path[index];
        if (from && to && new Rect(candidate).crossedBy(from, to, LINE_CLEARANCE)) return false;
      }
    }
    return true;
  }

  private elementBoxes(except?: string): Box[] {
    const boxes: Box[] = [];
    for (const [key, box] of this.boxes) {
      if (key !== except && !this.context.tree.clusters.has(key)) boxes.push(box);
    }
    return boxes;
  }

  private drawnLines(): DrawnLines {
    if (this.drawn) return this.drawn;
    const elements = new Map<string, Box>();
    for (const [key, box] of this.boxes) {
      if (!this.context.tree.clusters.has(key)) elements.set(key, box);
    }
    const relationships: DrawnRelationship[] = this.context.relationships.map(
      (relationship, index) => ({
        key: relationship.key ?? `${index}`,
        sourceId: relationship.sourceId,
        destinationId: relationship.destinationId,
      }),
    );
    const { routes, labelBoxes } = new RelationshipRoutes(elements).geometry(
      relationships,
      this.context.vertices ?? new Map(),
    );
    const paths: Point[][] = [];
    for (const relationship of relationships) {
      const route = routes.get(relationship.key);
      const source = elements.get(relationship.sourceId);
      const destination = elements.get(relationship.destinationId);
      if (!route || !source || !destination || source === destination) continue;
      paths.push(new Rect(source).dockedPath(destination, route));
    }
    this.drawn = { paths, labels: [...labelBoxes.values()] };
    return this.drawn;
  }

  /** The content plus the item and two gaps on every side: a label clears a frame's edge in that. */
  private searchWindow(size: Size): Box | undefined {
    const content = this.content();
    if (!content) return undefined;
    const across = size.width + 2 * HORIZONTAL_GAP;
    const along = size.height + 2 * VERTICAL_GAP;
    return {
      x: content.x - across,
      y: content.y - along,
      width: content.width + 2 * across,
      height: content.height + 2 * along,
    };
  }

  private neighbours(key: string): Box[] {
    const anchors: Box[] = [];
    for (const other of this.adjacent.get(key) ?? []) {
      const box = this.boxes.get(other);
      if (box && !anchors.includes(box)) anchors.push(box);
      if (anchors.length === MAX_ANCHORS) break;
    }
    return anchors;
  }

  private isFree(key: string, candidate: Box): boolean {
    if (!this.emptyAtStart && candidate.x === 0 && candidate.y === 0) return false;
    return this.isClear(key, candidate, CLEARANCE);
  }

  private isClear(key: string, candidate: Box, clearance: number): boolean {
    for (const box of this.boxes.values()) {
      if (new Rect(candidate).overlaps(box, clearance)) return false;
    }
    const own = new Set(this.context.tree.ancestors(key));
    for (const [cluster, frame] of this.frames) {
      if (cluster === key || own.has(cluster) || this.lists(cluster, key)) continue;
      if (new Rect(candidate).overlaps(frame.frame, clearance)) return false;
    }
    return true;
  }

  /** The frames around the item grow with it; they may not reach a box or a frame they did not reach before. */
  private growsFramesFreely(key: string, candidate: Box): boolean {
    return this.frameGrowth(key, candidate) !== "taken";
  }

  /**
   * How the frames around the item grow with it: over a box or a frame they did not reach before
   * (`taken`), within `FRAME_ROOM` of one they did not come that close to (`cramped`), or `roomy`.
   */
  private frameGrowth(key: string, candidate: Box): ClearPlace {
    let growth: ClearPlace = "roomy";
    let inner = candidate;
    for (const cluster of this.context.tree.ancestors(key)) {
      const before = this.frames.get(cluster);
      const grown = new Rect(Rect.unionOf([before?.content, inner]) ?? inner).outset(
        FRAME_PADDING,
        CAPTION_BAND,
      );
      const reaches = (box: Box, room: number): boolean =>
        new Rect(grown).overlaps(box, room) &&
        !(before && new Rect(before.frame).overlaps(box, room));
      for (const [other, box] of this.boxes) {
        if (this.isInside(other, cluster)) continue;
        if (reaches(box, 0)) return "taken";
        if (growth === "roomy" && reaches(box, FRAME_ROOM)) growth = "cramped";
      }
      for (const [other, frame] of this.frames) {
        if (this.related(other, cluster)) continue;
        if (reaches(frame.frame, 0)) return "taken";
        if (growth === "roomy" && reaches(frame.frame, FRAME_ROOM)) growth = "cramped";
      }
      inner = grown;
    }
    return growth;
  }

  private isInside(key: string, cluster: ClusterKey): boolean {
    return (
      key === cluster ||
      this.lists(cluster, key) ||
      this.context.tree.ancestors(key).includes(cluster)
    );
  }

  private related(first: ClusterKey, second: ClusterKey): boolean {
    return (
      first === second ||
      this.context.tree.ancestors(first).includes(second) ||
      this.context.tree.ancestors(second).includes(first)
    );
  }

  private lists(cluster: ClusterKey, key: string): boolean {
    return this.context.tree.clusters.get(cluster)?.members.includes(key) === true;
  }

  private put(key: string, box: Box): void {
    this.boxes.set(key, box);
    this.frames = new Frames(this.context.tree).derive(this.boxes);
    this.drawn = undefined;
  }

  private content(): Box | undefined {
    return Rect.unionOf([
      ...this.boxes.values(),
      ...[...this.frames.values()].map((frame) => frame.frame),
    ]);
  }

  private startRow(): Row {
    const content = this.content();
    if (!content) return { left: 0, limit: MIN_ROW_WIDTH, y: 0, cursor: 0, height: 0 };
    const left = new Coordinate(content.x).flooredToGrid();
    return {
      left,
      limit: Math.max(MIN_ROW_WIDTH, new Rect(content).right() - left),
      y: new Coordinate(new Rect(content).bottom() + VERTICAL_GAP).ceiledToGrid(),
      cursor: left,
      height: 0,
    };
  }

  /**
   * Puts a box for every item into `boxes`, an item already there keeping its own: preferred boxes
   * first, then roomy slots beside a neighbour, then in order the nearest clear place or a free slot.
   */
  static placeItems(
    boxes: Map<string, Box>,
    items: readonly PlacementItem[],
    context: PlacementContext,
  ): void {
    const placement = new Placement(boxes, context);
    let remaining = items
      .filter(
        (item, index) =>
          !boxes.has(item.key) && items.findIndex((other) => other.key === item.key) === index,
      )
      .filter((item) => !placement.atPreferred(item));
    while (remaining.length > 0) {
      let progressed = true;
      while (progressed) {
        progressed = false;
        remaining = remaining.filter((item) => {
          const placed = placement.besideNeighboursInTheClear(item);
          if (placed) progressed = true;
          return !placed;
        });
      }
      const next = remaining.shift();
      if (next) {
        if (
          !placement.nearNeighboursInTheClear(next) &&
          !placement.besideNeighbours(next) &&
          !placement.besideSiblings(next)
        ) {
          placement.inRow(next);
        }
      }
    }
  }

  /** Each neighbour keeps a label's room from the box, across the gap or above and below it. */
  static #roomForLabels(box: Box, neighbours: readonly Box[]): boolean {
    return neighbours.every((neighbour) => {
      const across = Math.max(
        neighbour.x - new Rect(box).right(),
        box.x - new Rect(neighbour).right(),
      );
      const along = Math.max(
        neighbour.y - new Rect(box).bottom(),
        box.y - new Rect(neighbour).bottom(),
      );
      return across >= HORIZONTAL_GAP || along >= VERTICAL_GAP;
    });
  }
}
