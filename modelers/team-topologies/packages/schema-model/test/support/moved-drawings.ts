import type { Position } from "@miragon/team-topologies-schema-model";

interface Placed {
  readonly position: Position;
}

/** Every hundredth across and every hundredth down once: no reader compares the two. */
export const HUNDREDTHS = Array.from(
  { length: 100 },
  (_, across) => [across, (across * 37 + 11) % 100] as const,
);

const moved = (shape: Placed, across: number, down: number) => ({
  ...shape,
  position: {
    x: (Math.round(shape.position.x * 100) + across) / 100,
    y: (Math.round(shape.position.y * 100) + down) / 100,
  },
});

/** The teams and interactions that many hundredths further, as the format writes them. */
export const drawingMoved = <
  T extends { readonly nodes: readonly Placed[]; readonly interactions: readonly Placed[] },
>(
  drawing: T,
  across: number,
  down: number,
): T => ({
  ...drawing,
  nodes: drawing.nodes.map((node) => moved(node, across, down)),
  interactions: drawing.interactions.map((shape) => moved(shape, across, down)),
});
