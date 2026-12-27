/**
 * Where the nodes of a board stand on it, apart from React: which group a node belongs to after a
 * drop, which node an arrow's loose end lands on, and the key a new group goes behind everything
 * with.
 *
 * A node belongs to the group its centre lies in when the gesture that placed it ends. Groups do
 * not nest: a group never joins a group.
 */
import {
  absoluteBoxes,
  fractionalIndexBetween,
  type BoardView,
  type Box,
  type Point,
  type Side,
} from "@miragon/board-schema-model";

// ── geometry ─────────────────────────────────────────────────────────────────

/**
 * The geometry of the boxes a layout measures.
 */
class BoxGeometry {
  constructor(private readonly box: Box) {}

  centre(): Point {
    const { box } = this;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  }

  contains(point: Point): boolean {
    const { box } = this;
    return (
      point.x >= box.x &&
      point.x <= box.x + box.width &&
      point.y >= box.y &&
      point.y <= box.y + box.height
    );
  }

  /** `by` < 0 shrinks; a box shrunk past its middle contains nothing */
  grown(by: number): BoxGeometry {
    const { box } = this;
    return new BoxGeometry({
      x: box.x - by,
      y: box.y - by,
      width: box.width + 2 * by,
      height: box.height + 2 * by,
    });
  }
}

/** the side of `box` that `point` is nearest to, measured against the box's own proportions */
export function nearestSide(box: Box, point: Point): Side {
  const centre = new BoxGeometry(box).centre();
  const dx = (point.x - centre.x) / Math.max(1, box.width / 2);
  const dy = (point.y - centre.y) / Math.max(1, box.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? "left" : "right";
  return dy < 0 ? "top" : "bottom";
}

/** a node that changes its group: the new parent (none: it leaves) and its place relative to it */
export interface Regroup {
  readonly id: string;
  readonly parent: string | undefined;
  readonly x: number;
  readonly y: number;
}

export interface ArrowEnd {
  readonly node: string;
  readonly side: Side;
}

/** A board as a canvas draws it, with every node's box in board coordinates. */
export class BoardLayout {
  #boxes: ReadonlyMap<string, Box> | undefined;

  private constructor(readonly view: BoardView) {}

  static of(view: BoardView): BoardLayout {
    return new BoardLayout(view);
  }

  /** every node's box in board coordinates, measured once per layout */
  get boxes(): ReadonlyMap<string, Box> {
    this.#boxes ??= absoluteBoxes(this.view);
    return this.#boxes;
  }

  /** the board as it will be once each node that `placed` names stands there (relative to its parent) */
  withNodesAt(placed: (id: string) => Point | undefined): BoardLayout {
    return new BoardLayout({
      ...this.view,
      nodes: this.view.nodes.map((node) => {
        const to = placed(node.id);
        return to ? { ...node, attrs: { ...node.attrs, ...to } } : node;
      }),
    });
  }

  // ── groups ─────────────────────────────────────────────────────────────────

  /**
   * The group a node with its centre at `centre` belongs to: the one it is in (`current`) for as
   * long as the centre stays inside it, else the topmost group around the centre, else none.
   */
  groupAround(centre: Point, current?: string): string | undefined {
    let found: string | undefined;
    for (const node of this.view.nodes) {
      if (node.attrs.type !== "group") continue;
      const box = this.boxes.get(node.id);
      if (!box || !new BoxGeometry(box).contains(centre)) continue;
      if (node.id === current) return current;
      // the view is in paint order: a later group lies on top of an earlier one
      found = node.id;
    }
    return found;
  }

  /**
   * Which of the nodes `ids` (just moved, their new place already in the document) now belong to
   * another group or to none. The node stays where it is on the board: only what its coordinates
   * are relative to changes.
   */
  regroup(ids: readonly string[]): Regroup[] {
    const moves: Regroup[] = [];
    for (const id of ids) {
      const node = this.view.nodes.find((one) => one.id === id);
      const box = this.boxes.get(id);
      if (!node || !box || node.attrs.type === "group") continue;
      const parent = this.groupAround(new BoxGeometry(box).centre(), node.parentId);
      if (parent === node.parentId) continue;
      const origin = parent === undefined ? undefined : this.boxes.get(parent);
      moves.push({ id, parent, x: box.x - (origin?.x ?? 0), y: box.y - (origin?.y ?? 0) });
    }
    return moves;
  }

  // ── new nodes ──────────────────────────────────────────────────────────────

  /** a key under every node's: a group is a frame BEHIND what it holds, so it also precedes its members in the view */
  zAtBottom(): string {
    const lowest = this.view.nodes.reduce<string | undefined>(
      (low, node) => (low === undefined || node.attrs.z < low ? node.attrs.z : low),
      undefined,
    );
    if (lowest === undefined) return fractionalIndexBetween();
    try {
      return fractionalIndexBetween(undefined, lowest);
    } catch {
      // a key nothing fits under (a hand-written "0"): the same key, the element id breaks the tie
      return lowest;
    }
  }

  // ── arrows ─────────────────────────────────────────────────────────────────

  /**
   * The node an arrow's loose end lands on at `point`: the topmost node there, at the side nearest
   * to the point. `reach` widens every node by that much, so its border counts. A group is its
   * frame only: its inside is board ground, and an arrow dropped there ends nowhere.
   */
  arrowEndAt(point: Point, reach: number, exclude?: string): ArrowEnd | undefined {
    const { nodes } = this.view;
    // paint order: the last node is on top
    for (let index = nodes.length - 1; index >= 0; index--) {
      const node = nodes[index];
      const box = node === undefined ? undefined : this.boxes.get(node.id);
      if (
        !node ||
        !box ||
        node.id === exclude ||
        !new BoxGeometry(box).grown(reach).contains(point)
      )
        continue;
      if (node.attrs.type === "group" && new BoxGeometry(box).grown(-reach).contains(point))
        continue;
      return { node: node.id, side: nearestSide(box, point) };
    }
    return undefined;
  }
}
