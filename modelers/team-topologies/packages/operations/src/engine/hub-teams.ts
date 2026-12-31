/**
 * The teams at the lanes that have more than one place to be at, such as a subsystem that serves a
 * lane and works with another one. One place has all of that, and the order of the lanes gives it:
 *
 * - Under the end of the lane it serves (lane-unders.ts) a team works with the lane right below that
 *   one, or with the platform where that lane is the lowest. One that runs on the platform too
 *   reaches down to it, which takes two more lanes there, or one further down.
 * - Right of the lowest lane a team that works with that one runs on the platform (over-platforms.ts).
 */
import { TeamArrangement } from "./arrangement.js";
import type { AtRow, LaneAsks } from "./lane-asks.js";
import type { LaneLink } from "./lane-chains.js";
import type { LaneExtensions } from "./lane-extensions.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Side, Ties } from "./ties.js";

/** of the lanes that a batch found (found-lanes.ts) */
interface Found {
  readonly asks: LaneAsks;
  readonly ties: Ties;
  readonly scene: Scene;
  readonly served: ServedLanes;
  readonly extensionsBefore: LaneExtensions;
}

export interface HubTeam {
  readonly team: string;
  /** the lane that it serves, under the end of that */
  readonly under: string | undefined;
  /** the lanes that it works with, or the platform */
  readonly beside: readonly string[];
  /** the platform that it runs on */
  readonly on: string | undefined;
  /** whether an op asks for some of that: then it takes its place */
  readonly isAsked: boolean;
}

export class HubTeams {
  readonly #found: Found;
  readonly #teams = new Map<string, HubTeam>();
  /** whether one leaves the end of a lane to stand beside that, and could stay */
  readonly hasChoice: boolean;

  constructor(found: Found) {
    this.#found = found;
    const { asks, scene } = found;
    this.hasChoice = asks.beside.some(({ team, row }) => this.isUnder(team, row));
    const connects = [...asks.under, ...asks.beside, ...asks.over];
    const asked = new Set(connects.flatMap((at) => (this.#isThere(at) ? [] : [at.team])));
    for (const team of new Set([...asked, ...scene.teams().map(({ id }) => id)])) {
      if (TeamArrangement.isRow(asks.typeOf(team)) || asks.leaving.has(team)) continue;
      const hub = this.#read(team, asked.has(team));
      if (hub !== undefined) this.#teams.set(team, hub);
    }
  }

  /** whether a team stands under the end of a lane that it served, or worked with from there */
  isUnder(team: string, lane: string): boolean {
    const { asks, extensionsBefore } = this.#found;
    return !asks.isNew(team) && extensionsBefore.reached(lane).some(({ id }) => id === team);
  }

  /** whether a team stands already where a connect needs it; one that a `set` connects anew does not, nor one under the end of a lane that goes beside that */
  #isThere({ team, row, request: { id, ends, verb } }: AtRow): boolean {
    const { scene } = this.#found;
    if (verb === "set") return false;
    const { mode, size } = scene.interaction(id)!;
    const [provider, consumer] = ends;
    if (mode === "x-as-a-service") return scene.seatOn([consumer, provider], size, "stacked").ok;
    return !this.isUnder(team, row) && scene.areFacing(ends, size);
  }

  /** undefined for a team with one place, and for one that no place has */
  #read(team: string, isAsked: boolean): HubTeam | undefined {
    const { asks, ties, scene, served } = this.#found;
    const isRow = (id: string): boolean => TeamArrangement.isRow(asks.typeOf(id));
    const named = (list: readonly AtRow[]): string[] =>
      isAsked ? list.flatMap((at) => (at.team === team ? [at.row] : [])) : [];
    // a new team may have the id of a lane that a platform's triangle was on
    const at = (side: Side): string[] => (asks.isNew(team) ? [] : ties.of(team, side));
    const over = at("above").filter((id) => served.isDirect(team, id));
    const below = at("below").filter((id) => served.isDirect(id, team));
    const [under, ...others] = [...over, ...named(asks.under)];
    const [on, ...more] = [...below, ...named(asks.over)];
    const sides = [...at("left"), ...at("right")].filter(isRow);
    const beside = [...sides, ...named(asks.beside)];
    if ([...others, ...more].length > 0) return undefined;
    const places = [under, on, beside[0]].filter((id) => id !== undefined);
    if (places.length < 2) return undefined;
    const { side, anchor } = asks.others.get(team)?.hint ?? {};
    // without a hint there is no anchor either
    const isHere =
      anchor === (side === "below" ? under : side === "above" ? on : undefined) ||
      (side === "rightOf" && beside.includes(anchor!));
    if (!isHere || places.some((row) => scene.leavesOuter(team, row))) return undefined;
    return { team, under, beside, on, isAsked };
  }

  get all(): Iterable<HubTeam> {
    return this.#teams.values();
  }

  of(team: string): HubTeam | undefined {
    return this.#teams.get(team);
  }

  /** the lanes that have to stand right below one, each with the lane over it: the one whose end the team is under */
  get links(): readonly LaneLink[] {
    return [...this.all].flatMap(({ under, beside }) =>
      under === undefined
        ? []
        : beside
            .filter((id) => this.#isLane(id))
            .map((lane): LaneLink => ({ ends: [lane, under], isService: true })),
    );
  }

  /** the lanes that one of them needs right over its platform, one of them lowest; undefined for one with no such place */
  #low({ under, beside, on }: HubTeam): { platform: string; lanes: string[] } | undefined {
    const lanes = beside.filter((id) => this.#isLane(id));
    const platform = under === undefined ? on : beside.find((id) => !this.#isLane(id));
    if (platform === undefined) return undefined;
    return { platform, lanes: lanes.length > 0 ? lanes : [under!] };
  }

  /** the last of the `lanes` that one with a new place needs right over one of the platforms */
  lowestOver(platforms: readonly string[], lanes: readonly string[]): string | undefined {
    const lows = [...this.all].flatMap((hub) => (hub.isAsked ? (this.#low(hub) ?? []) : []));
    const low = lows.find(({ platform }) => platforms.includes(platform));
    return lanes.findLast((id) => low?.lanes.includes(id));
  }

  /** the lanes that have a team between them and one of the platforms */
  over(platforms: readonly string[]): string[] {
    return [...this.all].flatMap(({ under, on }) =>
      under !== undefined && on !== undefined && platforms.includes(on) ? [under] : [],
    );
  }

  #isLane(id: string): boolean {
    return this.#found.asks.typeOf(id) === "stream-aligned";
  }
}
