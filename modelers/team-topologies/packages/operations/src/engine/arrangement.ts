/**
 * How a Team Topology is arranged (docs/local-designiq-phase-2.md, 4.4), for a batch
 * and the layout modes alike. Two or more stream-aligned teams at one y are columns
 * (sample.tt: side by side, each over the platform), at one x lanes (ride-hailing.tt:
 * stacked, only the lowest over the platform). With neither they are lanes where all of
 * them stand one above the other, as a person dragged them, and where the only one is
 * drawn as wide as a lane, else columns; one that stands beside a platform does not
 * count for that where others are left. A batch on a topology without any draws lanes
 * (first-teams.ts), as the tt-format skill does.
 *
 * The gaps are those the fixtures keep; a platform 54 below the stream-aligned
 * teams lets an x-as-a-service glyph, 78 high, reach 12 into each. A new column
 * or lane keeps the gap the last two keep, and so does a stream-aligned team a
 * hint or a move puts along the arrangement (`along`), measured on the teams it
 * does not move.
 */

import type { TeamNode, TeamType } from "@miragon/team-topologies-schema-model";
import { surrounds } from "@miragon/team-topologies-schema-model/interactions";

import { Box } from "./box.js";
import { ById } from "./by-id.js";
import { ListsByKey } from "./lists-by-key.js";

/** the gap between two columns, between two lanes, beside the stream-aligned teams, and above a platform */
export const COLUMN_GAP = 80;
export const LANE_GAP = 30;
export const SIDE_GAP = 60;
export const STACK_GAP = 54;
/** the gap of a note beside its target, and of whatever a push moves out of the way */
export const NOTE_GAP = 40;
/** the gap the drawing guide has between a note and the lanes, the team above it, or the teams left of the note of an area */
export const NOTE_MARGIN = 24;
/** where the first stream-aligned team of a topology goes */
export const ORIGIN = { x: 240, y: 200 } as const;
/** where only its width tells, a stream-aligned team is a lane from this one on: a column is 240 wide, a lane of the drawing guide 600 */
const LEAST_LANE_WIDTH = 360;

export type Orientation = "columns" | "lanes";
/** what a batch finds the teams as: where a new one goes in a grid the lanes say, but no rule of a stack holds */
export type Began = Orientation | "grid";

/** how far what a person dragged may reach past the edge it is to stand at */
export const TOUCH = 4;

/** the gap of an arrangement whose teams keep none */
const DEFAULT_GAP: Readonly<Record<Orientation, number>> = { columns: COLUMN_GAP, lanes: LANE_GAP };

export class TeamArrangement {
  readonly orientation: Orientation;
  /** the stream-aligned teams the arrangement continues, in its order (left to right, or top to bottom) */
  readonly members: readonly TeamNode[];
  /** the gap between two of them */
  readonly gap: number;

  private constructor(orientation: Orientation, members: readonly TeamNode[], gap: number) {
    this.orientation = orientation;
    this.members = members;
    this.gap = gap;
  }

  /** whether a type is drawn across the others: a lane, or a platform under them */
  static isRow(type: TeamType | undefined): boolean {
    return type === "stream-aligned" || type === "platform";
  }

  /**
   * The arrangement of the stream-aligned teams among `teams`: columns where two
   * or more share a y (at least as many as share an x), lanes where two or more
   * share an x or all are drawn as lanes, else columns (E17 (a)) continued from the
   * rightmost one.
   *
   * `began`: what a batch found the teams as before its ops, undefined for a file. Lanes
   * stay lanes to its end, whatever it does to them. Of what began as columns the shared
   * edges alone tell: a wide column that the batch leaves on its own is no lane.
   */
  static of(teams: readonly TeamNode[], began?: Began): TeamArrangement {
    const streams = TeamArrangement.#streams(teams);
    const byEdges = TeamArrangement.#byEdges(streams);
    if (byEdges.orientation === "lanes" || began === "columns") return byEdges;
    const rows = TeamArrangement.#butAround(TeamArrangement.#butBeside(streams, teams));
    const areLanes = began !== undefined || TeamArrangement.#areLanes(rows);
    return areLanes ? TeamArrangement.#standing("lanes", rows) : byEdges;
  }

  /** `streams` without those that stand beside a platform, level with it, unless all of them do */
  static #butBeside(streams: readonly TeamNode[], teams: readonly TeamNode[]): readonly TeamNode[] {
    // a wide drawing has thousands of both: of the platforms at one height the outermost edges tell
    const levels = new ListsByKey<Box>();
    for (const box of teams.filter((t) => t.type === "platform").map(Box.of))
      levels.add(`${box.y} ${box.bottom}`, box);
    const rows = [...levels.all].map(([, boxes]) => ({
      y: boxes[0]!.y,
      bottom: boxes[0]!.bottom,
      x: boxes.reduce((most, box) => Math.max(most, box.x), -Infinity),
      right: boxes.reduce((least, box) => Math.min(least, box.right), Infinity),
    }));
    const others = streams.filter((team) => {
      const { x, y, right, bottom } = Box.of(team);
      return !rows.some(
        (p) =>
          Box.hundredths(p.bottom - y) > TOUCH &&
          Box.hundredths(bottom - p.y) > TOUCH &&
          (right <= p.x || x >= p.right),
      );
    });
    return others.length > 0 ? others : streams;
  }

  /** `streams` without those drawn around the next one down, as a grouping of lanes is */
  static #butAround(streams: readonly TeamNode[]): readonly TeamNode[] {
    const down = [...streams].sort((a, b) => a.position.y - b.position.y);
    return down.filter((team, i) => {
      const next = down[i + 1];
      return next === undefined || !surrounds(Box.of(team), Box.of(next));
    });
  }

  /** what a batch finds `teams` as */
  static found(teams: readonly TeamNode[]): Began {
    const { orientation } = TeamArrangement.of(teams);
    return orientation === "lanes" && TeamArrangement.#isGrid(teams) ? "grid" : orientation;
  }

  /**
   * Whether two stream-aligned teams stand level with each other over the same platform: they are
   * columns of several rows. Over none their width tells them from lanes.
   */
  static #isGrid(teams: readonly TeamNode[]): boolean {
    const streams = TeamArrangement.#boxesOf(teams, "stream-aligned");
    // where the uppermost platform under a team ends: it stands over none further down
    const ends = new Map<Box, number>();
    // those down to a platform that none further up ends over: a large drawing has too many to ask all each time
    let open: Box[] = [];
    let next = 0;
    const isOverColumns = (platform: Box): boolean => {
      for (; Box.hundredths((streams[next]?.y ?? Infinity) - platform.y) <= TOUCH; next += 1)
        open.push(streams[next]!);
      open = open.filter((s) => platform.y < (ends.get(s) ?? Infinity));
      const over = open.filter(
        (s) =>
          Box.hundredths(s.bottom - platform.y) <= TOUCH &&
          s.x < platform.right &&
          platform.x < s.right,
      );
      for (const s of over) ends.set(s, Math.min(ends.get(s) ?? Infinity, platform.bottom));
      return TeamArrangement.#areLevel(over);
    };
    return (
      TeamArrangement.#boxesOf(teams, "platform").some(isOverColumns) ||
      (ends.size === 0 &&
        TeamArrangement.#areLevel(streams.filter((s) => s.width < LEAST_LANE_WIDTH)))
    );
  }

  /** whether two stream-aligned teams stand beside each other at the same height, which reads as a hand-off */
  static areAbreast(teams: readonly TeamNode[]): boolean {
    return TeamArrangement.#areLevel(TeamArrangement.#boxesOf(teams, "stream-aligned"));
  }

  /** the teams of a type, from the top */
  static #boxesOf(teams: readonly TeamNode[], type: TeamType): readonly Box[] {
    const boxes = teams.filter((t) => t.type === type).map(Box.of);
    return boxes.sort((a, b) => a.y - b.y);
  }

  /** whether two of `boxes`, from the top, stand beside each other at the same height */
  static #areLevel(boxes: readonly Box[]): boolean {
    let lowest: Box | undefined;
    for (const box of boxes) {
      const isLevel = lowest !== undefined && Box.hundredths(lowest.bottom - box.y) > TOUCH;
      if (isLevel && !lowest!.overlaps(box)) return true;
      if (lowest === undefined || box.bottom > lowest.bottom) lowest = box;
    }
    return false;
  }

  /**
   * The arrangement the teams of `moving` are placed along by a neighbour hint (an
   * add's or a move's), as a new team sees it: the orientation and members of the
   * other stream-aligned teams among `teams`, with the gap the last two of them
   * keep that stand next to each other with `moving` where they are, as a new
   * column or lane measures it; where no two of them do, the narrowest gap of two
   * members next to each other; the default where there is none. So a team
   * moved where an add put it stays there, and so does a column moved next to the
   * one it stands next to in a row that keeps one gap, from the middle of it too;
   * in a row laid out by hand with gaps that differ, it takes the gap measured so
   * and moves. Where the teams of `moving` change what the arrangement is (a row
   * of two that is none without one of them), the others' arrangement as it is.
   *
   * New teams go by what the batch `began` with. A move goes by the edges the others
   * share: what the batch began with may be another once it is done, and the same move
   * sent again would then go elsewhere.
   */
  static along(
    teams: readonly TeamNode[],
    moving: ReadonlySet<string>,
    began: Began | undefined,
  ): TeamArrangement {
    const staying = teams.filter((t) => !moving.has(t.id));
    if (staying.length === teams.length) return TeamArrangement.of(teams, began);
    const others = TeamArrangement.#byEdges(TeamArrangement.#streams(staying));
    const all = TeamArrangement.#byEdges(TeamArrangement.#streams(teams));
    const kept = all.members.filter((t) => !moving.has(t.id));
    const isChanged =
      all.orientation !== others.orientation ||
      kept.length !== others.members.length ||
      kept.some((t, i) => t.id !== others.members[i]!.id);
    if (isChanged) return others;
    const { orientation, members } = others;
    const neighbours = all.members.slice(1).map((b, i) => [all.members[i]!, b] as const);
    const last = neighbours.filter(([a, b]) => !moving.has(a.id) && !moving.has(b.id)).at(-1);
    let gap = Infinity;
    for (const [a, b] of last !== undefined ? [last] : neighbours) {
      gap = Math.min(gap, TeamArrangement.#gapBetween(a, b, orientation) ?? Infinity);
    }
    return new TeamArrangement(
      orientation,
      members,
      gap === Infinity ? DEFAULT_GAP[orientation] : gap,
    );
  }

  /** the reading order of the arrangement: along it, then across it */
  compare(a: TeamNode, b: TeamNode): number {
    const dx = a.position.x - b.position.x;
    const dy = a.position.y - b.position.y;
    return (this.orientation === "columns" ? dx || dy : dy || dx) || ById.compare(a, b);
  }

  /** by id */
  static #streams(teams: readonly TeamNode[]): readonly TeamNode[] {
    return [...new ById(teams.filter((t) => t.type === "stream-aligned"))];
  }

  /** the arrangement of stream-aligned teams by the y or the x that two or more share, columns from the rightmost where none do */
  static #byEdges(streams: readonly TeamNode[]): TeamArrangement {
    const row = TeamArrangement.#largestGroup(streams, (t) => Math.round(t.position.y));
    const lane = TeamArrangement.#largestGroup(streams, (t) => Math.round(t.position.x));
    if (row.length >= 2 && row.length >= lane.length)
      return TeamArrangement.#standing("columns", row);
    if (lane.length >= 2) return TeamArrangement.#standing("lanes", lane);
    const [rightmost] = [...streams].sort(
      (a, b) => Box.of(b).right - Box.of(a).right || ById.compare(a, b),
    );
    return new TeamArrangement("columns", rightmost ? [rightmost] : [], COLUMN_GAP);
  }

  /** the arrangement `group` stands in */
  static #standing(orientation: Orientation, group: readonly TeamNode[]): TeamArrangement {
    const at = (t: TeamNode): number => (orientation === "columns" ? t.position.x : t.position.y);
    const members = [...group].sort((a, b) => at(a) - at(b) || ById.compare(a, b));
    const [a, b] = members.slice(-2);
    const gap = b && TeamArrangement.#gapBetween(a!, b, orientation);
    return new TeamArrangement(orientation, members, gap ?? DEFAULT_GAP[orientation]);
  }

  /**
   * Whether stream-aligned teams that share neither an x nor a y are drawn as lanes: each
   * wholly below the one before it, under at least half of the narrower of the two (as the
   * tt-format skill's checker tells lanes from a hand-off); the only one as wide as a lane.
   */
  static #areLanes(streams: readonly TeamNode[]): boolean {
    const boxes = streams.map((t) => Box.of(t)).sort((a, b) => a.y - b.y);
    if (boxes.length < 2) return boxes.some((only) => only.width >= LEAST_LANE_WIDTH);
    return boxes.slice(1).every((lower, i) => {
      const upper = boxes[i]!;
      const shared = Math.min(upper.right, lower.right) - Math.max(upper.x, lower.x);
      const narrower = Math.min(upper.width, lower.width);
      return lower.y >= upper.bottom && Box.hundredths(shared * 2 - narrower) >= 0;
    });
  }

  /** the largest group of `teams` that share `key`, the one at the smallest key where two are as large */
  static #largestGroup(
    teams: readonly TeamNode[],
    key: (t: TeamNode) => number,
  ): readonly TeamNode[] {
    const groups = new Map<number, TeamNode[]>();
    for (const t of teams) {
      const at = key(t);
      const group = groups.get(at);
      if (group) group.push(t);
      else groups.set(at, [t]);
    }
    let largest: { readonly at: number; readonly group: readonly TeamNode[] } = {
      at: Infinity,
      group: [],
    };
    for (const [at, group] of groups) {
      const longer = group.length - largest.group.length;
      if (longer > 0 || (longer === 0 && at < largest.at)) largest = { at, group };
    }
    return largest.group;
  }

  /** the gap from `a` to `b` along the arrangement, or undefined where they keep none */
  static #gapBetween(a: TeamNode, b: TeamNode, orientation: Orientation): number | undefined {
    const { dx, dy } = Box.shift({ x: Box.of(a).right, y: Box.of(a).bottom }, b.position);
    const gap = Math.round(orientation === "columns" ? dx : dy);
    return gap > 0 ? gap : undefined;
  }
}
