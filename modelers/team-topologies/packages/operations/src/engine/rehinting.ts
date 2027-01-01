/**
 * Where the adds and the moves of a batch go that name a lane which leaves its stack: next to the
 * lane that would stand under it, or else over it, once those before them are done. Lanes that a
 * platform serves and those over the gap stay apart: where a hint cannot say that without the
 * lane, it cannot leave.
 */
import type { AddRequest, Anchor, MoveRequest, PlaceRequest } from "./requests.js";

/** one that stands in the stack, or comes there; `isServed`: whether below the gap */
interface Row {
  readonly id: string;
  readonly isServed: boolean;
}

/** whom a request places */
type Placing = AddRequest | MoveRequest;

export class Rehinting {
  readonly #leaving: string;
  /** the stack, top to bottom, as the requests so far leave it */
  #rows: Row[];
  #isLost = false;

  constructor(leaving: string, rows: readonly Row[]) {
    this.#leaving = leaving;
    this.#rows = [...rows];
  }

  static idsOf(r: Placing): readonly string[] {
    return r.kind === "add" ? [r.id] : r.ids;
  }

  /** whether one has no other place that says the same */
  get isLost(): boolean {
    return this.#isLost;
  }

  /** each in the batch's order; `isLane`: whether all that one places are lanes */
  of(r: PlaceRequest, isLane: (r: Placing) => boolean): PlaceRequest {
    if (r.kind === "connect" || r.hint === undefined) return r;
    const { side, anchor } = r.hint;
    const ids = Rehinting.idsOf(r);
    if (ids.includes(anchor)) return r;
    const areServed = this.#rows.some((row) => row.isServed && ids.includes(row.id));
    this.#rows = this.#rows.filter(({ id }) => !ids.includes(id));
    const at = this.#rows.findIndex(({ id }) => id === anchor);
    if (at < 0 || (side !== "above" && side !== "below") || !isLane(r)) return r;
    const { isServed } = this.#rows[at]!;
    const hint = anchor === this.#leaving ? this.#beside(at, areServed) : r.hint;
    this.#isLost ||= hint === undefined;
    const come = ids.map((id): Row => ({ id, isServed }));
    this.#rows.splice(side === "above" ? at : at + 1, 0, ...come);
    return { ...r, hint: hint ?? r.hint };
  }

  /** the place of what stands right above or below the one that leaves; `areServed`: whether that stood below the gap */
  #beside(at: number, areServed: boolean): Anchor | undefined {
    const { isServed } = this.#rows[at]!;
    const [over, under] = [this.#rows.slice(0, at), this.#rows.slice(at + 1)];
    const isLike = (row: Row): boolean => row.isServed === isServed;
    const near = under.find(isLike);
    if (near !== undefined) return { side: "above", anchor: near.id };
    // below the last one over the gap is on either side of that
    const last = isServed ? (over.findLast(isLike) ?? over.at(-1)) : over.findLast(isLike);
    const isPlain = isServed || !areServed;
    return last && isPlain ? { side: "below", anchor: last.id } : undefined;
  }
}
