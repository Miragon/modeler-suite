/**
 * The teams that a platform serves and that are no lanes, a subsystem that runs on it: each
 * stands right of the lowest lane, over the end of the platform, which goes on as far as under
 * the last of them. They take their places once the teams beside the lanes have theirs: one
 * that would lie on another team then goes on to the right, and the platform with it.
 */
import { cut, idList, type Rect } from "@miragon/modeler-operations";

import { SIDE_GAP, TeamArrangement } from "./arrangement.js";
import { Box, type Shift } from "./box.js";
import type { FoundLanes } from "./found-lanes.js";
import type { HubTeam } from "./hub-teams.js";
import type { AtRow } from "./lane-asks.js";
import { LaneGrid, TRIANGLE_HEIGHT } from "./lane-grid.js";
import type { LaneSides } from "./lane-sides.js";
import { ListsByKey } from "./lists-by-key.js";
import { FEW } from "./named.js";
import { RequestRefusals } from "./requests.js";
import { SceneSlots } from "./scene-slots.js";

export class OverPlatforms {
  readonly #found: FoundLanes;
  /** the teams with their boxes before the batch */
  readonly #was: ReadonlyMap<string, Box>;
  /** by the platform: the teams over its end that stay and work with no other row, and those that come there */
  readonly #stay = new ListsByKey<string>();
  readonly #come = new ListsByKey<AtRow>();
  /** and those that have their place by a lane too (hub-teams.ts) */
  readonly #hubs = new ListsByKey<HubTeam>();
  readonly #platforms = new Set<string>();

  /** made once the lanes and the platforms have their places */
  constructor(found: FoundLanes) {
    this.#found = found;
    const { asks, scene, endsBefore, ends, ties, extensions, hubs } = found;
    const come = asks.over.filter((at) => this.#isToCome(at));
    const stood = new Map(found.stood.map((team) => [team.id, team]));
    this.#was = new Map([...stood].map(([id, team]) => [id, Box.of(team)]));
    for (const [id, { between, provider }] of endsBefore) {
      if (provider === undefined || stood.get(provider)?.type !== "platform") continue;
      const [team] = between!;
      if (TeamArrangement.isRow(stood.get(team)?.type) || !scene.isPlaced(provider)) continue;
      // a further platform comes to its row later (lane-unders.ts)
      if (!extensions.further.has(provider) && this.#rowOver(provider) === undefined) continue;
      const isAsked = asks.over.some((at) => at.team === team && at.row === provider);
      const isStill =
        (ends.has(id) || isAsked) && !asks.isNew(team) && scene.team(team) !== undefined;
      const isOther = (id: string): boolean =>
        id !== provider && TeamArrangement.isRow(asks.typeOf(id));
      if (!isStill || ties.all(team).some(isOther) || hubs.of(team) !== undefined) continue;
      this.#stay.add(provider, team);
      this.#platforms.add(provider);
    }
    for (const at of come) {
      this.#come.add(at.row, at);
      this.#platforms.add(at.row);
    }
    for (const hub of hubs.all) {
      if (hub.on === undefined) continue;
      this.#hubs.add(hub.on, hub);
      this.#platforms.add(hub.on);
    }
  }

  /** those that are in nobody's way, as they get their places last */
  get teams(): string[] {
    const come = [...this.#come.all].flatMap(([, ats]) => ats.map(({ team }) => team));
    return [...[...this.#stay.all].flatMap(([, teams]) => teams), ...come];
  }

  /** a team that works with no other, where no hint puts it elsewhere and it does not stand over the platform already */
  #isToCome({ team, row, request }: AtRow): boolean {
    const { asks, scene, mates } = this.#found;
    const over = this.#rowOver(row);
    if (over === undefined || mates.isSeated(team) || !asks.isAlone(team)) return false;
    const { side, anchor } = asks.others.get(team)?.hint ?? { side: "above", anchor: row };
    const isHere = anchor === (side === "rightOf" ? over : side === "above" ? row : undefined);
    if (!isHere || scene.leavesOuter(team, row)) return false;
    const { size } = scene.interaction(request.id)!;
    return !scene.seatOn([team, row], size, "stacked").ok;
  }

  /** the lane right over a platform, or the platform that stands there */
  #rowOver(platform: string): string | undefined {
    const { scene, groups } = this.#found;
    if (!scene.isPlaced(platform)) return undefined;
    const { x, y, width } = scene.box(platform);
    const isOver = (id: string): boolean =>
      TeamArrangement.isRow(scene.team(id)?.type) && !groups.has(id);
    const [lowest] = scene
      .hits({ x, y: y - TRIANGLE_HEIGHT, width, height: TRIANGLE_HEIGHT }, isOver)
      .sort((a, b) => scene.box(b).bottom - scene.box(a).bottom);
    return lowest;
  }

  draw(sides: LaneSides): void {
    for (const platform of this.#platforms) {
      // a team of its own may keep it far below the lanes
      const row = this.#rowOver(platform) ?? this.#hubs.of(platform)[0]?.under;
      if (row === undefined) continue;
      const beside = sides.rightOf(platform);
      this.#fit(platform, this.#place(platform, row, beside), beside);
    }
  }

  /** those of a platform that have another place than before; `beside`: the teams that go with its end, and so are in nobody's way */
  #place(platform: string, row: string, beside: readonly string[]): string[] {
    const { asks, scene, log, drawn, idle, groups, mates } = this.#found;
    const come = this.#come.of(platform).map(({ team }) => team);
    const slots = new SceneSlots(
      scene,
      [...come, ...idle, ...beside, ...groups.ids],
      (id) => (asks.isNew(id) ? undefined : drawn.box(id)),
      (id, other) => mates.of(id).includes(other),
    );
    const isInTheWay = (team: string): boolean => slots.inTheWay(team, scene.box(team)).length > 0;
    const stay = this.#stay.of(platform);
    // a further platform may stand under another lane now, and be shorter (lane-unders.ts)
    const by = (): Shift => {
      const [was, box] = [this.#was.get(platform)!, scene.box(platform)];
      return { dx: Box.hundredths(box.right - was.right), dy: Box.hundredths(box.y - was.y) };
    };
    for (const team of stay) scene.put(team, this.#was.get(team)!.movedBy(by()));
    const moved = stay.filter(isInTheWay);
    for (const team of moved) {
      slots.place(team, slots.free(team, scene.box(team), "right", SIDE_GAP));
      log.did(team, `moved ${cut(team)} right over the end of ${cut(platform)}`);
    }
    for (const team of come) {
      const { type, size } = scene.team(team)!;
      const own = { ...size, height: LaneGrid.ownHeight(type, size.height) };
      const start = LaneGrid.beside([scene.box(row)], "right", own);
      slots.place(team, slots.free(team, start, "right", SIDE_GAP));
      const verb = asks.isNew(team) ? "placed" : "moved";
      log.did(team, `${verb} ${cut(team)} right of ${cut(row)}, over the end of ${cut(platform)}`);
    }
    return [...moved, ...this.#hubsOver(platform), ...come];
  }

  /** the teams with a place by a lane that came over a platform, or went further right there */
  #hubsOver(platform: string): string[] {
    const { scene } = this.#found;
    const { y } = scene.box(platform);
    return this.#hubs.of(platform).flatMap(({ team, isAsked }) => {
      const [was, box] = [this.#was.get(team), scene.box(team)];
      // one beside a lane below the platform too is not over it
      const isOver = box.bottom <= y;
      return isOver && (isAsked || box.right > was!.right) ? [team] : [];
    });
  }

  /** the platform goes on under the last of those that came there; a team beside its end goes with it */
  #fit(platform: string, placed: readonly string[], beside: readonly string[]): void {
    const { scene, log, mates } = this.#found;
    const box = scene.box(platform);
    const last = Math.max(...placed.map((id) => scene.box(id).right));
    const by = Box.hundredths(last - box.right);
    if (by <= 0) return;
    const along = [...beside, ...placed.flatMap((team) => mates.of(team))];
    this.#checkRoom(placed.at(-1)!, platform, { ...box, x: box.right, width: by }, along);
    scene.put(platform, { ...box, width: Box.hundredths(box.width + by) });
    log.did(platform, `widened ${cut(platform)} under ${cut(placed.at(-1)!)}`);
    for (const team of beside) {
      scene.put(team, scene.box(team).movedBy({ dx: by, dy: 0 }));
      log.did(team, `moved ${cut(team)} right with the end of ${cut(platform)}`);
    }
  }

  /** `along`: the teams that go with the end of the platform or with those over it; those that work with nobody get out of its way (lane-clearance.ts) */
  #checkRoom(team: string, platform: string, wider: Rect, along: readonly string[]): void {
    const { asks, scene, groups, idle } = this.#found;
    const isThere = (id: string, kind: string): boolean =>
      kind === "team" && !along.includes(id) && !idle.has(id) && !groups.has(id);
    const there = scene.hits(wider, isThere);
    if (there.length === 0) return;
    const connects = [...asks.over, ...asks.beside, ...asks.under];
    const come = connects.find((at) => at.team === team);
    // one that stood there already is in the way of a further platform that comes
    const [other] = there.flatMap((id) => asks.partners.of(id));
    const request = come?.request ?? other?.request;
    const what =
      `no room for ${cut(team)} over ${cut(platform)}: ${idList(there, FEW, "and")} ` +
      `${there.length === 1 ? "is" : "are"} in the way`;
    const way = request === undefined ? "" : `; leave this ${request.verb ?? "connect"} out`;
    throw new RequestRefusals(request).refusal("no-room", what + way, "model", {
      ids: [team, platform, ...there],
    });
  }
}
