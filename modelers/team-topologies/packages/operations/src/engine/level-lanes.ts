/**
 * The lanes as a drawing had them, to find those that a note on nothing goes with. Per the
 * drawing guide one that is as high as some lanes names an area of them (area-notes.ts); any
 * other goes where the lane goes that it stands level with.
 */
import type { Rect } from "@miragon/modeler-operations";
import type { TeamNode, TextAnnotation } from "@miragon/team-topologies-schema-model";

import { TOUCH } from "./arrangement.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import { ById } from "./by-id.js";

interface Level {
  readonly id: string;
  readonly box: Box;
  /** how much of the note's height the lane has */
  readonly shared: number;
}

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

  /**
   * The lane that the note goes with: the one that shares the most of its height, the upper of
   * two; undefined where none shares any, and for the note of an area, which goes with all of its
   */
  levelWith(note: TextAnnotation): string | undefined {
    if (this.areaOf(note).length > 0) return undefined;
    let most: Level | undefined;
    for (const level of this.#level(note)) if (level.shared > (most?.shared ?? 0)) most = level;
    return most?.id;
  }

  /** the lanes that the note names as an area, from the top of the first to the bottom of the last; none for any other note */
  areaOf(note: TextAnnotation): readonly string[] {
    const { y, bottom } = Box.of(note);
    const level = this.#level(note).filter(({ shared }) => shared > TOUCH);
    // a stream-aligned team may stand beside the stack of the area
    for (const { box: first } of level.filter(
      ({ box }) => Math.abs(Box.hundredths(box.y - y)) <= TOUCH,
    )) {
      const stack = level.filter(({ box }) => box.x < first.right && first.x < box.right);
      const end = Math.max(...stack.map(({ box }) => box.bottom));
      if (Math.abs(Box.hundredths(end - bottom)) <= TOUCH) return stack.map(({ id }) => id);
    }
    return [];
  }

  /** the lanes level with the note, top to bottom, as the index answers in the order they were added */
  #level(note: TextAnnotation): Level[] {
    const { y, bottom } = Box.of(note);
    return this.#index.all(LevelLanes.#row(Box.of(note))).map(({ value: i }) => {
      const [id, box] = this.#lanes[i]!;
      const shared = Box.hundredths(Math.min(bottom, box.bottom) - Math.max(y, box.y));
      return { id, box, shared };
    });
  }

  /** a box as high as `box` that lies over every other one level with it */
  static #row({ y, height }: Rect): Rect {
    return { x: 0, y, width: 1, height };
  }
}
