/**
 * The search for room for a team beside its lanes (lane-sides.ts): on the side where the fewest
 * others make room for it. Those that stand in its way get as low as they may be, else they go
 * to the other side, where the next one may have to leave.
 */
import { cut, type EngineRefusal, idList, type Size } from "@miragon/modeler-operations";
import { INTERACTION_MODE_SPECS } from "@miragon/team-topologies-schema-model";

import { Box } from "./box.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneGrid } from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import { FEW } from "./named.js";
import { RequestRefusals } from "./requests.js";
import type { SceneSlots } from "./scene-slots.js";
import type { Scene } from "./scene.js";
import type { UprightOffer } from "./upright-offer.js";

/** how many places the search for one team looks at before it costs too much */
const MOST = 50;

export type Side = "left" | "right";

/** a team to draw beside `rows`, or level with a lane where it has none any more; `for`: the team it left its side to */
export interface Seat {
  readonly side: Side;
  readonly rows: readonly string[];
  readonly size: Size;
  readonly for?: string;
}

/** the teams that get a seat for one of them, and undefined for one that works with nobody and goes away */
type Plan = ReadonlyMap<string, Seat | undefined>;

/** the teams beside the lanes as they stand */
interface Standing {
  /** where a team has or had its place, undefined for one that is not beside lanes */
  seatOf(team: string): Seat | undefined;
  /** whether it works with nobody, so that it goes out of the way */
  isLoose(team: string): boolean;
}

export class SideRoom {
  /** how far a team may stand from a lane for the narrowest interaction beside it to sit on both */
  static readonly reach = INTERACTION_MODE_SPECS.facilitating.defaultSize.width;

  readonly #scene: Scene;
  readonly #asks: LaneAsks;
  readonly #groups: LaneGroups;
  readonly #slots: SceneSlots;
  readonly #standing: Standing;
  /** how many places the search may still look at */
  #left = 0;

  constructor(
    { scene, asks, groups }: Pick<FoundLanes, "scene" | "asks" | "groups">,
    slots: SceneSlots,
    standing: Standing,
  ) {
    this.#scene = scene;
    this.#asks = asks;
    this.#groups = groups;
    this.#slots = slots;
    this.#standing = standing;
  }

  /** the seats that give a team one of `seats`, whose places are kept from now on; undefined where none has room */
  take(team: string, seats: readonly Seat[]): Plan | undefined {
    this.#left = MOST;
    const plans = seats.flatMap((seat) => this.#roomFor(team, seat, new Map()) ?? []);
    const [plan] = plans.sort((a, b) => a.size - b.size);
    for (const [id, seat] of plan ?? [])
      if (seat !== undefined) this.#slots.keep(id, this.#leastOf(id, seat));
    return plan;
  }

  /** a team stays where it is after all */
  stay(team: string): void {
    this.#slots.stay(team);
  }

  /** a team that stood there keeps its side where it can; one that a hint puts there does */
  static bothSides(seat: Seat): Seat[] {
    return [seat, { ...seat, side: seat.side === "left" ? "right" : "left" }];
  }

  /** the lowest box of a team beside its lanes */
  #leastOf(team: string, { side, rows, size }: Seat): Box {
    const boxes = rows.map((id) => this.#scene.box(id));
    return LaneGrid.lowestBeside(boxes, side, { type: this.#scene.team(team)!.type, size });
  }

  /** how far a box stands from a row beside it */
  static gap(box: Box, row: Box): number {
    return Box.hundredths(Math.max(box.x - row.right, row.x - box.right));
  }

  /** `others`: those that have a seat for it already; undefined where that is no way */
  #roomFor(team: string, seat: Seat, others: Plan): Plan | undefined {
    if (this.#left-- <= 0) return undefined;
    const box = this.#leastOf(team, seat);
    const isTaken = [...others].some(([id, at]) => at && box.overlaps(this.#leastOf(id, at)));
    if (isTaken || this.#outOfReach(box, seat.rows).length > 0) return undefined;
    let plan: Plan = new Map([...others, [team, seat]]);
    for (const other of this.#slots.inTheWay(team, box)) {
      if (this.#standing.isLoose(other)) plan = new Map([...plan, [other, undefined]]);
      if (plan.has(other)) continue;
      const at = this.#standing.seatOf(other);
      const isHinted = this.#asks.others.get(other)?.hint !== undefined;
      if (at === undefined || at.rows.length === 0 || isHinted) return undefined;
      const [here, there] = SideRoom.bothSides(at);
      const next =
        this.#roomFor(other, here!, plan) ?? this.#roomFor(other, { ...there!, for: team }, plan);
      if (next === undefined) return undefined;
      plan = next;
    }
    return plan;
  }

  /** the rows that a box beside them is too far from, and the teams around one */
  #outOfReach(box: Box, rows: readonly string[]): string[] {
    const isFar = (row: Box): boolean => SideRoom.gap(box, row) >= SideRoom.reach;
    // the grouping of its lanes lies under the interaction, as it is no party to that
    const around = rows
      .flatMap((id) => this.#scene.around(id))
      .filter((id) => !this.#groups.has(id));
    return [...around, ...rows.filter((id) => isFar(this.#scene.box(id)))];
  }

  /** that no seat has room; `upright`: what it offers instead */
  refusal(team: string, seats: readonly Seat[], upright: UprightOffer): EngineRefusal {
    const { under, beside } = this.#asks;
    const { rows } = seats[0]!;
    const connects = [...under, ...beside].filter((at) => at.team === team);
    // a team that no connect names is in the way of what an op does to the order of the lanes
    const request = connects[0]?.request ?? this.#asks.onlyReorder;
    const boxes = seats.map((seat) => this.#leastOf(team, seat));
    const far = boxes.map((box) => this.#outOfReach(box, rows));
    const inTheWay = boxes.flatMap((box) => this.#slots.inTheWay(team, box));
    // one of its lanes that a side does not reach takes no room itself
    const others = [...inTheWay, ...far.flat()].filter((id) => !rows.includes(id));
    const blocking = new Set(others.length > 0 ? others : far.flat());
    // lanes of two stacks, say
    const isApart = rows.length > 1 && far.every((ids) => ids.length > 0);
    const why = isApart
      ? "no place beside one of them reaches them all"
      : `${idList([...blocking], FEW, "and")} ${blocking.size === 1 ? "is" : "are"} in the way`;
    const [connect, ...further] = connects;
    const isOne = connect !== undefined && further.length === 0 && rows.length === 1;
    const send = isOne ? upright.of(team, rows[0]!, connect.request) : undefined;
    let way = `; leave ${further.length === 0 ? `this ${request?.kind}` : "one of these connects"} out`;
    if (send) way = `; send instead ${JSON.stringify(send)}, then this connect again`;
    const what =
      `no room for ${cut(team)} beside ${idList(rows, FEW, "and")} on either side: ${why}` +
      (request === undefined ? "" : way);
    return new RequestRefusals(request).refusal("no-room", what, "model", {
      ids: [team, ...rows, ...blocking],
      send,
    });
  }
}
