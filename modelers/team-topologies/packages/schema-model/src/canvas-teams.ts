/**
 * Boxes on the canvas and the teams of a document by where they lie: what the ends of an interaction
 * (`interactions.ts`) and the lanes stacked over a platform (`lane-stacks.ts`) are read with. Pure and
 * lenient, and not part of the package's API but for the types that `./interactions` hands on.
 *
 * The teams are sorted on both axes, so each search looks at the teams near a box on the axis where
 * fewer lie, and at the ceil(sqrt(n)) longest teams: columns over one platform as wide as the canvas and
 * lanes stacked over one another, their interactions seated or loose, cost about as much as columns over
 * their own platforms. Only a layout crowded on both axes around many boxes still makes each of them
 * look at many teams.
 */
/** a box on the canvas, as a shape's position and size give it */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Arrangement = "stacked" | "side-by-side";

/** how two boxes face each other: across a gap on one axis, sharing an extent on the other */
export interface Facing {
  /** "stacked": one above the other; "side-by-side": one left of the other */
  readonly arrangement: Arrangement;
  /** whether the first box given is the upper (stacked) or the left (side by side) one */
  readonly aFirst: boolean;
  /**
   * the facing edges along the arrangement's axis, in reading order: the upper
   * (stacked) or left (side by side) box's edge first, whichever box was given
   * first; equal when they touch
   */
  readonly gap: readonly [number, number];
  /** the extent both boxes share across that axis, never empty */
  readonly overlap: readonly [number, number];
}

/** an object of the file, read leniently: a field of another type than the one asked for is missing */
export class JsonObject {
  readonly #fields: Readonly<Record<string, unknown>>;

  private constructor(fields: Readonly<Record<string, unknown>>) {
    this.#fields = fields;
  }

  static of(value: unknown): JsonObject | undefined {
    return value !== null && typeof value === "object"
      ? new JsonObject(value as Readonly<Record<string, unknown>>)
      : undefined;
  }

  /** a list's entries, undefined where one is no object; what is no list has none */
  list(name: string): ReadonlyArray<JsonObject | undefined> {
    const value = this.#fields[name];
    return Array.isArray(value) ? Array.from(value, (entry) => JsonObject.of(entry)) : [];
  }

  text(name: string): string | undefined {
    const value = this.#fields[name];
    return typeof value === "string" ? value : undefined;
  }

  object(name: string): JsonObject | undefined {
    return JsonObject.of(this.#fields[name]);
  }

  /** a finite number; undefined for anything else */
  number(name: string): number | undefined {
    const value = this.#fields[name];
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }
}

/**
 * A box's extent on one axis, in hundredths of the canvas's unit: the format keeps two decimals. As
 * whole numbers its edges, and the gaps between those of two, are exact wherever a drawing stands, and
 * a drawing reads before a save as after it. In the canvas's unit 306.04 - 246.04 is a hair over 60.
 */
class Extent {
  readonly from: number;
  readonly to: number;
  readonly length: number;

  /** from a position and a size as a shape has them */
  constructor(position: number, size: number) {
    this.from = Math.round(position * 100);
    this.length = Math.round(size * 100);
    this.to = this.from + this.length;
  }

  /** edges as the canvas has them */
  static onCanvas([from, to]: readonly [number, number]): readonly [number, number] {
    return [from / 100, to / 100];
  }

  centre(): number {
    return this.from + this.length / 2;
  }

  /** whether the two share an extent of some width */
  crosses(other: Extent): boolean {
    return this.from < other.to && this.to > other.from;
  }

  /** the gap between the two: negative where they overlap, 0 where they touch */
  gapTo(other: Extent): number {
    return Math.max(this.from, other.from) - Math.min(this.to, other.to);
  }

  /** how far after the end of `before` it starts, in the canvas's unit; negative where it starts earlier */
  distanceFrom(before: Extent): number {
    return (this.from - before.to) / 100;
  }

  sharedWith(other: Extent): readonly [number, number] {
    return [Math.max(this.from, other.from), Math.min(this.to, other.to)];
  }

  /** whether it shares an extent of some width with the one between two edges */
  reachesInto([from, to]: readonly [number, number]): boolean {
    return Math.max(this.from, from) < Math.min(this.to, to);
  }

  /** of two extents that do not cross: which comes first, and their facing edges */
  facing(other: Extent): Pick<Facing, "aFirst" | "gap"> {
    return this.from <= other.from
      ? { aFirst: true, gap: Extent.onCanvas([this.to, other.from]) }
      : { aFirst: false, gap: Extent.onCanvas([other.to, this.from]) };
  }

  /** how much longer it is than `inner`, edges may meet; undefined when `inner` reaches out of it */
  roomAround(inner: Extent): number | undefined {
    const before = inner.from - this.from;
    const after = this.to - inner.to;
    return before >= 0 && after >= 0 ? before + after : undefined;
  }
}

/** a box as its two extents, held against another one */
export class CanvasBox implements Box {
  /** from left to right */
  readonly across: Extent;
  /** from top to bottom */
  readonly down: Extent;

  private constructor({ x, y, width, height }: Box) {
    this.across = new Extent(x, width);
    this.down = new Extent(y, height);
  }

  static of(box: Box): CanvasBox {
    return box instanceof CanvasBox ? box : new CanvasBox(box);
  }

  /** the box of a shape with finite position and a size of no negative side; undefined otherwise */
  static ofShape(shape: JsonObject): CanvasBox | undefined {
    const [position, size] = [shape.object("position"), shape.object("size")];
    const [x, y] = [position?.number("x"), position?.number("y")];
    const [width, height] = [size?.number("width"), size?.number("height")];
    if (x === undefined || y === undefined || width === undefined || height === undefined)
      return undefined;
    return width < 0 || height < 0 ? undefined : new CanvasBox({ x, y, width, height });
  }

  get x(): number {
    return this.across.from / 100;
  }

  get y(): number {
    return this.down.from / 100;
  }

  get width(): number {
    return this.across.length / 100;
  }

  get height(): number {
    return this.down.length / 100;
  }

  /** its extent on the axis that an arrangement puts boxes along */
  along(arrangement: Arrangement): Extent {
    return arrangement === "stacked" ? this.down : this.across;
  }

  overlaps(other: CanvasBox): boolean {
    return this.across.crosses(other.across) && this.down.crosses(other.down);
  }

  /** whether it holds `inner` whole, edges may meet */
  contains(inner: CanvasBox): boolean {
    return (
      this.across.roomAround(inner.across) !== undefined &&
      this.down.roomAround(inner.down) !== undefined
    );
  }

  surrounds(inner: CanvasBox): boolean {
    const beside = this.across.roomAround(inner.across);
    const above = this.down.roomAround(inner.down);
    return beside !== undefined && above !== undefined && beside + above > 0;
  }

  facing(other: CanvasBox): Facing | undefined {
    const across = this.across.gapTo(other.across);
    const down = this.down.gapTo(other.down);
    if (down >= 0 && across < 0)
      return {
        arrangement: "stacked",
        ...this.down.facing(other.down),
        overlap: Extent.onCanvas(this.across.sharedWith(other.across)),
      };
    if (across >= 0 && down < 0)
      return {
        arrangement: "side-by-side",
        ...this.across.facing(other.across),
        overlap: Extent.onCanvas(this.down.sharedWith(other.down)),
      };
    return undefined;
  }

  /** how the two sit: by the axis they are further apart on, which is the one of `facing` where they face each other */
  arrangementWith(other: CanvasBox): Arrangement {
    return this.down.gapTo(other.down) >= this.across.gapTo(other.across)
      ? "stacked"
      : "side-by-side";
  }

  /** whether it is read before `other`: by their centres along the arrangement, then across it */
  isReadBefore(other: CanvasBox, arrangement: Arrangement): boolean {
    const [mine, theirs] = [this.along(arrangement).centre(), other.along(arrangement).centre()];
    if (mine !== theirs) return mine < theirs;
    const beside = arrangement === "stacked" ? "side-by-side" : "stacked";
    return this.along(beside).centre() <= other.along(beside).centre();
  }
}

export interface Team {
  readonly id: string;
  /** what the file gives as its type, when that is a string */
  readonly type: string | undefined;
  readonly box: CanvasBox;
  /** its index among the teams, for the file's order */
  readonly order: number;
}

/** two teams in reading order, and how they sit */
export interface Pair {
  readonly teams: readonly [Team, Team];
  readonly arrangement: Arrangement;
}

/** a pair around a gap, and how far apart its facing edges are */
export interface Corridor extends Pair {
  readonly width: number;
}

/** the teams at the nearest edge on one side of an interaction */
interface Nearest {
  readonly edge: number;
  readonly teams: readonly Team[];
}

/** the teams in the order of one of their edges on an axis */
class EdgeOrder {
  readonly #teams: readonly Team[];
  /** the edge of each of them */
  readonly #edges: readonly number[];

  constructor(teams: readonly Team[], edgeOf: (team: Team) => number) {
    const byEdge = teams
      .map((team) => ({ team, edge: edgeOf(team) }))
      .sort((p, q) => p.edge - q.edge);
    this.#teams = byEdge.map(({ team }) => team);
    this.#edges = byEdge.map(({ edge }) => edge);
  }

  /** the index of the first team whose edge lies past `at` */
  firstPast(at: number): number {
    return this.#firstWhere((edge) => edge > at);
  }

  /** the index of the first team whose edge lies on `at` or past it */
  firstFrom(at: number): number {
    return this.#firstWhere((edge) => edge >= at);
  }

  #firstWhere(isReached: (edge: number) => boolean): number {
    let lo = 0;
    let hi = this.#teams.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (isReached(this.#edges[mid]!)) hi = mid;
      else lo = mid + 1;
    }
    return lo;
  }

  slice(from: number, to: number): readonly Team[] {
    return this.#teams.slice(from, to);
  }

  /**
   * Walks from index `start` by `step`, past the teams `keep` refuses, to the
   * first it takes and every other at the same edge; "too far" when more than
   * `budget` teams lie on the way.
   */
  walk(
    start: number,
    step: 1 | -1,
    { keep, budget }: { readonly keep: (team: Team) => boolean; readonly budget: number },
  ): Nearest | "none" | "too far" {
    const teams: Team[] = [];
    let nearest = 0;
    let passed = 0;
    for (let i = start; i >= 0 && i < this.#teams.length; i += step) {
      const [team, edge] = [this.#teams[i]!, this.#edges[i]!];
      if (teams.length > 0 && edge !== nearest) break;
      if (++passed > budget) return "too far";
      if (!keep(team)) continue;
      nearest = edge;
      teams.push(team);
    }
    return teams.length > 0 ? { edge: nearest, teams } : "none";
  }
}

/** where the teams that can cross an extent lie: the short ones from `lo` to before `hi`, and every long one */
interface TeamWindow {
  readonly lo: number;
  readonly hi: number;
  /** how many teams they are, the long ones counted in */
  readonly candidates: number;
}

/**
 * The teams on one axis, the one an arrangement puts them along. To find
 * those whose extent on it crosses another one: `short` by where they start,
 * the longest kept apart. A team that starts at or before that extent minus
 * `reach` (the longest of the short ones) ends before it, so the short teams
 * that can cross it lie in one window, found by binary search; the long ones
 * are looked at every time. Keeping the ceil(sqrt(n)) longest apart stops one
 * team as wide as the canvas (a platform under every column) from stretching
 * every window to the start. To find the nearest team before or after an
 * interaction: every team by where it starts and by where it ends.
 */
class TeamAxis {
  readonly #arrangement: Arrangement;
  readonly #short: EdgeOrder;
  readonly #long: readonly Team[];
  readonly #reach: number;
  readonly #byStart: EdgeOrder;
  readonly #byEnd: EdgeOrder;

  constructor(teams: readonly Team[], arrangement: Arrangement) {
    this.#arrangement = arrangement;
    const [start, end] = [
      (team: Team) => this.#extentOf(team).from,
      (team: Team) => this.#extentOf(team).to,
    ];
    const byLength = [...teams].sort((p, q) => this.#extentOf(q).length - this.#extentOf(p).length);
    const apart = Math.ceil(Math.sqrt(teams.length));
    const longestShort = byLength[apart];
    this.#short = new EdgeOrder(byLength.slice(apart), start);
    this.#long = byLength.slice(0, apart);
    this.#reach = longestShort ? this.#extentOf(longestShort).length : 0;
    this.#byStart = new EdgeOrder(teams, start);
    this.#byEnd = new EdgeOrder(teams, end);
  }

  #extentOf(team: Team): Extent {
    return team.box.along(this.#arrangement);
  }

  windowOf(box: CanvasBox): TeamWindow {
    const { from, to } = box.along(this.#arrangement);
    const lo = this.#short.firstPast(from - this.#reach);
    const hi = Math.max(lo, this.#short.firstFrom(to));
    return { lo, hi, candidates: hi - lo + this.#long.length };
  }

  /** the teams whose extent on this axis crosses the one of `box`, whose window this is */
  crossing(box: CanvasBox, { lo, hi }: TeamWindow): Team[] {
    const extent = box.along(this.#arrangement);
    const crosses = (team: Team): boolean => this.#extentOf(team).crosses(extent);
    return [...this.#short.slice(lo, hi).filter(crosses), ...this.#long.filter(crosses)];
  }

  /**
   * The nearest team before and after `box` among those crossing its extent
   * on `other`, one each or none. Two ways find them: walking this axis out
   * from the box (quick where the nearest team on each side is near, as in
   * stacked lanes), or looking at every team in the box's window on `other`
   * (quick where few teams cross that extent, as in columns). The walk gives
   * up once it has passed as many teams as that window holds.
   */
  corridorAround(box: CanvasBox, other: TeamAxis): Corridor | undefined {
    const { from, to } = box.along(this.#arrangement);
    const beside = box.along(other.#arrangement);
    const window = other.windowOf(box);
    const search = {
      keep: (team: Team) => other.#extentOf(team).crosses(beside),
      budget: window.candidates,
    };
    const before = this.#byEnd.walk(this.#byEnd.firstPast(from) - 1, -1, search);
    if (before === "none") return undefined;
    const after =
      before === "too far" ? before : this.#byStart.walk(this.#byStart.firstFrom(to), 1, search);
    if (after === "none") return undefined;
    return before === "too far" || after === "too far"
      ? this.#corridorAmong(other.crossing(box, window), { from, to })
      : this.#corridorBetween(before, after);
  }

  /** what the walks look for, read off every one of `teams` */
  #corridorAmong(
    teams: readonly Team[],
    { from, to }: { readonly from: number; readonly to: number },
  ): Corridor | undefined {
    const before = teams.filter((team) => this.#extentOf(team).to <= from);
    const after = teams.filter(
      (team) => this.#extentOf(team).to > from && this.#extentOf(team).from >= to,
    );
    const last = before.reduce((edge, team) => Math.max(edge, this.#extentOf(team).to), -Infinity);
    const next = after.reduce((edge, team) => Math.min(edge, this.#extentOf(team).from), Infinity);
    return this.#corridorBetween(
      { edge: last, teams: before.filter((team) => this.#extentOf(team).to === last) },
      { edge: next, teams: after.filter((team) => this.#extentOf(team).from === next) },
    );
  }

  /** one team on each side is a pair; none, or several at one edge, is not */
  #corridorBetween(before: Nearest, after: Nearest): Corridor | undefined {
    const [first, second] = [before.teams[0], after.teams[0]];
    if (!first || !second || before.teams.length > 1 || after.teams.length > 1) return undefined;
    return {
      teams: [first, second],
      arrangement: this.#arrangement,
      width: after.edge - before.edge,
    };
  }
}

/** the teams of a document by where they lie */
export class CanvasTeams {
  readonly #across: TeamAxis;
  readonly #down: TeamAxis;

  constructor(teams: readonly Team[]) {
    this.#across = new TeamAxis(teams, "side-by-side");
    this.#down = new TeamAxis(teams, "stacked");
  }

  /** the teams a document lists, but what has no string id or no box */
  static listedIn(document: JsonObject): readonly Team[] {
    const teams: Team[] = [];
    for (const shape of document.list("nodes")) {
      const [id, box] = [shape?.text("id"), shape && CanvasBox.ofShape(shape)];
      if (id !== undefined && box)
        teams.push({ id, type: shape?.text("type"), box, order: teams.length });
    }
    return teams;
  }

  /**
   * The teams `box` overlaps, in the file's order. They cross both its
   * extents: the axis with fewer candidates finds them (stacked lanes all
   * cross its horizontal extent, columns all cross its vertical one).
   */
  under(box: CanvasBox): readonly Team[] {
    const [across, down] = [this.#across.windowOf(box), this.#down.windowOf(box)];
    const crossing =
      across.candidates <= down.candidates
        ? this.#across.crossing(box, across)
        : this.#down.crossing(box, down);
    return crossing.filter((team) => team.box.overlaps(box)).sort((p, q) => p.order - q.order);
  }

  /** the two teams whose gap `box` lies in; in a gap on both axes, the ones whose facing edges are closer */
  corridorAround(box: CanvasBox): Corridor | undefined {
    const stacked = this.#down.corridorAround(box, this.#across);
    const sideBySide = this.#across.corridorAround(box, this.#down);
    if (!stacked || !sideBySide) return stacked ?? sideBySide;
    if (stacked.width === sideBySide.width) return undefined;
    return stacked.width < sideBySide.width ? stacked : sideBySide;
  }
}
