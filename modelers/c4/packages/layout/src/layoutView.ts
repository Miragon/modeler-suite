import type { Box, ElementId, Size } from "@miragon/c4-schema-model";
import { DagreLayout } from "./autoLayout.js";
import { type ClusterTree, Clusters } from "./clusters.js";
import { EMPTY_BOUNDARY_SIZE, Frames } from "./frames.js";
import { Rect } from "./geometry.js";
import { type PlacementContext, type PlacementItem, Placement } from "./placement.js";
import { type DrawnRelationship, RelationshipRoutes } from "./relationships.js";
import type { LayoutInput, ViewGeometry } from "./types.js";

/** The size of a Box, the default shape of every kind but people (SPEC 6.2). */
const FALLBACK_SIZE: Size = { width: 240, height: 160 };
/** Structurizr draws the title below the diagram at the bottom left (R-JSON §2.8). */
const TITLE_GAP = 32;

/**
 * Dagre for a view without stored boxes, `placeUnplaced` for the rest; pure and deterministic. The
 * input holds no text, so a rename or a new description never moves anything (SPEC 4.3).
 */
export function layoutView(input: LayoutInput): ViewGeometry {
  const layout = new ViewLayout(input);
  const { tree, elements } = layout;
  const relationships = layout.drawnRelationships(new Set(elements));
  const context: PlacementContext = { tree, relationships, vertices: input.stored.relationships };
  const boxes = new Map<string, Box>();
  const placed = new Set<ElementId>();
  for (const id of elements) {
    const stored = input.stored.elements.get(id);
    if (!stored || !Number.isFinite(stored.x) || !Number.isFinite(stored.y)) continue;
    boxes.set(id, { x: stored.x, y: stored.y, ...layout.sizeOf(id) });
    placed.add(id);
  }
  const unplaced = elements.filter((id) => !placed.has(id));
  if (placed.size === 0) {
    layout.laidOutAutomatically(boxes, relationships, context);
  } else {
    const items = unplaced.map((id) => ({ key: id, size: layout.sizeOf(id) }));
    const leaves = layout.leafBoundaryItems(() => layout.automaticBoxes(relationships));
    Placement.placeItems(boxes, [...items, ...leaves], context);
  }
  const frames = new Frames(tree).derive(boxes);
  const elementBoxes = new Map<ElementId, Box>();
  for (const id of elements) {
    const box = boxes.get(id);
    if (box) elementBoxes.set(id, box);
  }
  const { vertices, routes, labelBoxes } = new RelationshipRoutes(elementBoxes).geometry(
    relationships,
    input.stored.relationships,
  );
  const boundaries = new Map<ElementId, Box>();
  const groups = new Map<string, Box>();
  for (const cluster of tree.clusters.values()) {
    const frame = frames.get(cluster.key)?.frame;
    if (!frame) continue;
    (cluster.kind === "boundary" ? boundaries : groups).set(cluster.frameKey, frame);
  }
  const frameBoxes = [...boundaries.values(), ...groups.values()];
  return {
    boxes: elementBoxes,
    placed,
    vertices,
    routes,
    boundaries,
    groups,
    labelBoxes,
    title: ViewLayout.titleAnchor(
      [...elementBoxes.values(), ...frameBoxes],
      [...labelBoxes.values()],
    ),
    mode: placed.size === 0 ? "auto" : unplaced.length === 0 ? "stored" : "mixed",
  };
}

/** Free slots next to the first placed neighbour, never overlapping (SPEC 4.3). */
export function placeUnplaced(
  boxes: ReadonlyMap<ElementId, Box>,
  unplaced: readonly ElementId[],
  input: LayoutInput,
): Map<ElementId, Box> {
  const layout = new ViewLayout(input);
  const { tree, elements } = layout;
  const viewRelationships = layout.drawnRelationships(new Set(elements));
  const leaves = layout.leafBoundaryItems(() => layout.automaticBoxes(viewRelationships));
  const working = new Map<string, Box>(boxes);
  const items = unplaced.map((id) => ({ key: id, size: layout.sizeOf(id) }));
  Placement.placeItems(working, [...items, ...leaves], {
    tree,
    relationships: layout.drawnRelationships(new Set([...elements, ...boxes.keys(), ...unplaced])),
    vertices: input.stored.relationships,
  });
  for (const leaf of leaves) {
    if (!boxes.has(leaf.key)) working.delete(leaf.key);
  }
  return working;
}

class ViewLayout {
  readonly tree: ClusterTree;
  readonly elements: readonly ElementId[];

  constructor(private readonly input: LayoutInput) {
    this.tree = new Clusters(input.members).tree();
    this.elements = [...new Set(input.members.elements)];
  }

  /** A failure inside dagre must not keep a view from drawing: its elements are then placed one by one. */
  laidOutAutomatically(
    boxes: Map<string, Box>,
    relationships: readonly DrawnRelationship[],
    context: PlacementContext,
  ): void {
    const laidOut = this.automaticBoxes(relationships);
    if (laidOut) {
      for (const [key, box] of laidOut) boxes.set(key, box);
      return;
    }
    const items = this.elements.map((id) => ({ key: id, size: this.sizeOf(id) }));
    Placement.placeItems(boxes, [...items, ...this.leafBoundaryItems(() => undefined)], context);
  }

  automaticBoxes(relationships: readonly DrawnRelationship[]): Map<string, Box> | undefined {
    try {
      return new DagreLayout({
        tree: this.tree,
        elements: this.elements,
        sizeOf: (id) => this.sizeOf(id),
        edges: relationships,
        autoLayout: this.input.autoLayout,
      }).boxes();
    } catch {
      return undefined;
    }
  }

  /**
   * An empty boundary has no stored box, so in a pinned view it keeps the place the automatic layout
   * gives it while nothing covers that place: pinning the view and moving other elements leave it
   * where it was drawn.
   */
  leafBoundaryItems(automatic: () => ReadonlyMap<string, Box> | undefined): PlacementItem[] {
    const leaves = [...this.tree.clusters.values()].filter((cluster) => cluster.leaf);
    if (leaves.length === 0) return [];
    const laidOut = automatic();
    return leaves.map((cluster) => ({
      key: cluster.key,
      size: EMPTY_BOUNDARY_SIZE,
      preferred: laidOut?.get(cluster.key),
    }));
  }

  drawnRelationships(elements: ReadonlySet<ElementId>): DrawnRelationship[] {
    const drawn: DrawnRelationship[] = [];
    for (const key of new Set(this.input.members.relationships)) {
      const ends = this.input.relationshipEnds.get(key);
      if (!ends || !elements.has(ends.sourceId) || !elements.has(ends.destinationId)) continue;
      drawn.push({ key, sourceId: ends.sourceId, destinationId: ends.destinationId });
    }
    return drawn;
  }

  sizeOf(id: ElementId): Size {
    const stored = this.input.stored.elements.get(id);
    const size = this.input.sizes.get(id) ?? {
      width: stored?.width ?? FALLBACK_SIZE.width,
      height: stored?.height ?? FALLBACK_SIZE.height,
    };
    return {
      width: ViewLayout.#usable(size.width) ? size.width : FALLBACK_SIZE.width,
      height: ViewLayout.#usable(size.height) ? size.height : FALLBACK_SIZE.height,
    };
  }

  static #usable(length: number): boolean {
    return Number.isFinite(length) && length > 0;
  }

  static titleAnchor(content: readonly Box[], labels: readonly Box[]): { x: number; y: number } {
    const drawn = Rect.unionOf(content);
    if (!drawn) return { x: 0, y: 0 };
    const lowest = Math.max(
      new Rect(drawn).bottom(),
      ...labels.map((label) => new Rect(label).bottom()),
    );
    return { x: drawn.x, y: lowest + TITLE_GAP };
  }
}
