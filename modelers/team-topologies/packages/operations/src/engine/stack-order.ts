/**
 * Whom the platforms under a stack serve after a batch, and the order its lanes stand in to
 * say so. A platform serves whom it served, and whom a connect names. A new lane that no op
 * says anything of joins them, unless the batch names lanes for a platform: then it stands
 * above the break. A lane that a hint or a move puts next to another shares its lot. Lanes
 * that a connect names come together (lane-chains.ts), unless a move says where they stand.
 */
import { cut } from "@miragon/modeler-operations";

import type { BatchStack } from "./batch-stacks.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks, NewTeam } from "./lane-asks.js";
import { LaneChains, type LaneLink } from "./lane-chains.js";
import type { LaneLog } from "./lane-log.js";
import type { LaneNeighbours } from "./lane-neighbours.js";
import type { ConnectRequest, MoveRequest } from "./requests.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Along, StackRow, StackRows } from "./stack-rows.js";

export class StackOrder {
  readonly #stack: BatchStack;
  readonly #asks: LaneAsks;
  /** the lanes the platforms serve by the interactions that the ops left, but for those that an op names */
  readonly #served: ServedLanes;
  readonly #neighbours: LaneNeighbours;
  readonly #rows: StackRows;
  readonly #log: LaneLog;
  /** the lanes a connect of the batch names for a platform of the stack */
  readonly #named: ReadonlySet<string>;
  /** those that a platform served, and none does by these */
  readonly #ended: ReadonlySet<string>;

  constructor(
    { rows, ...stack }: BatchStack & { readonly rows: StackRows },
    { asks, servedUnnamed, log }: FoundLanes,
    neighbours: LaneNeighbours,
  ) {
    this.#stack = stack;
    this.#asks = asks;
    this.#served = servedUnnamed;
    this.#neighbours = neighbours;
    this.#rows = rows;
    this.#log = log;
    this.#named = new Set(stack.platforms.flatMap((p) => this.#namedBy(p)));
    const ended = rows.all.filter(({ id, isServed }) => isServed && !servedUnnamed.isServed(id));
    this.#ended = new Set(ended.map(({ id }) => id));
  }

  /** the connects that have a platform serve a lane of the stack */
  connectsOf(platform: string): ConnectRequest[] {
    const { lanes, added, moves } = this.#stack;
    const { leaving, joining } = this.#asks;
    const stays = (lane: string): boolean => !leaving.has(lane) && !joining.has(lane);
    const isHere = (lane: string): boolean =>
      (lanes.includes(lane) && stays(lane)) ||
      added.some(({ id }) => id === lane) ||
      moves.some(({ ids }) => ids.includes(lane));
    return (this.#asks.services.get(platform) ?? []).filter(({ ends }) => isHere(ends[1]));
  }

  /** the platforms that serve the stack's lanes afterwards, those that did first */
  get serving(): string[] {
    return this.#stack.platforms.filter(
      (p) => this.#namedBy(p).length > 0 || this.#rows.all.some(({ id }) => this.#serves(p, id)),
    );
  }

  /** `gone`: the lanes the batch removed */
  run(gone: (lane: string) => boolean): void {
    const rows = this.#rows;
    const { areas } = this.#neighbours;
    for (const { id } of rows.all.filter((row) => gone(row.id))) rows.take(id);
    const isServed = (id: string): boolean =>
      this.#named.has(id) || this.#stack.platforms.some((p) => this.#serves(p, id));
    const [held, gathered] = [this.#neighbours.held(rows.all), this.#neighbours.gathered(rows.all)];
    rows.serve(isServed);
    const chains = new LaneChains(rows.all, undefined);
    for (const link of held) chains.add(link);
    for (const lanes of [...areas.among(rows.all), ...gathered]) chains.gather(lanes);
    rows.arrange(chains.order());
    const { added, moves } = this.#stack;
    const [lanes, requests] = [[...added], [...moves]];
    while (lanes.length > 0 || requests.length > 0) {
      const isAdd = (lanes[0]?.request.op ?? Infinity) <= (requests[0]?.op ?? Infinity);
      if (isAdd) this.#add(lanes.shift()!);
      else this.#move(requests.shift()!);
    }
    // a move says where the lanes stand
    if (this.#stack.moves.length === 0) this.#bringTogether();
  }

  /**
   * The lanes that a connect of the batch names stand as it needs them, where no lane that works
   * with another is parted for that: first two that are to work together, then those that are
   * to share a team, which can stand beside a lane between them too. Those of one area
   * (area-lanes.ts) stay together, so two of different ones go to the ends that face each other.
   */
  #bringTogether(): void {
    const { all } = this.#rows;
    const chains = new LaneChains(all, this.#lowest);
    const links = this.#neighbours.held(all);
    const held = links.map((link) => chains.add(link));
    const isHeld = ({ ends }: LaneLink): boolean =>
      links.some((link) => ends.every((lane) => link.ends.includes(lane)));
    for (const link of this.#asks.pairs) if (!isHeld(link)) chains.add(link);
    // what a batch does not ask for stays where it can, an area before a team beside several lanes
    const { areas } = this.#neighbours;
    const gathered = [...areas.among(all), ...this.#neighbours.gathered(all)];
    for (const lanes of [...gathered, ...this.#neighbours.asked(all)]) chains.gather(lanes);
    if (held.every(Boolean)) this.#rows.arrange(chains.order());
  }

  /**
   * The lane that works with what is right below it, as drawn, or as asked with a platform that
   * serves nobody here, else one of those that are to share a team with a platform
   */
  get #lowest(): string | undefined {
    const { all } = this.#rows;
    const lowest = all.at(-1)?.id;
    if (lowest === undefined || this.#neighbours.isHeld(lowest)) return lowest;
    const { serving } = this;
    const asked = this.#stack.platforms
      .filter((p) => !serving.includes(p))
      .map((p) => this.#asks.workingWith.get(p));
    const isFree = ({ isServed }: StackRow): boolean => serving.length === 0 || isServed;
    const free = all.filter(isFree).map(({ id }) => id);
    return (
      free.find((id) => asked.includes(id)) ??
      this.#neighbours.lastWith(this.#stack.platforms, free)
    );
  }

  #add({ id, hint }: NewTeam): void {
    const at = hint && this.#beside(hint.anchor, hint.side === "above");
    const isJoining = !this.#asks.namesServed && (at?.isServed ?? this.serving.length > 0);
    const isServed = this.#named.has(id) || isJoining;
    const [from, to] = isServed
      ? [this.#rows.unserved, this.#lowestSlot]
      : [0, Math.min(this.#rows.unserved, this.#lowestSlot)];
    if (at === undefined) {
      const slot = this.#neighbours.slot(id, this.#rows.all, from, to);
      this.#rows.insert(slot.at, { id, isServed }, slot.along);
      return;
    }
    const index = this.#neighbours.beyondPair(this.#rows.all, at.index, at.along, [from, to]);
    this.#rows.insert(index, { id, isServed }, at.along);
  }

  /** right below the lowest lane, or above it where that works with a platform in another way */
  get #lowestSlot(): number {
    const { all } = this.#rows;
    const lowest = all.at(-1);
    const isHeld = lowest !== undefined && this.#neighbours.isHeld(lowest.id);
    return isHeld ? all.length - 1 : all.length;
  }

  /** above or below a lane of the stack, or right above its platforms, but for a lowest lane that they are tied to */
  #beside(
    anchor: string,
    isAbove: boolean,
  ): { readonly index: number; readonly isServed: boolean; readonly along: Along } {
    const index = this.#rows.indexOf(anchor);
    if (index >= 0) {
      const { isServed } = this.#rows.all[index]!;
      return isAbove
        ? { index, isServed, along: "lower" }
        : { index: index + 1, isServed, along: "upper" };
    }
    return { index: this.#lowestSlot, isServed: this.serving.length > 0, along: "upper" };
  }

  /** a move to where the lanes stand already changes nothing; a lane that is served no longer goes above the break, wherever it is to go */
  #move({ ids, hint }: MoveRequest): void {
    const moving = this.#rows.all.filter((row) => ids.includes(row.id));
    const others = this.#rows.all.filter((row) => !ids.includes(row.id));
    const from = ids.filter((id) => this.#rows.indexOf(id) < 0);
    const isAbove = hint.side === "above";
    const at = others.findIndex((row) => row.id === hint.anchor);
    const index = at < 0 ? others.length : at + (isAbove ? 0 : 1);
    const order = [...others.slice(0, index), ...moving, ...others.slice(index)];
    if (from.length === 0 && order.every((row, i) => row === this.#rows.all[i])) return;
    for (const { id } of moving) this.#rows.take(id);
    const beside = this.#beside(hint.anchor, isAbove);
    const { along } = beside;
    let slot = beside.index;
    for (const id of [...moving.map((row) => row.id), ...from]) {
      const isServed = this.#named.has(id) || (beside.isServed && !this.#ended.has(id));
      const { unserved, all } = this.#rows;
      const [first, last] = isServed ? [unserved, all.length] : [0, unserved];
      const free = this.#neighbours.beyondPair(all, slot, along, [first, last]);
      if (free !== slot && slot >= first && slot <= last) this.#sayBeyond(id, slot, free);
      this.#rows.insert(free, { id, isServed }, !isServed && slot > unserved ? "upper" : along);
      // the next one stands below this one
      slot = Math.max(slot, free) + 1;
    }
  }

  /** a lane that was to stand between two that work together */
  #sayBeyond(id: string, slot: number, free: number): void {
    const { all } = this.#rows;
    const [upper, lower] = all.slice(slot - 1, slot + 1).map((row) => cut(row.id));
    const where = free < slot ? `above ${cut(all[free]!.id)}` : `below ${cut(all[free - 1]!.id)}`;
    this.#log.also(`${cut(id)} stands ${where}, as ${upper} and ${lower} work together`);
  }

  #namedBy(platform: string): string[] {
    return this.connectsOf(platform).map(({ ends }) => ends[1]);
  }

  #serves(platform: string, lane: string): boolean {
    return this.#served.lanesOf(platform).has(lane);
  }
}
