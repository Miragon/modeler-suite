/**
 * The lanes of one stack, top to bottom, while a batch changes them, each with the gap over
 * it. The platforms under a stack serve its lowest lanes, down from the last break; the
 * others stand above that. Lanes that stay neighbours keep the gap they were drawn with, and
 * so do two areas of a stack where a lane between them goes or a new one comes.
 */
import { MAX_LANE_GAP } from "@miragon/team-topologies-schema-model/interactions";

import { LANE_GAP } from "./arrangement.js";
import { BREAK_GAP } from "./lane-grid.js";

/** `gap`: to the lane above it, of no meaning for the first */
export interface StackRow {
  readonly id: string;
  readonly gap: number;
  readonly isServed: boolean;
}

/** which of its two neighbours a lane that comes in belongs to: the wider gap goes on the other side of it */
export type Along = "upper" | "lower";

export class StackRows {
  readonly #drawn: readonly StackRow[];
  #rows: StackRow[];

  constructor(rows: readonly StackRow[]) {
    this.#drawn = rows;
    this.#rows = [...rows];
  }

  get all(): readonly StackRow[] {
    return this.#rows;
  }

  /** the row of a lane, -1 for one that is not here */
  indexOf(id: string): number {
    return this.#rows.findIndex((row) => row.id === id);
  }

  /** how many lanes stand above the first that is served: all of them where none is */
  get unserved(): number {
    const first = this.#rows.findIndex((row) => row.isServed);
    return first < 0 ? this.#rows.length : first;
  }

  /** the lanes over the platforms down from the last gap that parts two stacks, served or not */
  get lowestRun(): readonly StackRow[] {
    const top = this.#rows.findLastIndex(({ gap }) => gap > MAX_LANE_GAP);
    return this.#rows.slice(Math.max(top, 0));
  }

  /** a lane goes: those below close up, but for the wider one of the two gaps it had */
  take(id: string): void {
    const at = this.indexOf(id);
    const [row] = this.#rows.splice(at, 1);
    const below = this.#rows[at];
    if (below !== undefined) this.#rows[at] = { ...below, gap: Math.max(row!.gap, below.gap) };
  }

  insert(at: number, { id, isServed }: Omit<StackRow, "gap">, along: Along = "upper"): void {
    const below = this.#rows[at];
    const wide = at === 0 || below === undefined ? LANE_GAP : below.gap;
    const near = Math.min(LANE_GAP, wide);
    const [over, under] = along === "upper" ? [near, wide] : [wide, near];
    this.#rows.splice(at, 0, { id, isServed, gap: over });
    if (below !== undefined) this.#rows[at + 1] = { ...below, gap: under };
  }

  /** has a number of lanes from one on stand in one stack */
  close(from: number, count: number): void {
    this.#rows = this.#rows.map((row, at) => {
      const isWithin = at > from && at < from + count;
      return isWithin && row.gap > MAX_LANE_GAP ? { ...row, gap: LANE_GAP } : row;
    });
  }

  /** has a lane stand in another stack than the one above it */
  part(at: number): void {
    const row = this.#rows[at]!;
    if (row.gap <= MAX_LANE_GAP) this.#rows[at] = { ...row, gap: BREAK_GAP };
  }

  /** has a lane stand at least that far below the one above it */
  widen(at: number, gap: number): void {
    const row = this.#rows[at]!;
    this.#rows[at] = { ...row, gap: Math.max(row.gap, gap) };
  }

  /** who is served from now on, wherever it stands */
  serve(isServed: (id: string) => boolean): void {
    this.#rows = this.#rows.map((row) => ({ ...row, isServed: isServed(row.id) }));
  }

  isServed(id: string): boolean {
    return this.#rows[this.indexOf(id)]!.isServed;
  }

  /** the lanes in another order */
  arrange(order: readonly string[]): void {
    for (const [at, id] of order.entries()) {
      if (this.#rows[at]!.id === id) continue;
      const row = this.#rows[this.indexOf(id)]!;
      this.take(id);
      this.insert(at, row);
    }
  }

  /**
   * The gaps that say who is served: a break over the first of them, none below it. Lanes that
   * come next to each other stand as close as those of an area where one has both, and as far
   * apart as two areas did where each is in another; `areTogether`: undefined where one is in none.
   */
  settle(areTogether: (upper: string, lower: string) => boolean | undefined): void {
    const pairs = this.#drawn.slice(1).map((row, i) => [this.#drawn[i]!.id, row] as const);
    const stoodUnder = new Map(pairs.map(([upper, { id }]) => [id, upper]));
    const isOneStack = ({ gap }: StackRow): boolean => gap <= MAX_LANE_GAP;
    const apart = pairs.flatMap(([upper, row]) =>
      isOneStack(row) && areTogether(upper, row.id) === false ? [row.gap] : [],
    );
    const first = this.unserved;
    this.#rows = this.#rows.map((row, at) => {
      if (row.isServed && isOneStack(row) === (at === first))
        return { ...row, gap: at === first ? BREAK_GAP : LANE_GAP };
      const upper = this.#rows[at - 1]?.id;
      if (upper === undefined || stoodUnder.get(row.id) === upper || !isOneStack(row)) return row;
      const isTogether = areTogether(upper, row.id);
      if (isTogether === undefined) return row;
      const gap = isTogether ? Math.min(row.gap, LANE_GAP) : Math.max(row.gap, ...apart);
      return { ...row, gap };
    });
  }
}
