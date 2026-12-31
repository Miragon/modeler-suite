/**
 * Where a new lane stands among the others when no hint says so: next to the one it has an
 * interaction with, a provider right below the lane it serves; else next to one that shares
 * a team beside the lanes with it, as such a team spans neighbours; else lowest. Never
 * between two lanes that an interaction holds together.
 */
import type { AreaLanes } from "./area-lanes.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneLink } from "./lane-chains.js";
import { ListsByKey } from "./lists-by-key.js";
import type { Along, StackRow } from "./stack-rows.js";

/** how much an interaction holds two lanes together, where a team that both work with counts 1 */
const HELD = 3;

interface Slot {
  readonly at: number;
  readonly along: Along;
}

export class LaneNeighbours {
  readonly #found: FoundLanes;
  /** the areas that the notes beside the lanes name */
  readonly areas: AreaLanes;
  /** by a lane, those that a connect of the batch has right below it, and the teams that one has beside it */
  readonly #below = new ListsByKey<string>();
  readonly #asked = new ListsByKey<string>();

  constructor(found: FoundLanes, areas: AreaLanes) {
    this.#found = found;
    this.areas = areas;
    for (const {
      ends: [p, q],
      isService,
    } of found.asks.pairs) {
      this.#below.add(q, p);
      if (!isService) this.#below.add(p, q);
    }
    for (const { team, row } of found.asks.beside) this.#asked.add(row, team);
  }

  /** the slot for `lane` from the index `from` up to `to`, the lowest of those as good */
  slot(lane: string, rows: readonly StackRow[], from: number, to: number): Slot {
    let [at, most] = [to, -Infinity];
    for (let i = from; i <= to; i++) {
      const worth = this.#worth(rows[i - 1]?.id, lane, rows[i]?.id);
      if (worth >= most) [at, most] = [i, worth];
    }
    const [over, under] = [rows[at - 1]?.id, rows[at]?.id];
    const isWithLower = this.#nearness(lane, under) > this.#nearness(over, lane);
    return { at, along: isWithLower ? "lower" : "upper" };
  }

  /**
   * A slot that a hint names, or the next one from the index `from` up to `to` past the lanes that
   * interactions hold together there: on the side the hint names, else on the other
   */
  beyondPair(
    rows: readonly StackRow[],
    slot: number,
    along: Along,
    [from, to]: readonly [number, number],
  ): number {
    const isParting = (at: number): boolean =>
      at > 0 && at < rows.length && this.#nearness(rows[at - 1]!.id, rows[at]!.id) === HELD;
    const start = Math.min(Math.max(slot, from), to);
    const way = along === "upper" ? 1 : -1;
    for (const step of [way, -way])
      for (let at = start; at >= from && at <= to; at += step) if (!isParting(at)) return at;
    return start;
  }

  /**
   * Whether the lowest lane of a stack works with a team right below it, other than a platform that
   * serves it or a team under its extension: the grouping around the lane would come on that too
   */
  isHeld(lane: string): boolean {
    const { asks, ties, served, extensions, groups } = this.#found;
    const below = ties.of(lane, "below").filter((team) => !served.lanesOf(team).has(lane));
    if (groups.holds(lane)) return below.length > 0 || asks.under.some(({ row }) => row === lane);
    return below.length > 0 && !extensions.arePast(below, this.#found.drawn.of(lane).lanes);
  }

  /** the pairs of neighbours that an interaction of the topology holds together */
  held(rows: readonly StackRow[]): LaneLink[] {
    const { ties, served } = this.#found;
    return rows.slice(1).flatMap(({ id: lower }, i) => {
      const { id: upper } = rows[i]!;
      if (!ties.of(upper, "below").includes(lower)) return [];
      return [{ ends: [lower, upper], isService: served.isDirect(lower, upper) }];
    });
  }

  /** the lanes in a row that share a team beside them, by what stands */
  gathered(rows: readonly StackRow[]): string[][] {
    const at = new Map(rows.map(({ id }, i) => [id, i]));
    return this.#shared(rows, (lane) => this.#standing(lane)).filter((lanes) => {
      const places = lanes.map((id) => at.get(id)!);
      return Math.max(...places) - Math.min(...places) === lanes.length - 1;
    });
  }

  /**
   * The lanes that share a team beside them which the batch adds, or connects with one more. For
   * a new lane those that stand keep their order: it has its slot, and goes without a trace.
   */
  asked(rows: readonly StackRow[]): string[][] {
    const { beside } = this.#found.asks;
    const isNew = (id: string): boolean => this.#found.asks.isNew(id);
    const more = beside.filter(({ team, row }) => isNew(team) || !isNew(row));
    const teams = new Set(more.map(({ team }) => team));
    return this.#shared(rows, (lane) => this.#beside(lane).filter((team) => teams.has(team)));
  }

  /** the lowest of `lanes` that shares a team beside it with a platform that a connect names for the team */
  lastWith(platforms: readonly string[], lanes: readonly string[]): string | undefined {
    const asked = this.#found.asks.beside.filter(({ row }) => platforms.includes(row));
    const teams = new Set(asked.map(({ team }) => team));
    return lanes.findLast((lane) => this.#beside(lane).some((team) => teams.has(team)));
  }

  /** the lanes that each team is on, where that is more than one */
  #shared(rows: readonly StackRow[], teamsOf: (lane: string) => readonly string[]): string[][] {
    const lanes = new ListsByKey<string>();
    for (const { id } of rows) for (const team of new Set(teamsOf(id))) lanes.add(team, id);
    return [...lanes.all].flatMap(([, ids]) => (ids.length > 1 ? [[...ids]] : []));
  }

  #worth(upper: string | undefined, lane: string, lower: string | undefined): number {
    const parted = this.#nearness(upper, lower);
    return this.#nearness(upper, lane) + this.#nearness(lane, lower) - HELD * parted;
  }

  /** how much two lanes belong together, one right above the other */
  #nearness(upper: string | undefined, lower: string | undefined): number {
    if (upper === undefined || lower === undefined) return 0;
    const isPair = this.#below.of(upper).includes(lower);
    if (isPair || this.#found.ties.of(upper, "below").includes(lower)) return HELD;
    const besideUpper = this.#beside(upper);
    return this.#beside(lower).some((team) => besideUpper.includes(team)) ? 1 : 0;
  }

  #beside(lane: string): string[] {
    return [...this.#standing(lane), ...this.#asked.of(lane)];
  }

  #standing(lane: string): string[] {
    const { ties } = this.#found;
    return [...ties.of(lane, "left"), ...ties.of(lane, "right")];
  }
}
