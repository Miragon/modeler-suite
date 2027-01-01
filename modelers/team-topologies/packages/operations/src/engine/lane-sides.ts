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
import type { FoundLanes } from "./found-lanes.js";
import type { FurtherPlatforms } from "./further-platforms.js";
import type { HubTeams } from "./hub-teams.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneGrid, type LaneSide } from "./lane-grid.js";
import type { LaneGroups } from "./lane-groups.js";
import type { LaneLog } from "./lane-log.js";
import { LaneUnders } from "./lane-unders.js";
import { ListsByKey } from "./lists-by-key.js";
import { FEW } from "./named.js";
import type { Anchor } from "./requests.js";
import type { Scene } from "./scene.js";
import { SceneSlots } from "./scene-slots.js";
import type { ServedLanes } from "./served-lanes.js";
import type { SideMates } from "./side-mates.js";
import { type Seat, SideRoom } from "./side-room.js";
import type { Ties } from "./ties.js";
import type { UprightOffer } from "./upright-offer.js";

/** a team beside lanes or platforms as it was drawn */
interface Beside {
  readonly side: LaneSide;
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
  readonly #further: FurtherPlatforms;
  readonly #hubs: HubTeams;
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
  /** those that get out of the way of these */
  readonly #idle: ReadonlySet<string>;
  readonly #mates: SideMates;
  readonly #ties: Ties;
  readonly #served: ServedLanes;
  /** those that get their places after these: over the end of a platform (over-platforms.ts) */
  readonly #later: readonly string[];

  constructor(found: FoundLanes, upright: UprightOffer, later: readonly string[]) {
    const { scene, drawn, asks, log, ends, groups, further, hubs, mates } = found;
    this.#further = further;
    this.#hubs = hubs;
    this.#groups = groups;
    this.#upright = upright;
    this.#later = later;
    this.#mates = mates;
    this.#ties = found.ties;
    this.#idle = found.idle;
    this.#served = found.served;
    this.#scene = scene;
    this.#drawn = drawn;
    this.#asks = asks;
    this.#log = log;
    // a new team may have the id of one that went
    const stands = (id: string): boolean => scene.isPlaced(id) && !asks.isNew(id);
    this.#busy = new Set(
      [...ends.values()].flatMap(({ between }) => between?.filter(stands) ?? []),
    );
    this.#unders = new LaneUnders(found);
    for (const { team, row } of asks.beside) {
      const isThere = scene.isPlaced(row) && !asks.leaving.has(row);
      // a grouping stays with its lanes, wherever the row stands
      const isFree = !groups.has(team) && hubs.of(team) === undefined;
      if (isThere && isFree && !scene.leavesOuter(team, row)) this.#asked.add(team, row);
    }
    // one under a lane gets its place with that (lane-unders.ts), and a new platform that no lane needs comes later
    const isComing = (row: string): boolean => scene.isPlaced(row) || asks.others.has(row);
    for (const { team, under, beside, isAsked } of hubs.all)
      if (under === undefined && isAsked && beside.every(isComing))
        for (const row of beside) this.#asked.add(team, row);
    const isOther = (id: string): boolean =>
      hubs.of(id)?.isAsked || hubs.of(id)?.under !== undefined;
    for (const [id, { between, arrangement }] of found.endsBefore) {
      if (between === undefined || arrangement !== "side-by-side") continue;
      const [left, right] = between;
      if (drawn.isRow(left) === drawn.isRow(right)) continue;
      const isLeft = drawn.isRow(right);
      const [team, row] = isLeft ? [left, right] : [right, left];
      // a grouping goes with the lanes in it, and a lane that left one as its last stands beside nothing
      if (!stands(team) || !drawn.has(team) || isOther(team)) continue;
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
    const isToCome = (team: string): boolean =>
      !this.#mates.isSeated(team) || this.#hubs.of(team)?.isAsked === true;
    const added = [...this.#asked.all].filter(([team]) => isToCome(team));
    const come = added.filter(([team, rows]) => !this.#isAt(team, rows));
    for (const [team, rows] of added.filter((at) => !come.includes(at))) this.#stay(team, rows);
    const lanes = [...grids.keys()].reverse();
    const slots = new SceneSlots(
      this.#scene,
      [
        ...this.#seats.keys(),
        ...come.map(([team]) => team),
        ...lanes.flatMap((lane) => this.#unders.of(lane)),
        ...this.#idle,
        ...this.#later,
        ...this.#groups.ids,
      ],
      (id) => (this.#asks.isNew(id) ? undefined : this.#drawn.box(id)),
      (id, other) => this.#mates.of(id).includes(other),
    );
    const found = { scene: this.#scene, asks: this.#asks, groups: this.#groups };
    // one under the end of a lane that works with what is left of it, and could not give way to the right
    const isHeld = (team: string): boolean =>
      this.#hubs.of(team)?.isAsked !== true &&
      !this.#beside.has(team) &&
      this.#ties.of(team, "left").some((row) => this.#drawn.isRow(row));
    const room = new SideRoom(found, slots, (team) => this.#seatOf(team), isHeld);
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
      const last = isLeft
        ? -1
        : Math.max(-1, ...rows.map((row) => lanes.indexOf(this.#laneOf(row))));
      if (last < 0) this.#seat(team, rows, room);
      else after.add(lanes[last]!, team);
    }
    for (const lane of lanes) {
      const platforms = this.#further.at(lane).under.filter((id) => this.#scene.isPlaced(id));
      const stood = platforms.map((id) => this.#scene.box(id));
      const by = this.#unders.draw(lane, grids.get(lane)!, slots);
      for (const [i, id] of platforms.entries()) {
        this.#take(id, stood[i]!);
        this.#carry(id);
      }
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

  /** the lane that a row gets its place with: a further platform with the lowest of its lanes */
  #laneOf(row: string): string {
    return this.#further.lowestOf(row) ?? row;
  }

  /** the teams that stand right of a row and of no other, once all are drawn */
  rightOf(row: string): string[] {
    const teams = new Set([...this.#beside.keys(), ...this.#seats.keys()]);
    return [...teams].filter((team) => {
      const { side, rows } = this.#seatOf(team)!;
      return side === "right" && rows.length === 1 && rows[0] === row;
    });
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

  /** whether the interaction that the batch asks for has its seat between a team and a row as they stand; one that a `set` connects anew has another, and so has that of a team under the end of the lane */
  #faces(team: string, row: string): boolean {
    const { request } = this.#asks.beside.find((at) => at.team === team && at.row === row)!;
    if (request.verb === "set" || this.#hubs.isUnder(team, row)) return false;
    return this.#scene.areFacing([team, row], this.#scene.interaction(request.id)!.size);
  }

  #move(id: string, dx: number, dy: number): void {
    if (Box.hundredths(dx) === 0 && Box.hundredths(dy) === 0) return;
    this.#scene.put(id, this.#scene.box(id).movedBy({ dx, dy }));
  }

  /** the teams beside a further platform alone go with it, where one on its other side would lie on something then (`#amiss`) */
  #take(platform: string, from: Box): void {
    const { dx, dy } = Box.shift(from, this.#scene.box(platform));
    for (const [team, { is }] of this.#beside)
      if (is.length === 1 && is[0] === platform) this.#move(team, dx, dy);
  }

  /** and so does a platform that works with that alone */
  #carry(platform: string): void {
    if (this.#asks.isNew(platform)) return;
    const by = Box.shift(this.#drawn.box(platform), this.#scene.box(platform));
    for (const other of this.#ties.of(platform, "right")) {
      const isAlone = !this.#asks.isNew(other) && this.#ties.all(other).length === 1;
      if (!isAlone || this.#asks.typeOf(other) !== "platform") continue;
      const { dx, dy } = Box.shift(this.#scene.box(other), this.#drawn.box(other).movedBy(by));
      this.#move(other, dx, dy);
    }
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
   * Those that went along but may not stay there: they lie on a lane that is drawn, on a platform or on
   * a team that works with others, and did not before, or stand right of several lanes of which one
   * ends further out now
   */
  #amiss(slots: SceneSlots, drawn: Pick<ReadonlyMap<string, LaneGrid>, "has">): string[] {
    const isAtWork = (id: string): boolean => this.#busy.has(id) || this.#served.isServed(id);
    const isIn = (id: string): boolean =>
      drawn.has(id) ||
      isAtWork(id) ||
      this.#asks.isNew(id) ||
      this.#scene.team(id)?.type === "platform";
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
    for (const [id, seat] of plan) this.#seats.set(id, seat);
  }

  #newSeats(team: string, rows: readonly string[]): Seat[] {
    const { type, size } = this.#scene.team(team)!;
    const hint = this.#asks.others.get(team)?.hint;
    // over the end of a platform (over-platforms.ts)
    const isOver = this.#hubs.of(team) !== undefined;
    const sides = isOver
      ? (["right"] as const)
      : hint
        ? LaneSides.#sidesBy(hint, rows)
        : this.#sidesOf(type, rows);
    const height = LaneGrid.ownHeight(type, size.height);
    return sides.map((side) => ({ side, rows, size: { width: size.width, height } }));
  }

  /** the side a type stands on, then the other; a platform goes where it is out of the grouping of its lanes, if one side is */
  #sidesOf(type: TeamType, rows: readonly string[]): LaneSide[] {
    const sides: LaneSide[] = type === "enabling" ? ["left", "right"] : ["right", "left"];
    if (type !== "platform") return sides;
    const isIn = (side: LaneSide): boolean =>
      rows.some((row) => this.#groups.reachesPast(row, side, this.#scene));
    const out = sides.filter((side) => !isIn(side));
    return out.length > 0 ? out : sides;
  }

  /** the side of its rows that a hint names, none where it names another place: the placement pass goes by that */
  static #sidesBy({ side, anchor }: Anchor, rows: readonly string[]): LaneSide[] {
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
    const isThere = isNear && level.every(isTheirs) && rows.every((id) => level.includes(id));
    return isThere && (this.#hubs.of(team) === undefined || box.x > this.#scene.box(rows[0]!).x);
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
    const slots = new SceneSlots(this.#scene, [
      ...seats.keys(),
      ...[...seats.keys()].flatMap((id) => this.#mates.of(id)),
      ...this.#idle,
      ...this.#later,
      ...[...this.#groups.ids].filter((id) => !at.has(id)),
    ]);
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
        this.#log.did(
          team,
          `resized ${cut(team)} to its own height, as it works with no lane beside it`,
        );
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
