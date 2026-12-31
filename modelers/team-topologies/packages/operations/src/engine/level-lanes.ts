/**
 * The lanes as a drawing had them, to find the one that a note on nothing stands level with:
 * per the drawing guide a note right of the lanes names an area of them, and goes where
 * they go.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { TeamNode, TextAnnotation } from "@miragon/team-topologies-schema-model";

import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import { ById } from "./by-id.js";

export class LevelLanes {
  /** top to bottom, each with its id */
  readonly #lanes: readonly (readonly [string, Box])[];
  readonly #index = new BoxIndex<number>();

  constructor(teams: readonly TeamNode[]) {
    this.#lanes = [...new ById(teams.filter((t) => t.type === "stream-aligned"))]
      .map((t) => [t.id, Box.of(t)] as const)
      .sort(([, a], [, b]) => a.y - b.y);
    for (const [i, [, box]] of this.#lanes.entries()) this.#index.add(LevelLanes.#row(box), i);
  }

  /** the lane that shares the most of its height with the note, the upper of two; undefined where none shares any */
  levelWith(note: TextAnnotation): string | undefined {
    const { y, bottom } = Box.of(note);
    let most = 0;
    let level: string | undefined;
    // top to bottom, as the index answers in the order they were added
    for (const { value: i } of this.#index.all(LevelLanes.#row(Box.of(note)))) {
      const [id, lane] = this.#lanes[i]!;
      const shared = Box.hundredths(Math.min(bottom, lane.bottom) - Math.max(y, lane.y));
      if (shared > most) [most, level] = [shared, id];
    }
    return level;
  }

  /** a box as high as `box` that lies over every other one level with it */
  static #row({ y, height }: Rect): Rect {
    return { x: 0, y, width: 1, height };
  }
}
