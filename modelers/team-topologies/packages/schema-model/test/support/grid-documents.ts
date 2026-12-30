import type { Box } from "@miragon/team-topologies-schema-model/interactions";
import { INTERACTION_MODES, type TeamType } from "@miragon/team-topologies-schema-model";
import { SeededRandom } from "./seeded-random";

export const team = (
  id: string,
  { x, y, width, height }: Box,
  type: TeamType = "stream-aligned",
) => ({ id, type, label: id, position: { x, y }, size: { width, height } });

export const interaction = (id: string, { x, y, width, height }: Box, mode = "collaboration") => ({
  id,
  mode,
  position: { x, y },
  size: { width, height },
});

export const box = (x: number, y: number, width = 20, height = 20): Box => ({
  x,
  y,
  width,
  height,
});

export interface GridDocument {
  readonly nodes: readonly ReturnType<typeof team>[];
  readonly interactions: readonly ReturnType<typeof interaction>[];
}

/** On a coarse grid, so that edges touch and tie often. */
export class GridDocuments {
  readonly #random = new SeededRandom(0x7e57);

  next(): GridDocument {
    const count = (atLeast: number) => ({ length: atLeast + this.#random.below(25) });
    return {
      nodes: Array.from(count(2), (_, n) => team(`t${n}`, this.#teamBox())),
      interactions: Array.from(count(1), (_, n) =>
        interaction(
          `i${n}`,
          box(this.#step(30), this.#step(30), 20 + this.#step(3), 20 + this.#step(3)),
          INTERACTION_MODES[n % 3],
        ),
      ),
    };
  }

  /** Now and then as wide or as tall as the canvas, like a platform under every column. */
  #teamBox(): Box {
    if (this.#random.next() < 0.1) return box(0, this.#step(30), 600, 20 + this.#step(5));
    if (this.#random.next() < 0.05) return box(this.#step(30), 0, 20 + this.#step(5), 600);
    return box(this.#step(30), this.#step(30), 20 + this.#step(8), 20 + this.#step(8));
  }

  #step(max: number): number {
    return this.#random.below(max) * 20;
  }
}
