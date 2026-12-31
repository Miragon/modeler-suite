/**
 * Which lanes the areas of a drawing have (area-notes.ts). After a batch these are those they
 * had, and what an op puts next to one of them: that takes a lane out of its own area, but for
 * a move that names all lanes of one, which goes with them. What comes to stand between two
 * lanes of an area is in it too.
 */
import type { LaneAsks } from "./lane-asks.js";
import type { Box } from "./box.js";
import { ListsByKey } from "./lists-by-key.js";
import type { StackRow } from "./stack-rows.js";

/** the lanes of an area as they stand, top to bottom, and those among them that it had not and no op put there */
export interface AreaSpan {
  readonly lanes: readonly string[];
  readonly strangers: readonly string[];
}

export class AreaLanes {
  /** by the area, those of its lanes that stay */
  readonly #lanes = new Map<string, readonly string[]>();
  /** by the lane, the areas it was in */
  readonly #had = new ListsByKey<string>();
  /** by a lane that an op puts somewhere else, the lane that it goes next to, if it is one */
  readonly #next = new Map<string, string | undefined>();
  readonly #isNew: (lane: string) => boolean;

  /** `areas`: the lanes of each, top to bottom; `asks`: of a batch */
  constructor(areas: Iterable<readonly [string, readonly string[]]>, asks?: LaneAsks) {
    this.#isNew = (lane) => asks?.isNew(lane) === true;
    const isLane = (id: string): boolean => asks?.typeOf(id) === "stream-aligned";
    const stays = (lane: string): boolean =>
      asks === undefined || (isLane(lane) && !asks.isNew(lane) && !asks.leaving.has(lane));
    for (const [area, lanes] of areas) {
      const staying = lanes.filter(stays);
      this.#lanes.set(area, staying);
      for (const lane of staying) this.#had.add(lane, area);
    }
    for (const { id, hint } of asks?.lanes ?? [])
      if (hint !== undefined) this.#next.set(id, hint.anchor);
    for (const { ids, hint } of asks?.moves ?? []) {
      const isWhole = (area: string): boolean =>
        this.#lanes.get(area)!.every((lane) => ids.includes(lane));
      for (const id of ids)
        if (!this.#had.of(id).some(isWhole))
          this.#next.set(id, isLane(hint.anchor) ? hint.anchor : undefined);
    }
  }

  /** the areas a lane belongs to, wherever it stands */
  of(lane: string): readonly string[] {
    const seen = new Set<string>();
    let at = lane;
    while (this.#next.has(at) && !seen.has(at)) {
      const beside = this.#next.get(at);
      if (beside === undefined) return [];
      seen.add(at);
      at = beside;
    }
    return this.#had.of(at);
  }

  /** whether one area has both lanes, undefined where one of them is in none */
  areTogether(a: string, b: string): boolean | undefined {
    const [ofA, ofB] = [this.of(a), this.of(b)];
    if (ofA.length === 0 || ofB.length === 0) return undefined;
    return ofA.some((area) => ofB.includes(area));
  }

  /** the lanes of each area that has some of a stack's */
  among(rows: readonly StackRow[]): string[][] {
    const lanes = new ListsByKey<string>();
    for (const { id } of rows) for (const area of this.of(id)) lanes.add(area, id);
    return [...lanes.all].map(([, ids]) => [...ids]);
  }

  /**
   * The lanes of each area as they stand now, undefined where none of its own is left; `drawn`:
   * all lanes that may be in one, top to bottom
   */
  spans(drawn: ReadonlyMap<string, Box>): ReadonlyMap<string, AreaSpan | undefined> {
    const at = new Map([...drawn.keys()].map((lane, i) => [lane, i]));
    const order = [...drawn];
    return new Map([...this.#lanes].map(([area]) => [area, this.#spanOf(area, order, at)]));
  }

  #spanOf(
    area: string,
    order: readonly (readonly [string, Box])[],
    at: ReadonlyMap<string, number>,
  ): AreaSpan | undefined {
    const had = new Set(this.#lanes.get(area));
    const isIn = (lane: string): boolean => this.of(lane).includes(area);
    const places = [...had].filter(isIn).map((lane) => at.get(lane)!);
    if (places.length === 0) return undefined;
    let [first, last] = [Math.min(...places), Math.max(...places)];
    const { x, right } = order[first]![1];
    // a stream-aligned team may stand beside the stack
    const isBeside = (at: number): boolean => {
      const box = order[at]?.[1];
      return box !== undefined && (box.x >= right || x >= box.right);
    };
    // what a move puts next to no lane may still stand where it was
    const isPart = (at: number): boolean => {
      const lane = order[at]?.[0];
      return lane !== undefined && (isIn(lane) || (had.has(lane) && !this.#next.get(lane)));
    };
    for (const step of [-1, 1]) {
      let end = step < 0 ? first : last;
      for (let i = end + step; isBeside(i) || isPart(i); i += step) if (!isBeside(i)) end = i;
      if (step < 0) first = end;
      else last = end;
    }
    const lanes = order
      .slice(first, last + 1)
      .flatMap(([id], i) => (isBeside(first + i) ? [] : [id]));
    const strangers = lanes.filter((lane) => !this.#isNew(lane) && !had.has(lane) && !isIn(lane));
    return { lanes, strangers };
  }
}
