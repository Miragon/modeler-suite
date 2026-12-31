/**
 * The order of a stack in which the lanes that belong together stand one below the other:
 * two that work together next to each other, one that provides right below the lane it serves,
 * and those that share a team beside them in a row. Such a chain stands in the place of its
 * first lane, one with lanes on both sides of the break there, one with the lane that works
 * with the platform lowest. What no order keeps besides the rest is left out.
 */
import { ChainOrder, type Hold } from "./chain-order.js";
import type { StackRow } from "./stack-rows.js";

/** two lanes that work together; the provider first, where `isService` */
export interface LaneLink {
  readonly ends: readonly [string, string];
  readonly isService: boolean;
}

/** lanes that belong together, in an order they can stand in: the lowest lane last, those served below the others */
interface Chain {
  readonly rows: StackRow[];
  readonly holds: Hold[];
  /** whether they stand in the stack like that, one right below the other */
  readonly isThere: boolean;
}

export class LaneChains {
  readonly #rows: ReadonlyMap<string, StackRow>;
  /** where each lane stands in the stack */
  readonly #at: ReadonlyMap<StackRow, number>;
  /** the lane that has to be the lowest */
  readonly #lowest: string | undefined;
  /** by each of its lanes */
  readonly #chains: Map<string, Chain>;
  /** the one with lanes on both sides of the break */
  #across: Chain | undefined;

  constructor(rows: readonly StackRow[], lowest: string | undefined) {
    this.#rows = new Map(rows.map((row) => [row.id, row]));
    this.#at = new Map(rows.map((row, i) => [row, i]));
    this.#lowest = lowest;
    this.#chains = new Map(rows.map((row) => [row.id, { rows: [row], holds: [], isThere: true }]));
  }

  /** has two lanes stand next to each other; false where they cannot */
  add({ ends, isService }: LaneLink): boolean {
    return this.#hold({ lanes: new Set(ends), ...(isService && { provider: ends[0] }) });
  }

  /** has lanes stand in a row, whatever their order; false where they cannot */
  gather(lanes: Iterable<string>): boolean {
    return this.#hold({ lanes: new Set(lanes) });
  }

  #hold(hold: Hold): boolean {
    if (![...hold.lanes].every((id) => this.#rows.has(id))) return false;
    const parts = [...new Set([...hold.lanes].map((id) => this.#chains.get(id)!))];
    parts.sort((a, b) => this.#place(a.rows[0]!) - this.#place(b.rows[0]!));
    const isAcross =
      parts.some(({ rows }) => rows.at(-1)!.isServed) &&
      parts.some(({ rows }) => !rows[0]!.isServed);
    if (isAcross && !this.#mayCross(parts)) return false;
    const chain = this.#isRight(hold, parts) ? this.#join(parts) : this.#order(hold, parts);
    chain?.holds.push(hold);
    if (isAcross && chain !== undefined) this.#across = chain;
    return chain !== undefined;
  }

  #place(row: StackRow): number {
    return this.#at.get(row)!;
  }

  /** whether the parts stand one right below the other, as the hold needs them */
  #isRight({ lanes, provider }: Hold, parts: readonly Chain[]): boolean {
    const at = [...lanes].map((id) => this.#place(this.#rows.get(id)!));
    if (Math.max(...at) - Math.min(...at) !== at.length - 1) return false;
    if (provider !== undefined && this.#place(this.#rows.get(provider)!) < Math.max(...at))
      return false;
    return parts.every(({ rows, isThere }, i) => {
      const [last, next] = [rows.at(-1)!, parts[i + 1]?.rows[0]];
      if (!isThere || next === undefined) return isThere;
      const isBroken = last.id === this.#lowest || (last.isServed && !next.isServed);
      return !isBroken && this.#place(next) === this.#place(last) + 1;
    });
  }

  /** the lower ones go on the first, so that thousands that stand right are not read again for each hold */
  #join([first, ...others]: readonly Chain[]): Chain {
    for (const { rows, holds } of others) {
      for (const row of rows) {
        first!.rows.push(row);
        this.#chains.set(row.id, first!);
      }
      for (const hold of holds) first!.holds.push(hold);
    }
    return first!;
  }

  /** the parts in an order that the hold needs, undefined where there is none */
  #order(hold: Hold, parts: readonly Chain[]): Chain | undefined {
    const holds = parts.flatMap((part) => part.holds);
    const rows = parts.flatMap((part) => part.rows).sort((a, b) => this.#place(a) - this.#place(b));
    const order = new ChainOrder(rows, [...holds, hold], this.#lowest).find();
    if (order === undefined) return undefined;
    const chain = { rows: [...order], holds, isThere: false };
    for (const { id } of order) this.#chains.set(id, chain);
    return chain;
  }

  /** one chain at most goes over the break, and one that goes on to the lowest lane has all that are served */
  #mayCross(parts: readonly Chain[]): boolean {
    if (this.#across !== undefined && !parts.includes(this.#across)) return false;
    if (parts.every(({ rows }) => rows.at(-1)!.id !== this.#lowest)) return true;
    const isServed = (row: StackRow): boolean => row.isServed;
    const served = parts.flatMap(({ rows }) => rows.filter(isServed));
    return served.length === [...this.#at.keys()].filter(isServed).length;
  }

  /** the lanes top to bottom: the others above the break, the chain across it, those served, the lowest */
  order(): string[] {
    const rank = ({ rows }: Chain): number => {
      const lowest = rows.at(-1)!;
      if (lowest.id === this.#lowest) return 3;
      return Number(lowest.isServed) + Number(rows[0]!.isServed);
    };
    // in the order of their first lanes, which the sort keeps
    const chains = [...new Set(this.#chains.values())].sort((a, b) => rank(a) - rank(b));
    return chains.flatMap(({ rows }) => rows.map(({ id }) => id));
  }
}
