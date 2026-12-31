/**
 * The teams at the lanes after a batch, once the stacks are drawn (stack-drawing.ts): one
 * beside lanes goes with them, and where it is to stand beside others than before it is drawn
 * by the rule of a redraw (beside-lanes.ts). A new one stands on the side its type stands on,
 * else on the other. The lanes from the lowest up, as an extension takes the room beside
 * those below it (lane-unders.ts).
 */
import { cut, idList, type Rect, SIDE_WORDS } from "@miragon/modeler-operations";
import type { TeamNode, TeamType } from "@miragon/team-topologies-schema-model";

import { TeamArrangement } from "./arrangement.js";
import { BesideLanes } from "./beside-lanes.js";
import { Box } from "./box.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import type { Pair } from "./ends.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneGrid } from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import type { LaneLog } from "./lane-log.js";
import { LaneUnders } from "./lane-unders.js";
import { ListsByKey } from "./lists-by-key.js";
import { FEW } from "./named.js";
import type { Anchor } from "./requests.js";
import type { Scene } from "./scene.js";
import { SceneSlots } from "./scene-slots.js";
import { type Seat, type Side, SideRoom } from "./side-room.js";
import type { UprightOffer } from "./upright-offer.js";

/** a team beside lanes or platforms as it was drawn */
interface Beside {
  readonly side: Side;
  /** those it had an interaction with, those of them that still stand, and those it still has one with */
  readonly was: string[];
  readonly stand: string[];
  readonly is: string[];
}

export class LaneSides {
  readonly #scene: Scene;
  readonly #drawn: DrawnStacks;
  readonly #asks: LaneAsks;
  readonly #groups: LaneGroups;
  readonly #log: LaneLog;
  readonly #unders: LaneUnders;
  readonly #upright: UprightOffer;
  /** those that stood beside lanes */
  readonly #beside = new Map<string, Beside>();
  /** the rows that the connects name for each team */
  readonly #asked = new ListsByKey<string>();
  /** the teams with an interaction that the ops left */
  readonly #busy: ReadonlySet<string>;
  /** those that do not just go along with their lanes */
  readonly #seats = new Map<string, Seat>();
  /** those that work with nobody and stand where one of these goes: they get out of its way (lane-clearance.ts) */
  readonly #loose = new Set<string>();

  constructor(found: FoundLanes, upright: UprightOffer) {
    const { scene, drawn, asks, log, ends, groups } = found;
    this.#groups = groups;
    this.#upright = upright;
    this.#scene = scene;
    this.#drawn = drawn;
    this.#asks = asks;
    this.#log = log;
    // a new team may have the id of one that went
    const stands = (id: string): boolean => scene.isPlaced(id) && !asks.isNew(id);
    this.#busy = new Set(
      [...ends.values()].flatMap(({ between }) => between?.filter(stands) ?? []),
    );
    this.#unders = new LaneUnders(found, (team) => this.#busy.has(team));
    for (const { team, row } of asks.beside)
      if (scene.isPlaced(row) && !scene.leavesOuter(team, row)) this.#asked.add(team, row);
    for (const [id, { between, arrangement }] of found.endsBefore) {
      if (between === undefined || arrangement !== "side-by-side") continue;
      const [left, right] = between;
      if (drawn.isRow(left) === drawn.isRow(right)) continue;
      const isLeft = drawn.isRow(right);
      const [team, row] = isLeft ? [left, right] : [right, left];
      // a grouping goes with the lanes in it
      if (!stands(team) || groups.has(team)) continue;
      const side = isLeft ? "left" : "right";
      const beside = this.#beside.get(team) ?? { side, was: [], stand: [], is: [] };
      this.#beside.set(team, beside);
      beside.was.push(row);
      if (!stands(row)) continue;
      beside.stand.push(row);
      if (ends.has(id)) beside.is.push(row);
    }
  }

  /** `grids`: that of its stack, by a lane that is drawn */
  draw(grids: ReadonlyMap<string, LaneGrid>): void {
    for (const [team, at] of this.#beside) this.#follow(team, at);
    const added = [...this.#asked.all].filter(([team]) => !this.#busy.has(team));
    const come = added.filter(([team, rows]) => !this.#isAt(team, rows));
    for (const [team, rows] of added.filter((at) => !come.includes(at))) this.#stay(team, rows);
    const lanes = [...grids.keys()].reverse();
    const slots = new SceneSlots(
      this.#scene,
      [
        ...this.#seats.keys(),
        ...come.map(([team]) => team),
        ...lanes.flatMap((lane) => this.#unders.of(lane)),
        ...this.#groups.ids,
      ],
      (id) => (this.#asks.isNew(id) ? undefined : this.#drawn.box(id)),
    );
    const found = { scene: this.#scene, asks: this.#asks, groups: this.#groups };
    const room = new SideRoom(found, slots, {
      seatOf: (team) => this.#seatOf(team),
      isLoose: (team) => this.#isLoose(team),
    });
    for (const team of this.#amiss(slots, grids)) {
      this.#seats.set(team, this.#seatOf(team)!);
      slots.leave(team);
    }
    const rowsOf = new Map([
      ...[...this.#seats].map(([team, { rows }]) => [team, rows] as const),
      ...come,
    ]);
    // a team right of its lanes gets its box once the ends of all of them are known, so after the last to be drawn
    const after = new ListsByKey<string>();
    for (const [team, rows] of rowsOf) {
      const isLeft = this.#seats.get(team)?.side === "left";
      const last = isLeft ? -1 : Math.max(-1, ...rows.map((row) => lanes.indexOf(row)));
      if (last < 0) this.#seat(team, rows, room);
      else after.add(lanes[last]!, team);
    }
    for (const lane of lanes) {
      const by = this.#unders.draw(lane, grids.get(lane)!, slots);
      if (by !== 0) this.#shift(lane, by);
      for (const team of after.of(lane)) this.#seat(team, rowsOf.get(team)!, room);
    }
    for (const team of this.#amiss(slots, grids)) {
      const seat = this.#seatOf(team)!;
      this.#seats.set(team, seat);
      this.#seat(team, seat.rows, room);
    }
    this.#drawSeats();
    for (const team of new Set([...this.#seats.keys(), ...this.#beside.keys()]))
      this.#nameStrangers(team);
  }

  // ── those that stood beside lanes ──

  /** it goes along with its lanes where they all went alike, else it is drawn beside those that it has now */
  #follow(team: string, { side, was, stand, is }: Beside): void {
    const asked = this.#asked.of(team);
    const { type } = this.#scene.team(team)!;
    const { width, height } = this.#scene.box(team);
    const own = this.#busy.has(team) ? height : LaneGrid.idleHeight(type, height);
    const [dy, ...others] = stand.map(
      (id) => Box.shift(this.#drawn.box(id), this.#scene.box(id)).dy,
    );
    // what works with the platform went down with that already
    const goAlong = (by: number): void =>
      this.#move(team, 0, this.#drawn.box(team).y + by - this.#scene.box(team).y);
    // one that grew over several and works with nobody any more gets its own height
    if (dy === undefined || own !== height) {
      if (dy !== undefined) goAlong(dy);
      // one that works with a team which is no lane any more stays there with it
      const isIdle = asked.length === 0 && !this.#busy.has(team);
      if (isIdle && this.#lanes("stream-aligned").length > 0)
        this.#seats.set(team, { side, rows: [], size: { width, height: own } });
      return;
    }
    const isAlike = stand.length === was.length && others.every((other) => other === dy);
    const isJoining = stand.some((id) => this.#asks.joining.has(id));
    if (is.length === 0 || (isAlike && !isJoining)) {
      goAlong(dy);
      if (is.length === 0 || asked.every((row) => this.#faces(team, row))) return;
    }
    const rows = [...new Set([...is, ...asked])];
    const size = { width, height: LaneGrid.ownHeight(type, height) };
    this.#seats.set(team, { side, rows, size });
  }

  /** whether the interaction that the batch asks for has its seat between a team and a row as they stand */
  #faces(team: string, row: string): boolean {
    const { request } = this.#asks.beside.find((at) => at.team === team && at.row === row)!;
    const { size } = this.#scene.interaction(request.id)!;
    const pairs: readonly Pair[] = [
      [team, row],
      [row, team],
    ];
    return pairs.some((pair) => this.#scene.seatOn(pair, size).ok);
  }

  #move(id: string, dx: number, dy: number): void {
    if (Box.hundredths(dx) === 0 && Box.hundredths(dy) === 0) return;
    this.#scene.put(id, this.#scene.box(id).movedBy({ dx, dy }));
  }

  /** the teams beside the end of a lane go with it */
  #shift(lane: string, by: number): void {
    for (const [team, { side, is }] of this.#beside) {
      if (side !== "right" || !is.includes(lane) || this.#seats.has(team)) continue;
      this.#move(team, by, 0);
      const way = by > 0 ? "right" : "left";
      this.#log.did(team, `moved ${cut(team)} ${way} with the end of ${cut(lane)}`);
    }
  }

  // ── those to draw beside other lanes than before ──

  /**
   * Those that went along but may not stay there: they lie on a lane or on a team that works with
   * others, and did not before, or stand right of several lanes of which one ends further out now
   */
  #amiss(slots: SceneSlots, drawn: Pick<ReadonlyMap<string, LaneGrid>, "has">): string[] {
    const isIn = (id: string): boolean =>
      drawn.has(id) || this.#busy.has(id) || this.#asks.isNew(id);
    return [...this.#beside.keys()].filter((team) => {
      const { side, rows } = this.#seatOf(team)!;
      // one that has none left is drawn beside those that a connect names for it
      if (this.#seats.has(team) || (rows.length === 0 && this.#asked.of(team).length > 0))
        return false;
      const box = this.#scene.box(team);
      const isApart =
        side === "right" && rows.length > 1 && rows.some((row) => this.#unders.come(row));
      return isApart || slots.inTheWay(team, box).some(isIn);
    });
  }

  /** where a team beside lanes has or had its place, undefined for any other */
  #seatOf(team: string): Seat | undefined {
    const at = this.#beside.get(team);
    return (
      this.#seats.get(team) ??
      (at && { side: at.side, rows: at.is, size: this.#scene.box(team).size })
    );
  }

  /** takes the room for a team beside its lanes; one that stood there keeps its side before that */
  #seat(team: string, rows: readonly string[], room: SideRoom): void {
    if (rows.length === 0) return;
    const stood = this.#seats.get(team);
    const seats = stood === undefined ? this.#newSeats(team, rows) : SideRoom.bothSides(stood);
    const plan = room.take(team, seats);
    if (plan === undefined) {
      if (stood === undefined && !(this.#asks.isNew(team) && seats.length > 1))
        return room.stay(team);
      throw room.refusal(team, seats, this.#upright);
    }
    for (const [id, seat] of plan)
      if (seat === undefined) this.#loose.add(id);
      else this.#seats.set(id, seat);
  }

  #newSeats(team: string, rows: readonly string[]): Seat[] {
    const { type, size } = this.#scene.team(team)!;
    const hint = this.#asks.others.get(team)?.hint;
    const sides = hint ? LaneSides.#sidesBy(hint, rows) : LaneSides.#sidesOf(type);
    const height = LaneGrid.ownHeight(type, size.height);
    return sides.map((side) => ({ side, rows, size: { width: size.width, height } }));
  }

  /** a team that works with nobody and is no lane */
  #isLoose(team: string): boolean {
    const isIn = this.#busy.has(team) || this.#asks.isNew(team) || this.#asked.of(team).length > 0;
    return !isIn && !TeamArrangement.isRow(this.#scene.team(team)!.type);
  }

  /** the side a type stands on, then the other */
  static #sidesOf(type: TeamType): Side[] {
    return type === "enabling" ? ["left", "right"] : ["right", "left"];
  }

  /** the side of its rows that a hint names, none where it names another place: the placement pass goes by that */
  static #sidesBy({ side, anchor }: Anchor, rows: readonly string[]): Side[] {
    if (!rows.includes(anchor)) return [];
    if (side === "leftOf") return ["left"];
    return side === "rightOf" ? ["right"] : [];
  }

  /** whether a team that the topology had stands beside all of `rows` already, and beside no other */
  #isAt(team: string, rows: readonly string[]): boolean {
    if (this.#asks.isNew(team)) return false;
    const box = this.#scene.box(team);
    const isNear = rows.every((id) => {
      const gap = SideRoom.gap(box, this.#scene.box(id));
      return gap >= 0 && gap < SideRoom.reach;
    });
    const level = this.#level(box, rows);
    const isTheirs = (id: string): boolean => rows.includes(id) || this.#isIn(id, rows);
    return isNear && level.every(isTheirs) && rows.every((id) => level.includes(id));
  }

  /** whether a lane stands in a grouping among `rows` */
  #isIn(lane: string, rows: readonly string[]): boolean {
    return this.#scene.around(lane).some((outer) => rows.includes(outer));
  }

  /** a team that is to work with the rows it stands beside is one of those that go along with them */
  #stay(team: string, rows: readonly string[]): void {
    const side = this.#scene.box(team).x < this.#scene.box(rows[0]!).x ? "left" : "right";
    const had = this.#beside.get(team) ?? { side, was: [], stand: [] };
    this.#beside.set(team, { ...had, is: [...rows] });
  }

  /** the lanes and platforms that a box beside `rows` stands beside, but for a lane that a move takes away and a grouping that is none of `rows` */
  #level({ y, height }: Rect, rows: readonly string[]): string[] {
    const { x, width } = Box.around(rows.map((id) => this.#scene.box(id)))!;
    return this.#scene.hits(
      { x, y, width, height },
      (id, kind) =>
        kind === "team" &&
        TeamArrangement.isRow(this.#scene.team(id)!.type) &&
        (!this.#groups.has(id) || rows.includes(id)) &&
        !this.#asks.leaving.has(id),
    );
  }

  #lanes(type: TeamType): TeamNode[] {
    return this.#scene.teams().filter((team) => team.type === type && !this.#groups.has(team.id));
  }

  #drawSeats(): void {
    const seats = this.#seats;
    if (seats.size === 0) return;
    const ties = {
      of: (id: string, side: string): string[] => {
        const seat = seats.get(id);
        return seat === undefined || seat.side === side ? [] : [...seat.rows];
      },
    };
    const rows = { lanes: this.#lanes("stream-aligned"), platforms: this.#lanes("platform") };
    const teams = [...seats].map(([id, { size }]) => ({ ...this.#scene.team(id)!, size }));
    const others = [...this.#beside.keys()].filter((id) => !seats.has(id));
    // a grouping takes a place only for the teams that work with all of it
    const at = new Set([...seats.values()].flatMap((seat) => seat.rows));
    const groups = [...this.#groups.ids].filter((id) => !at.has(id));
    const slots = new SceneSlots(this.#scene, [...seats.keys(), ...this.#loose, ...groups]);
    new BesideLanes(slots, ties, rows).draw(
      teams,
      others.map((id) => this.#scene.box(id)),
    );
    for (const [team, seat] of seats) this.#say(team, seat);
  }

  // ── what the report says ──

  #say(team: string, { side, rows, for: other }: Seat): void {
    const box = this.#scene.box(team);
    if (rows.length === 0) {
      if (box.height !== this.#drawn.box(team).height)
        this.#log.did(team, `resized ${cut(team)} to its own height, as it works with no team`);
      return;
    }
    const at = this.#beside.get(team);
    if (at === undefined || at.is.length === 0 || at.side !== side) {
      const where = SIDE_WORDS[side === "left" ? "leftOf" : "rightOf"];
      const verb = this.#asks.isNew(team) ? "placed" : "moved";
      const why = other === undefined ? "" : `, out of the way of ${cut(other)}`;
      this.#log.did(team, `${verb} ${cut(team)} ${where} ${idList(rows, FEW, "and")}${why}`);
    } else if (box.height !== this.#drawn.box(team).height)
      this.#log.did(team, `resized ${cut(team)} to the teams it works with`);
  }

  /** a team stands beside a lane that lies between its own, or that its work with ended: a reader takes that for work with it */
  #nameStrangers(team: string): void {
    const at = this.#beside.get(team);
    const rows = this.#seats.get(team)?.rows ?? at?.is ?? [];
    if (rows.length === 0) return;
    const had = at === undefined ? [] : this.#strangersOf(team, at.was);
    const strangers = this.#level(this.#scene.box(team), rows).filter(
      (id) => ![...rows, ...had].includes(id) && !this.#isIn(id, rows),
    );
    if (strangers.length === 0) return;
    const others = idList(strangers, FEW, "and");
    this.#log.also(`${cut(team)} also stands beside ${others}, which it does not work with`);
  }

  /** what a team was drawn beside for nothing */
  #strangersOf(team: string, rows: readonly string[]): string[] {
    if (rows.length === 0) return [];
    const { y, height } = this.#drawn.box(team);
    const { x, width } = Box.around(rows.map((id) => this.#drawn.box(id)))!;
    return this.#drawn.in({ x, y, width, height }).filter((id) => !rows.includes(id));
  }
}
