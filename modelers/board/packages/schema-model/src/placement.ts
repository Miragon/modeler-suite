/**
 * Where the board puts what it adds: the size a new node gets by its type, the room a new group
 * keeps around the nodes it is drawn around, and the sides an arrow nobody drew leaves and
 * reaches. The renderer places with these values, so a host that adds nodes or arrows without a
 * canvas (a CLI, an edit by operations) places them as the canvas does.
 */
import type { Box, NodeType, Side, Size } from "./types.js";

/** the sizes the toolbar's add actions give a new node */
export const NEW_NODE: Readonly<Record<Exclude<NodeType, "image">, Size>> = {
  // wider than 760: below that four renderers switch to their narrow chrome
  model: { width: 800, height: 540 },
  text: { width: 280, height: 160 },
  group: { width: 640, height: 420 },
};

/**
 * room between a new group's frame and the nodes it is drawn around; more at the top, for the
 * label. `side` is the room at the left, at the right and below.
 */
export const GROUP_PADDING: Readonly<{ side: number; top: number }> = { side: 32, top: 64 };

/**
 * The middle of a box, which the facing sides compare.
 */
class BoxCentre {
  readonly x: number;
  readonly y: number;

  constructor(box: Box) {
    this.x = box.x + box.width / 2;
    this.y = box.y + box.height / 2;
  }
}

/**
 * the two sides that face each other, for an arrow nobody drew. The arrow runs along the axis on
 * which the two centres lie further apart, the horizontal one on a tie, and leaves to the right
 * (below) unless the target's centre lies left of (above) the source's.
 */
export function facingSides(from: Box, to: Box): { sourceHandle: Side; targetHandle: Side } {
  const [a, b] = [new BoxCentre(from), new BoxCentre(to)];
  if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
    return b.x >= a.x
      ? { sourceHandle: "right", targetHandle: "left" }
      : { sourceHandle: "left", targetHandle: "right" };
  }
  return b.y >= a.y
    ? { sourceHandle: "bottom", targetHandle: "top" }
    : { sourceHandle: "top", targetHandle: "bottom" };
}
