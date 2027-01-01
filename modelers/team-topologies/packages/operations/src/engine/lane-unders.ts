/**
 * The teams under the extensions of the lanes after a batch (lane-extensions.ts): those that
 * serve one lane alone, and the further platforms, each under the lowest of its lanes. One that
 * stands there stays, unless what the batch drew comes over it: then it goes on to the right,
 * and the lane with it. The other lanes of a further platform end as far out as that does. A
 * lane that lost one of them ends over the last of the others, or where the other lanes of its
 * stack do. One that runs on the platform too reaches down to that.
 */
import { cut } from "@miragon/modeler-operations";
import { TEAM_TYPE_SPECS, type TeamNode } from "@miragon/team-topologies-schema-model";

import { STACK_GAP, TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import type { FoundLanes } from "./found-lanes.js";
import type { FurtherPlatforms } from "./further-platforms.js";
import type { HubTeams } from "./hub-teams.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneExtensions } from "./lane-extensions.js";
import { LaneGrid, PLATFORM_HEIGHT } from "./lane-grid.js";
import type { LaneLog } from "./lane-log.js";
import { ListsByKey } from "./lists-by-key.js";
import { RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";
import type { SceneSlots } from "./scene-slots.js";
import type { Ties } from "./ties.js";

/** how wide a further platform is that has no width of its own: a new one, or one as wide as the lanes, which it stood under */
const FURTHER_WIDTH = 200;

export class LaneUnders {
  readonly #scene: Scene;
  readonly #asks: LaneAsks;
  readonly #log: LaneLog;
  readonly #before: LaneExtensions;
  readonly #still: LaneExtensions;
  readonly #further: FurtherPlatforms;
  readonly #hubs: HubTeams;
  readonly #ties: Ties;
  /** the teams that the batch has serve a lane from under its extension, by the lane */
  readonly #new = new ListsByKey<string>();
  /** the interactions of each lane with what is above and below it, but for the teams under its extension */
  readonly #seated = new ListsByKey<string>();
  /** the teams that stood over the end of a platform */
  readonly #over = new ListsByKey<string>();
  /** where the teams stood */
  readonly #was: ReadonlyMap<string, Box>;

  constructor(found: FoundLanes) {
    const { scene, asks, stood, ends, mates } = found;
    this.#scene = scene;
    this.#asks = asks;
    this.#log = found.log;
    this.#before = found.extensionsBefore;
    this.#still = found.extensions;
    this.#further = found.further;
    this.#hubs = found.hubs;
    this.#ties = found.ties;
    for (const { team, row } of asks.under)
      if (this.#hubs.of(team) !== undefined || (!mates.isSeated(team) && this.#isUnder(team, row)))
        this.#new.add(row, team);
    this.#was = new Map(stood.map((team) => [team.id, Box.of(team)]));
    for (const [id, { between, arrangement }] of ends) {
      if (between === undefined || arrangement !== "stacked") continue;
      const [upper, lower] = between;
      // the lane that a triangle was on may have gone
      const [over, on] = between.map((id) => scene.team(id)?.type);
      if (on === "platform" && over !== undefined && !TeamArrangement.isRow(over))
        this.#over.add(lower, upper);
      this.#seated.add(lower, id);
      const isPast =
        LaneExtensions.isExtending(scene.team(lower)!) || found.extensionsBefore.further.has(lower);
      if (!isPast) this.#seated.add(upper, id);
    }
  }

  /** a team that serves one lane and works with no other, where no hint puts it elsewhere and none is drawn around it */
  #isUnder(team: string, lane: string): boolean {
    const hint = this.#asks.others.get(team)?.hint;
    const isHere = hint === undefined || (hint.side === "below" && hint.anchor === lane);
    return this.#asks.isAlone(team) && isHere && !this.#scene.leavesOuter(team, lane);
  }

  /** the teams under the extension of a lane, left to right, those that come there last */
  of(lane: string): string[] {
    return [...this.#standing(lane), ...this.#come(lane)];
  }

  /** a further platform may stand under another lane of its own than before */
  #standing(lane: string): string[] {
    const stood = this.#before.under(lane).map(({ id }) => id);
    const { under: platforms } = this.#further.at(lane);
    const isHere = (id: string): boolean => platforms.includes(id) && stood.includes(id);
    const under = this.#still.under(lane).map(({ id }) => id);
    return under.filter((id) => !this.#still.further.has(id) || isHere(id));
  }

  #come(lane: string): string[] {
    const standing = this.#standing(lane);
    const { under } = this.#further.at(lane);
    return [...this.#new.of(lane), ...under.filter((id) => !standing.includes(id))];
  }

  /** whether the batch has a lane end further out */
  come(lane: string): boolean {
    const { over } = this.#further.at(lane);
    return this.#come(lane).length > 0 || over.some((id) => !this.#before.further.has(id));
  }

  /** draws the teams under one lane, and the lane over them; how far its end went to the right */
  draw(lane: string, grid: LaneGrid, slots: SceneSlots): number {
    const [standing, added] = [this.#standing(lane), this.#come(lane)];
    const { over: carried } = this.#further.at(lane);
    const ids = new Set([...standing, ...added, ...carried]);
    const left = this.#before.reached(lane).filter(({ id }) => !ids.has(id));
    const box = this.#scene.box(lane);
    const stay = standing.map((id) => ({
      id,
      start: this.#hubs.of(id)?.isAsked ? this.#start(id, grid, box.bottom) : this.#stood(id),
    }));
    // a lane that stands off the grid of the others may have none of its width up to the end of that
    const isOnGrid = grid.right - box.x >= TEAM_TYPE_SPECS["stream-aligned"].minSize.width;
    const isShorter =
      isOnGrid &&
      !this.#isKept(lane, left) &&
      (left.some(({ position }) => position.x >= grid.right) ||
        stay.some(({ id, start }) => start.x < this.#scene.box(id).x));
    const come = added.map((id) => ({ id, start: this.#start(id, grid, box.bottom) }));
    // one that is to work with the lane below too stands right at the end of that
    const isLast = ({ id }: { readonly id: string }): number => {
      const { isAsked = false, beside = [] } = this.#hubs.of(id) ?? {};
      return Number(!isAsked || beside.length === 0);
    };
    const under = [...stay, ...come]
      .sort((a, b) => isLast(a) - isLast(b))
      .map(({ id, start }) => ({ id, start: this.#reach(id, start, lane) }));
    const seats = this.#seated.of(lane).map((id) => this.#scene.box(id).right);
    const end = isShorter ? Math.max(grid.right, ...seats) : box.right;
    const from = { ...box, width: Math.min(end, box.right) - box.x };
    const last = [...carried, ...under.map(({ id }) => id)].at(-1);
    LaneExtensions.over(from, under, slots);
    for (const { id } of under) this.#say(id, lane);
    const ends = [...carried, ...under.map(({ id }) => id)].map((id) => this.#endOver(id));
    const right = Math.max(from.x + from.width, ...ends);
    const over = new Box({ ...box, width: Box.hundredths(right - box.x) });
    const by = Box.hundredths(over.right - box.right);
    if (by === 0) return 0;
    this.#scene.put(lane, over);
    this.#log.did(
      lane,
      last === undefined
        ? `narrowed ${cut(lane)}, as ${cut(left[0]!.id)} no longer stands under its end`
        : `${by > 0 ? "widened" : "narrowed"} ${cut(lane)} ${by > 0 ? "over" : "to the end of"} ${cut(last)}`,
    );
    return by;
  }

  /** whether a lane keeps its end, as the team right of that could not go along: a further platform, or one that would come onto a platform which still is under the end */
  #isKept(lane: string, left: readonly TeamNode[]): boolean {
    const isPlatform = ({ id, type }: TeamNode): boolean =>
      type === "platform" && this.#scene.isPlaced(id);
    const platforms = left.filter(isPlatform).map(({ id }) => this.#scene.box(id));
    return this.#ties
      .of(lane, "right")
      .some(
        (id) =>
          this.#still.further.has(id) ||
          platforms.some((platform) => platform.isLevel(this.#scene.box(id))),
      );
  }

  /** where a team stands that stays there: one that works with the lane below that too goes with the end of that */
  #stood(id: string): Box {
    const box = this.#scene.box(id);
    const beside = this.#hubs.of(id)?.beside ?? [];
    if (beside.length === 0) return box;
    const was = Math.max(...beside.map((row) => this.#was.get(row)!.right));
    const is = Math.max(...beside.map((row) => this.#scene.box(row).right));
    return box.movedBy({ dx: is - was, dy: 0 });
  }

  /** how far a lane reaches over a team: not over the end that a platform has under teams of its own */
  #endOver(id: string): number {
    return this.#scene.box(id).right - this.#ownEnd(id);
  }

  /** how much of a platform lies under teams of its own, past the lanes (over-platforms.ts) */
  #ownEnd(id: string): number {
    const was = this.#was.get(id);
    if (was === undefined) return 0;
    const over = this.#over.of(id).map((team) => this.#was.get(team)!);
    const lanes = this.#before.further.get(id)?.map((lane) => this.#was.get(lane)!.right);
    return was.width - LaneGrid.ownWidth(was, over, Math.max(...(lanes ?? [was.right])));
  }

  /** the first place of a team that comes under the extension of a lane; a further platform keeps its distance from the lanes that it does not reach */
  #start(id: string, grid: LaneGrid, bottom: number): Box {
    const { size, type } = this.#scene.team(id)!;
    if (type !== "platform") {
      const hub = this.#hubs.of(id);
      if (hub === undefined) return grid.underExtension(size, bottom);
      const past = grid.widenedTo(Math.max(...hub.beside.map((row) => this.#scene.box(row).right)));
      const own = { ...size, height: LaneGrid.ownHeight(type, size.height) };
      return past.underExtension(own, bottom);
    }
    const end = this.#ownEnd(id);
    const own = size.width - end;
    const isOwn = !this.#asks.isNew(id) && Math.abs(own - grid.width) >= 1;
    const width = (isOwn ? own : FURTHER_WIDTH) + end;
    const height = this.#asks.isNew(id) ? PLATFORM_HEIGHT : size.height;
    const place = grid.underExtension({ width, height }, bottom);
    return this.#before.further.has(id)
      ? place.shifted(Math.max(this.#scene.box(id).x - place.x, 0), 0)
      : place;
  }

  /** a team that runs on a platform too reaches as far down as it did, the first time to the gap over that */
  #reach(id: string, start: Box, lane: string): Box {
    const { on, isAsked } = this.#hubs.of(id) ?? {};
    // a new one that no lane needs comes later
    if (on === undefined || !this.#scene.isPlaced(on)) return start;
    const { type, size } = this.#scene.team(id)!;
    // a person may have drawn it lower than its type may be, or further from the platform than it can stay
    const least = Math.min(TEAM_TYPE_SPECS[type].minSize.height, size.height);
    const gap = isAsked ? STACK_GAP : this.#was.get(on)!.y - this.#was.get(id)!.bottom;
    const room = this.#scene.box(on).y - start.y;
    const height = Box.hundredths(Math.max(room - gap, Math.min(room - STACK_GAP, least)));
    if (height >= least) return new Box({ ...start, height });
    const { request } =
      [...this.#asks.over, ...this.#asks.under].find(({ team }) => team === id) ?? {};
    const way = request === undefined ? "" : `; leave this ${request.verb ?? "connect"} out`;
    const what = `no room for ${cut(id)} between ${cut(lane)}, which it serves, and ${cut(on)}, on which it runs`;
    throw new RequestRefusals(request).refusal("no-room", what + way, "model", {
      ids: [id, lane, on],
    });
  }

  #say(team: string, lane: string): void {
    if (this.#come(lane).includes(team)) {
      const verb = this.#asks.isNew(team) ? "placed" : "moved";
      this.#log.did(team, `${verb} ${cut(team)} under ${cut(lane)}`);
      return;
    }
    const [was, box] = [this.#was.get(team)!, this.#scene.box(team)];
    const by = box.x - was.x;
    const { on } = this.#hubs.of(team) ?? {};
    if (on !== undefined && box.height !== was.height)
      this.#log.did(team, `resized ${cut(team)} to the room over ${cut(on)}`);
    else if (by !== 0)
      this.#log.did(team, `moved ${cut(team)} ${by > 0 ? "right" : "left"} under ${cut(lane)}`);
  }
}
