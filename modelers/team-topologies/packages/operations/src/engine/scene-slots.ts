/**
 * The places that a batch gives the teams at the lanes (lane-sides.ts), in its scene: only
 * teams take a place, as a note goes out of the way later. A team that is to leave its own
 * takes none, but for the box that is kept for it.
 */
import { cut, EngineRefusal, type Rect } from "@miragon/modeler-operations";

import type { Slots } from "./beside-lanes.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import type { Scene } from "./scene.js";
import { type Direction, Sweep } from "./sweep.js";

/** how many teams in a row a new place goes past: removed lanes may leave as many without work */
const TRIES = 1000;

/** a team, and the place it takes */
interface Taken {
  readonly id: string;
  readonly box: Rect;
}

export class SceneSlots implements Slots {
  readonly #scene: Scene;
  readonly #leaving: Set<string>;
  /** where a team stood before the batch */
  readonly #drawn: (id: string) => Box | undefined;
  /** whether one team goes along with another, and so is not in its way */
  readonly #isWith: (id: string, other: string) => boolean;
  /** the boxes kept for teams, also one that got another since */
  readonly #kept = new BoxIndex<string>();
  readonly #keptFor = new Map<string, Rect>();

  constructor(
    scene: Scene,
    leaving: Iterable<string>,
    drawn: (id: string) => Box | undefined = () => undefined,
    isWith: (id: string, other: string) => boolean = () => false,
  ) {
    this.#scene = scene;
    this.#leaving = new Set(leaving);
    this.#drawn = drawn;
    this.#isWith = isWith;
  }

  has(id: string): boolean {
    return !this.#leaving.has(id);
  }

  at(id: string): Box {
    return this.#scene.box(id);
  }

  covered(rect: Rect): string[] {
    return [...new Set(this.#taken(rect).map(({ id }) => id))];
  }

  /** the teams that `id` would come to lie on */
  inTheWay(id: string, rect: Rect): string[] {
    return [...new Set(this.#blocking(id, rect).map((taken) => taken.id))];
  }

  place(id: string, { x, y, width, height }: Rect): void {
    this.#leaving.delete(id);
    this.#scene.put(id, { x, y: Box.hundredths(y), width, height: Box.hundredths(height) });
  }

  /** a team is to get another place */
  leave(id: string): void {
    this.#leaving.add(id);
  }

  /** a box for a team that gets its place later, and leaves the one it has */
  keep(id: string, rect: Rect): void {
    this.#leaving.add(id);
    this.#keptFor.set(id, rect);
    this.#kept.add(rect, id);
  }

  /** a team stays where it is after all */
  stay(id: string): void {
    this.#leaving.delete(id);
  }

  free(id: string, start: Rect, direction: Direction, gap: number): Box {
    const covering = (slot: Rect): Rect[] => this.#blocking(id, slot).map(({ box }) => box);
    const slot = new Sweep(covering, TRIES).from(start, direction, gap);
    if (slot !== undefined) return new Box(slot.rect);
    const what = `no room for ${cut(id)} at the lanes`;
    throw new EngineRefusal("no-room", what, "model", { ids: [cut(id)] });
  }

  #taken(rect: Rect): Taken[] {
    const isThere = (id: string, kind: string): boolean => kind === "team" && this.has(id);
    return [
      ...this.#scene.hits(rect, isThere).map((id) => ({ id, box: this.at(id) })),
      ...this.#kept
        .all(rect)
        .filter(({ value, rect: box }) => this.#keptFor.get(value) === box)
        .map(({ value, rect: box }) => ({ id: value, box })),
    ];
  }

  /** what a place for `id` would lie on that it did not lie on before */
  #blocking(id: string, rect: Rect): Taken[] {
    const was = this.#drawn(id);
    const isNew = (other: string): boolean => {
      const stood = this.#drawn(other);
      return !was || !stood || !was.overlaps(stood);
    };
    return this.#taken(rect).filter((taken) => isNew(taken.id) && !this.#isWith(id, taken.id));
  }
}
