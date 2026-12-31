/**
 * The teams that a person drew around lanes, as the grouping of an area or of all that a platform
 * serves: they are no lane or platform of a stack themselves. A grouping goes with the lanes in
 * it and grows with them, its edges as far from them as they were. A lane that comes next to
 * lanes of a grouping alone stands in it too, one that a move puts there stays in its own, and so
 * do all lanes of one that move together. A platform that comes under the lanes where the grouping
 * goes on is in it too, and so is a team beside them. One that loses its last lane is none any
 * more, and stays where it is.
 */
import { cut, idList } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";
import { MAX_LANE_GAP, surrounds } from "@miragon/team-topologies-schema-model/interactions";

import { SIDE_GAP, STACK_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import type { LaneAsks, NewTeam } from "./lane-asks.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { LaneLog } from "./lane-log.js";
import { BREAK_GAP, type LaneSide } from "./lane-grid.js";
import { ListsByKey } from "./lists-by-key.js";
import { NAMED } from "./named.js";
import type { MoveRequest } from "./requests.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { StackRows } from "./stack-rows.js";

/** a grouping as it was drawn, with the teams in it then, and those in it as the batch leaves them */
interface Group {
  readonly id: string;
  readonly had: readonly TeamNode[];
  readonly has: Set<string>;
}

/** of the lanes that a batch found: what it asks for, where everything stands and the lines of that */
interface Found {
  readonly asks: LaneAsks;
  readonly scene: Scene;
  readonly log: LaneLog;
  readonly extensions: LaneExtensions;
}

/** a stack of lanes: as drawn, and what comes into it (batch-stacks.ts) */
interface Stack {
  readonly lanes: readonly string[];
  readonly added: readonly NewTeam[];
  readonly moves: readonly MoveRequest[];
}

export class LaneGroups {
  readonly #boxes: ReadonlyMap<string, Box>;
  /** the inner ones first */
  readonly #groups: Map<string, Group>;
  /** those around each team */
  readonly #holding = new ListsByKey<Group>();
  /** those that the ops took away, those that no lane is left in, and the lanes that went out of these */
  readonly #gone = new Set<string>();
  readonly #empty = new Set<string>();
  readonly #left = new Set<string>();

  /** `teams`: as they stood before the batch; `served`: the lanes that the platforms served then */
  constructor(teams: readonly TeamNode[], served: ServedLanes) {
    this.#boxes = new Map(teams.map((team) => [team.id, Box.of(team)]));
    const index = new BoxIndex<TeamNode>();
    for (const team of teams) index.add(Box.of(team), team);
    const isIn = (inner: TeamNode, outer: TeamNode): boolean =>
      inner !== outer && surrounds(this.#boxes.get(outer.id)!, this.#boxes.get(inner.id)!);
    const near = (team: TeamNode): TeamNode[] => index.all(Box.of(team)).map(({ value }) => value);
    const lanes = teams.filter(({ type }) => type === "stream-aligned");
    // one drawn into a lane, as a part of it, leaves that a lane
    const isPart = (inner: TeamNode, outer: TeamNode): boolean =>
      inner.size.width * 2 < outer.size.width;
    const outer = new Set(
      lanes.flatMap((lane) => near(lane).filter((team) => isIn(lane, team) && !isPart(lane, team))),
    );
    const groups = [...outer]
      // nor is one that serves lanes, which stand over it: that is a platform, whatever a person drew into it
      .filter(({ id }) => served.lanesOf(id).size === 0)
      .map((team): Group => {
        const had = near(team).filter((other) => isIn(other, team));
        return { id: team.id, had, has: new Set(had.map(({ id }) => id)) };
      });
    groups.sort((a, b) => a.had.length - b.had.length);
    this.#groups = new Map(groups.map((group) => [group.id, group]));
    for (const group of groups) for (const { id } of group.had) this.#holding.add(id, group);
  }

  get ids(): Iterable<string> {
    return this.#groups.keys();
  }

  has(id: string): boolean {
    return this.#groups.has(id);
  }

  /** whether a team is a grouping, or was one until its last lane went: no lane of a stack, whatever its type */
  isAround(id: string): boolean {
    return this.has(id) || this.#empty.has(id);
  }

  /** a team as the stacks have it: one that no lane is left in is none itself, and parts those above and below it */
  asTeam(team: TeamNode): TeamNode {
    return this.#empty.has(team.id) ? { ...team, type: "enabling" } : team;
  }

  /** whether a lane went out of a grouping that is none any more: its place is that team's */
  hasLeft(id: string): boolean {
    return this.#left.has(id);
  }

  /** the teams in a grouping as it was drawn, none for another team */
  drawnIn(id: string): string[] {
    return this.#groups.get(id)?.had.map((team) => team.id) ?? [];
  }

  /** whether a team belongs in a grouping */
  isIn(id: string, group: string): boolean {
    return this.#groups.get(group)?.has.has(id) === true;
  }

  /** whether a lane stood in a grouping */
  holds(lane: string): boolean {
    return this.#around(lane).length > 0;
  }

  /** whether a team that comes under the end of a lane would stand in a grouping around that */
  reachesUnder(lane: string): boolean {
    const bottomOf = (id: string): number => this.#boxes.get(id)!.bottom;
    return this.#around(lane).some(({ id }) => bottomOf(id) - bottomOf(lane) > STACK_GAP);
  }

  /** whether a team at one side of a lane would stand in a grouping around that, as another team in it reaches further there */
  reachesPast(lane: string, side: LaneSide, scene: Scene): boolean {
    const { x, right } = scene.box(lane);
    const isPast = (box: Box): boolean =>
      side === "left" ? box.x < x - SIDE_GAP : box.right > right + SIDE_GAP;
    return this.#around(lane).some(({ has }) =>
      [...has].some((id) => scene.isPlaced(id) && isPast(scene.box(id))),
    );
  }

  /** the grouping whose edge lies between two lanes, if any: no platform serves both through their stack */
  between(one: string, other: string): string | undefined {
    const near = [...this.#around(one), ...this.#around(other)];
    return near.find(({ has }) => has.has(one) !== has.has(other))?.id;
  }

  /** the groupings around a lane, but for those that the batch leaves none */
  #around(lane: string): Group[] {
    return this.#holding.of(lane).filter(({ id }) => this.has(id) && !this.#gone.has(id));
  }

  /** once the stacks are known: those that the ops leave no lane in are none any more, which a line says of each; whether there are any */
  release(stacks: readonly Stack[], { scene, asks, log }: Found): boolean {
    const left = [...this.#groups.values()].filter((group) => {
      const { id } = group;
      if (!scene.isPlaced(id) || asks.leaving.has(id)) {
        this.#gone.add(id);
        return false;
      }
      if (this.#staying(group, scene, asks).length > 0) return false;
      // new lanes in the place of all of them stand in it
      return !stacks.some(
        ({ lanes, added, moves }) =>
          added.length + moves.length > 0 &&
          lanes.length > 0 &&
          LaneGroups.#hasAll(group.has, lanes),
      );
    });
    for (const { id, had } of left) {
      this.#groups.delete(id);
      this.#empty.add(id);
      for (const team of had)
        if (!scene.isPlaced(team.id) || asks.leaving.has(team.id)) this.#left.add(team.id);
      log.also(`no lane stands in ${cut(id)} any more`);
    }
    return left.length > 0;
  }

  static #hasAll(has: ReadonlySet<string>, lanes: readonly string[]): boolean {
    return lanes.every((lane) => has.has(lane));
  }

  /** the lanes that a grouping had and that still are lanes of some stack */
  #staying({ had }: Group, scene: Scene, asks: LaneAsks): string[] {
    const isLane = (id: string): boolean =>
      scene.team(id)?.type === "stream-aligned" && !asks.isNew(id) && !this.#groups.has(id);
    return had.map(({ id }) => id).filter((id) => isLane(id) && !asks.leaving.has(id));
  }

  /** the lanes of a stack from the top as the batch leaves them: those that come into it or go elsewhere in it may go out of a grouping, or into one */
  take(stack: Stack, lanes: readonly string[], found: Found): void {
    const { scene, asks, extensions } = found;
    const come = this.#coming(stack, lanes, asks);
    const next = LaneGroups.#nextOf(lanes, new Set(come));
    const named = [...LaneGroups.#anchors(stack).values()].flatMap((id) => id ?? []);
    const near = [...come, ...[...next.values()].flat(), ...stack.lanes.slice(0, 1), ...named];
    const groups = [...new Set(near.flatMap((id) => this.#around(id)))];
    // one that all its lanes move with goes along, where they stand together again
    const moved = new Set(stack.moves.flatMap(({ ids }) => ids));
    const areTogether = (all: readonly string[]): boolean => {
      if (!all.every((lane) => moved.has(lane))) return false;
      const places = all.map((lane) => lanes.indexOf(lane));
      return Math.max(...places) - Math.min(...places) < places.length;
    };
    const together = new Set(
      groups
        .map((group) => this.#staying(group, scene, asks))
        .filter(areTogether)
        .flat(),
    );
    for (const group of groups) {
      const { has } = group;
      const was = new Set(come.filter((lane) => has.has(lane)));
      // below the last lane in it, it would come on a team under that one
      const isPast = (lane: string): boolean =>
        extensions.under(lanes[lanes.indexOf(lane) - 1] ?? "").some(({ id }) => !has.has(id));
      // new lanes in the place of all that stood there
      const isAll =
        come.length === lanes.length &&
        stack.lanes.length > 0 &&
        LaneGroups.#hasAll(has, stack.lanes);
      const isIn = (lane: string): boolean => {
        if (isAll) return true;
        if (together.has(lane)) return was.has(lane);
        const beside = next.get(lane)!.map((other) => has.has(other));
        if (was.has(lane)) return beside.includes(true);
        const isBetween = beside.length > 1;
        return beside.length > 0 && !beside.includes(false) && (isBetween || !isPast(lane));
      };
      const stand = new Set(come.filter(isIn));
      for (const lane of come)
        if (stand.has(lane)) has.add(lane);
        else has.delete(lane);
      const free = come.filter((lane) => !together.has(lane));
      LaneGroups.#say(group, { was, come: free }, stack, found.log);
    }
  }

  /**
   * The lanes below a gap make room where a team comes under the end of a lane above it that is
   * not the last of its grouping: that goes around the team, which reaches further down than its
   * lanes. Not where all these stand in one grouping, as that goes around the lanes below anyway
   */
  makeRoom(rows: StackRows, { scene, asks }: Found): void {
    for (const [at, { id: next, gap }] of rows.all.entries()) {
      const last = rows.all[at - 1]?.id;
      if (last === undefined || gap <= MAX_LANE_GAP) continue;
      if (!this.holds(last) || this.between(last, next) === undefined) continue;
      let [reach, up] = [0, 0];
      for (const { id, gap: over } of rows.all.slice(0, at).reverse()) {
        if (this.between(id, last) !== undefined) break;
        for (const { team, row } of asks.under)
          if (row === id && id !== last && asks.isAlone(team))
            reach = Math.max(reach, STACK_GAP + scene.box(team).height - up);
        up += over + scene.box(id).height;
      }
      if (reach > 0) rows.widen(at, BREAK_GAP + reach);
    }
  }

  /** the lanes that are new in a stack or elsewhere in it: a move to where they stand already takes none out of a grouping */
  #coming({ lanes: drawn, moves }: Stack, lanes: readonly string[], asks: LaneAsks): string[] {
    const [stood, now] = [new Set(drawn), new Set(lanes)];
    const [before, after] = [
      drawn.filter((id) => now.has(id)),
      lanes.filter((id) => stood.has(id)),
    ];
    const isSame = after.every((id, i) => id === before[i]);
    const moved = new Set(isSame ? [] : moves.flatMap(({ ids }) => ids));
    return lanes.filter((id) => asks.isNew(id) || asks.joining.has(id) || moved.has(id));
  }

  /** what the ops put each lane beside, that comes into a stack or goes elsewhere in it */
  static #anchors({ added, moves }: Stack): ReadonlyMap<string, string | undefined> {
    return new Map([
      ...added.map((lane) => [lane.id, lane.hint?.anchor] as const),
      ...moves.flatMap(({ ids, hint }) => ids.map((lane) => [lane, hint.anchor] as const)),
    ]);
  }

  /** a line for the lanes that a grouping is drawn around now, for those that went out of it, and for those that an op puts beside one in it */
  static #say(
    { id, has }: Group,
    { was, come }: { readonly was: ReadonlySet<string>; readonly come: readonly string[] },
    stack: Stack,
    log: LaneLog,
  ): void {
    const anchors = LaneGroups.#anchors(stack);
    const isBeside = (lane: string): boolean => has.has(anchors.get(lane) ?? "");
    const [stand, out] = [
      come.filter((lane) => has.has(lane)),
      come.filter((lane) => !has.has(lane)),
    ];
    const lines = [
      ["drawn around", stand.filter((lane) => !was.has(lane)), " too now"],
      ["no longer drawn around", out.filter((lane) => was.has(lane)), ""],
      ["not drawn around", out.filter((lane) => !was.has(lane) && isBeside(lane)), ""],
    ] as const;
    for (const [what, ids, since] of lines)
      if (ids.length > 0) log.also(`${cut(id)} is ${what} ${idList(ids, NAMED, "and")}${since}`);
  }

  /** the lanes that stand next to each one of `come`, but for others of these */
  static #nextOf(
    lanes: readonly string[],
    come: ReadonlySet<string>,
  ): ReadonlyMap<string, string[]> {
    const next = new Map([...come].map((id) => [id, [] as string[]]));
    for (const from of [lanes, lanes.toReversed()]) {
      let last: string | undefined;
      for (const id of from)
        if (!come.has(id)) last = id;
        else if (last !== undefined) next.get(id)!.push(last);
    }
    return next;
  }

  /** draws them around what stands in them now, a platform or a team at the lanes that the batch puts there too */
  draw({ scene, asks, log }: Found): void {
    const teams = [...asks.under, ...asks.beside, ...asks.over].map(({ team }) => team);
    const mates = asks.mates.flatMap(({ ends }) => ends);
    const platforms = [
      ...asks.platforms.map(({ id }) => id),
      ...[...asks.partners.all].map(([id]) => id),
    ];
    const given = [...new Set([...platforms, ...teams, ...mates])].filter(
      (id) => scene.kindOf(id) === "team" && scene.given.has(id),
    );
    for (const group of this.#groups.values()) {
      const { id, has } = group;
      const was = this.#boxes.get(id)!;
      const box = this.#boxAround(group, scene, asks.leaving);
      if (box === undefined) continue;
      // one beside the lanes that reaches over its edge there is outside
      const isIn = (team: string): boolean => {
        const at = scene.box(team);
        const isWithin = at.x >= box.x && at.right <= box.right;
        return box.overlaps(at) && (isWithin || scene.team(team)!.type === "platform");
      };
      for (const team of given.filter((other) => !has.has(other) && isIn(other))) {
        has.add(team);
        log.also(`${cut(id)} is drawn around ${cut(team)} too now`);
      }
      const to = this.#boxAround(group, scene, asks.leaving)!;
      if (to.is(scene.box(id))) continue;
      scene.put(id, to);
      if (to.width !== was.width || to.height !== was.height)
        log.did(id, `resized ${cut(id)} to the lanes in it`);
    }
  }

  /**
   * The box of a grouping: its edges are as far from the lanes in it as they were, and no nearer to
   * what stands in it than its nearest one was. Undefined where it is not to be drawn, or no lane
   * is left in it.
   */
  #boxAround({ id, had, has }: Group, scene: Scene, leaving: ReadonlySet<string>): Box | undefined {
    const inside = [...has].filter((team) => scene.isPlaced(team) && !leaving.has(team));
    const lanes = inside.filter((team) => scene.team(team)!.type === "stream-aligned");
    if (!scene.isPlaced(id) || leaving.has(id) || lanes.length === 0) return undefined;
    const was = this.#boxes.get(id)!;
    const stood = Box.around(had.map(Box.of))!;
    const [from, to] = [
      Box.around(had.filter(({ type }) => type === "stream-aligned").map(Box.of))!,
      Box.around(lanes.map((team) => scene.box(team)))!,
    ];
    const along = {
      x: was.x + to.x - from.x,
      y: was.y + to.y - from.y,
      width: was.width + to.width - from.width,
      height: was.height + to.height - from.height,
    };
    const least = Math.min(
      stood.x - was.x,
      stood.y - was.y,
      was.right - stood.right,
      was.bottom - stood.bottom,
    );
    const all = Box.around(inside.map((team) => scene.box(team)))!;
    const around = {
      x: all.x - least,
      y: all.y - least,
      width: all.width + 2 * least,
      height: all.height + 2 * least,
    };
    const box = Box.around([along, around])!;
    const [left, top] = [Box.hundredths(box.x), Box.hundredths(box.y)];
    const [width, down] = [Box.hundredths(box.width), Box.hundredths(box.height)];
    return new Box({ x: left, y: top, width, height: down });
  }
}
