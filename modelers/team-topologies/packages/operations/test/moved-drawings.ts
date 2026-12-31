/** A drawing at other places on the canvas: what it is read as, and what a mode makes of it, does not depend on where it stands. */
import { type Position, Topology, type TtDocument } from "@miragon/team-topologies-schema-model";

import { parsed } from "./engine-team-topology-fixtures.js";

interface Placed {
  readonly position: Position;
}

/** every hundredth across and every hundredth down once: nothing the engine asks compares the two */
export const HUNDREDTHS = Array.from({ length: 100 }, (_, i) => [i, (i * 37 + 11) % 100] as const);

const further = (value: number, hundredths: number): number =>
  (Math.round(value * 100) + hundredths) / 100;

const moved = <T extends Placed>(shapes: readonly T[], dx: number, dy: number): T[] =>
  shapes.map((shape) => ({
    ...shape,
    position: { x: further(shape.position.x, dx), y: further(shape.position.y, dy) },
  }));

/** a topology's text with everything in it that many hundredths further */
function movedBy(text: string, dx: number, dy: number): string {
  const doc: TtDocument = parsed(text);
  return Topology.of({
    ...doc,
    nodes: moved(doc.nodes, dx, dy),
    interactions: moved(doc.interactions, dx, dy),
    flows: moved(doc.flows, dx, dy),
    annotations: moved(doc.annotations, dx, dy),
  }).text();
}

/** what `read` says of a drawing at each hundredth of the canvas, each answer once: one, where the place does not matter */
export async function answersEverywhere<T>(
  text: string,
  read: (moved: string) => T | Promise<T>,
): Promise<T[]> {
  const answers = new Map<string, T>();
  for (const [dx, dy] of HUNDREDTHS) {
    const answer = await read(movedBy(text, dx, dy));
    answers.set(JSON.stringify(answer), answer);
  }
  return [...answers.values()];
}
