import type { Box } from "@miragon/team-topologies-schema-model/interactions";
import type { TeamType } from "@miragon/team-topologies-schema-model";
import { type GridDocument, box, interaction, team } from "./grid-documents";
import { SeededRandom } from "./seeded-random";

/** Between two lanes, down to the last one that still makes a stack and the first that does not. */
const GAPS = [30, 30, 30, 0, 59.99, 60, 60.01, 90, -5];
const OTHERS: readonly TeamType[] = ["enabling", "platform", "complicated-subsystem"];

/**
 * Stream-aligned teams drawn as lanes over their platforms, with what breaks a stack and what does
 * not: a wide gap, a lane beside the others, a team between two lanes or around them, a triangle into
 * an upper lane, a provider that is no platform, a stack next to it. The ids of the triangles are in no
 * order.
 */
export class LaneDocuments {
  readonly #random = new SeededRandom(0x1a9e5);
  #teams: ReturnType<typeof team>[] = [];
  #triangles: ReturnType<typeof interaction>[] = [];

  next(): GridDocument {
    this.#teams = [];
    this.#triangles = [];
    for (const left of [0, 700].slice(this.#random.below(2))) this.#addStack(left);
    return { nodes: this.#teams, interactions: this.#triangles };
  }

  #addStack(left: number): void {
    const bottom = this.#addLanes(left);
    const height = this.#random.pick([10, 300]);
    if (this.#isRarely()) this.#add("platform", box(left - 20, -20, 1000, bottom + height));
    if (this.#isRarely()) this.#add("platform", box(left - 20, this.#step(6, 80) - 20, 1000, 200));
    for (const x of [0, 400].slice(this.#random.below(2))) this.#addProvider(left + x, bottom);
  }

  /** Returns where the next lane would start. */
  #addLanes(left: number): number {
    let top = 0;
    for (const _lane of Array.from({ length: 1 + this.#random.below(5) })) {
      const height = 40 + this.#step(4, 20);
      this.#add("stream-aligned", box(left + this.#step(4), top, 200 + this.#step(5), height));
      top += height + this.#random.pick(GAPS);
      if (this.#isRarely())
        this.#add(this.#random.pick(OTHERS), box(left + this.#step(6), top - 20, 100, 10));
    }
    return top;
  }

  #addProvider(left: number, bottom: number): void {
    const x = left + this.#step(4);
    const type = this.#isRarely() ? "complicated-subsystem" : "platform";
    this.#add(type, box(x, bottom + 24, 200 + this.#step(5), 90));
    this.#addTriangle(box(x + 60 + this.#step(3, 40), bottom - 60, 40, 100));
    // past the lowest lane, where that one is the shorter
    if (this.#isRarely()) this.#addTriangle(box(x + this.#step(5), bottom - 180, 40, 220));
  }

  #add(type: TeamType, place: Box): void {
    this.#teams.push(team(`t${this.#teams.length}`, place, type));
  }

  #addTriangle(place: Box): void {
    const id = `i${(this.#triangles.length * 7) % 11}`;
    this.#triangles.push(interaction(id, place, "x-as-a-service"));
  }

  #isRarely(): boolean {
    return this.#random.below(5) === 0;
  }

  /** A multiple of `size` below `count` of them, half the time with two decimals, as a file may hold them. */
  #step(count: number, size = 100): number {
    const decimals = this.#random.below(2) === 0 ? 0 : this.#random.below(100) / 100;
    return this.#random.below(count) * size + decimals;
  }
}
