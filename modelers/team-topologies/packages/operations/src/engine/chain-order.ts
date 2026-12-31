/**
 * The order of lanes that belong together which turns the fewest of them round. It puts them
 * down from the top, back and forth: what stands in a row goes on until all of it is down.
 */
import { ListsByKey } from "./lists-by-key.js";
import type { StackRow } from "./stack-rows.js";

/** lanes that stand in a row; `provider`: the one of two that stands right below the other */
export interface Hold {
  readonly lanes: ReadonlySet<string>;
  readonly provider?: string;
}

/** how many lanes a search puts down before it takes the best it has, and the most it sets out with */
const STEPS = 4000;
const LONGEST = 500;

export class ChainOrder {
  /** as they stand */
  readonly #rows: readonly StackRow[];
  /** the place of each lane among them */
  readonly #at: ReadonlyMap<string, number>;
  /** by lane, those it belongs to */
  readonly #holds = new ListsByKey<Hold>();
  /** the lane that has to come last */
  readonly #lowest: string | undefined;
  readonly #down = new Set<StackRow>();
  readonly #count = new Map<Hold, number>();
  #steps = STEPS;
  #best: { readonly rows: readonly StackRow[]; readonly turns: number } | undefined;

  constructor(rows: readonly StackRow[], holds: readonly Hold[], lowest: string | undefined) {
    this.#rows = rows;
    this.#at = new Map(rows.map(({ id }, at) => [id, at]));
    this.#lowest = lowest;
    for (const hold of holds) for (const id of hold.lanes) this.#holds.add(id, hold);
  }

  /** undefined where no order keeps all of it, or none that a search finds in time */
  find(): readonly StackRow[] | undefined {
    if (this.#isKept()) return this.#rows;
    if (this.#rows.length <= LONGEST) this.#search(undefined, 0);
    return this.#best?.rows;
  }

  /** whether they stand right already */
  #isKept(): boolean {
    const isRight = this.#rows.every((row, i) => {
      const fits = this.#fits(row, this.#rows[i - 1]);
      this.#put(row);
      return fits;
    });
    for (const row of [...this.#down]) this.#take(row);
    return isRight;
  }

  #search(last: StackRow | undefined, turns: number): void {
    if (this.#down.size === this.#rows.length) {
      this.#best = { rows: [...this.#down], turns };
      return;
    }
    const from = last === undefined ? 0 : this.#at.get(last.id)!;
    for (const row of this.#next(last)) {
      const more = turns + Number(this.#at.get(row.id)! < from);
      if (more >= (this.#best?.turns ?? Infinity) || !this.#fits(row, last)) continue;
      if (this.#steps-- <= 0) return;
      this.#put(row);
      this.#search(row, more);
      this.#take(row);
    }
  }

  /** those that may come after a lane, as they stand: where it is one of some that are not all down, the others of these */
  #next(last: StackRow | undefined): readonly StackRow[] {
    const [open] = last === undefined ? [] : this.#open(last);
    if (open === undefined) return this.#rows;
    const places = [...open.lanes].map((id) => this.#at.get(id)!).sort((a, b) => a - b);
    return places.map((at) => this.#rows[at]!);
  }

  /** what the lane that was put down last belongs to and that is not all down: nothing else can be */
  #open(last: StackRow): Hold[] {
    return this.#holds.of(last.id).filter((hold) => this.#count.get(hold)! < hold.lanes.size);
  }

  /** whether a lane may come after those that are down */
  #fits(row: StackRow, last: StackRow | undefined): boolean {
    if (this.#down.has(row) || (last?.isServed === true && !row.isServed)) return false;
    if (row.id === this.#lowest && this.#down.size < this.#rows.length - 1) return false;
    const isBegun = (hold: Hold): boolean => (this.#count.get(hold) ?? 0) > 0;
    const open = last === undefined ? [] : this.#open(last);
    return (
      open.every((hold) => hold.lanes.has(row.id)) &&
      this.#holds.of(row.id).every((hold) => hold.provider !== row.id || isBegun(hold))
    );
  }

  #put(row: StackRow): void {
    this.#down.add(row);
    for (const hold of this.#holds.of(row.id))
      this.#count.set(hold, (this.#count.get(hold) ?? 0) + 1);
  }

  #take(row: StackRow): void {
    this.#down.delete(row);
    for (const hold of this.#holds.of(row.id)) this.#count.set(hold, this.#count.get(hold)! - 1);
  }
}
