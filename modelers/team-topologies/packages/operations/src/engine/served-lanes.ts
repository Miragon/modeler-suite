/**
 * Which lanes the platforms of a topology serve: the one an x-as-a-service of a platform
 * is seated on, and through it every lane stacked above that one. Which lanes those are is
 * the schema model's rule (`lanesStackedAbove`), and nothing in this package repeats it.
 *
 * That rule follows the stacks over a bounded number of teams, more than 100 platforms over
 * 1,000 lanes need. A lane past the bound reads as not served, here as in the outline.
 */
import { lanesStackedAbove } from "@miragon/team-topologies-schema-model/interactions";
import { cut, EngineRefusal, idList } from "@miragon/modeler-operations";
import type { TtDocument } from "@miragon/team-topologies-schema-model";

import type { Pair, PairEnds } from "./ends.js";
import { ListsByKey } from "./lists-by-key.js";
import { FEW, NAMED } from "./named.js";
import { type ConnectRequest, RequestRefusals } from "./requests.js";

/** a platform and the lanes it serves in one of two drawings alone, each by id */
interface OtherLanes {
  readonly platform: string;
  readonly more: readonly string[];
  readonly less: readonly string[];
}

/** what the ops of a batch say themselves of whom a platform serves */
interface Said {
  /** a connect names the two */
  readonly isAsked: (platform: string, lane: string) => boolean;
  /** a remove ended it, whatever has its id now */
  readonly isRemoved: (team: string) => boolean;
}

export class ServedLanes {
  /** by the platform's id */
  readonly #byPlatform = new Map<string, Set<string>>();
  /** the teams that any provider serves through an interaction of its own, by its id */
  readonly #direct = new ListsByKey<string>();
  /** by any platform */
  readonly #all: ReadonlySet<string>;

  /**
   * `ends`: what the interactions of `doc` connect; a layout mode, which keeps every pair, hands on
   * those before it. `inside`: the teams in one drawn around lanes, which a platform serves with that one
   */
  constructor(
    doc: TtDocument,
    ends: Pick<PairEnds, "byId">,
    inside: (id: string) => readonly string[] = () => [],
  ) {
    const all = [...ends.byId.values()];
    const streams = new Set<string>();
    for (const { id, type } of doc.nodes) {
      if (type === "platform") this.#byPlatform.set(id, new Set());
      if (type === "stream-aligned") streams.add(id);
    }
    for (const { between, provider } of all) {
      if (between === undefined || provider === undefined) continue;
      this.#direct.add(provider, between[0]);
      if (streams.has(between[0])) this.#byPlatform.get(provider)?.add(between[0]);
    }
    for (const { provider, lanes } of lanesStackedAbove(doc, all))
      for (const lane of lanes) this.#byPlatform.get(provider)!.add(lane);
    for (const lanes of this.#byPlatform.values())
      for (const id of [...lanes].flatMap(inside)) if (streams.has(id)) lanes.add(id);
    this.#all = new Set([...this.#byPlatform.values()].flatMap((lanes) => [...lanes]));
  }

  /** whether a platform serves the lane */
  isServed(lane: string): boolean {
    return this.#all.has(lane);
  }

  /** whether an interaction of its own has any provider serve the team */
  isDirect(provider: string, team: string): boolean {
    return this.#direct.of(provider).includes(team);
  }

  /** whether one platform serves both, or one of them the other */
  areTogether(a: string, b: string): boolean {
    return [...this.#byPlatform].some(([platform, lanes]) =>
      [a, b].every((id) => id === platform || lanes.has(id)),
    );
  }

  /** the lanes a platform serves, none for another team */
  lanesOf(platform: string): ReadonlySet<string> {
    return this.#byPlatform.get(platform) ?? new Set();
  }

  /** the platforms that serve the lane */
  servingOf(lane: string): string[] {
    return this.#platforms().filter((id) => this.lanesOf(id).has(lane));
  }

  /** the first platform by id that serves a lane, and the first that serves others alone: those of another stack */
  twoStacks(): readonly [string, string] | undefined {
    const [first, ...others] = this.#platforms().filter((id) => this.lanesOf(id).size > 0);
    const apart = others.find(
      (id) => ![...this.lanesOf(id)].some((l) => this.lanesOf(first!).has(l)),
    );
    return apart === undefined ? undefined : [first!, apart];
  }

  /** refuses what a layout mode drew where a platform serves other lanes in it than here; `what` it did, `instead` what helps */
  refuseOthers(drawn: ServedLanes, what: string, instead: string): void {
    const [other] = this.#others(drawn);
    if (other !== undefined) throw ServedLanes.#refusal(other, what, instead);
  }

  /** the same where a platform serves a lane less; a line for each that serves more */
  linesOfMore(drawn: ServedLanes, what: string, instead: string): string[] {
    const others = this.#others(drawn);
    const other = others.find(({ less }) => less.length > 0);
    if (other !== undefined) throw ServedLanes.#refusal(other, what, instead);
    return others.flatMap((other) => ServedLanes.#lineOfMore(other, FEW));
  }

  /**
   * The same for columns, where each interaction stands for its own pair alone, and teams over one
   * another are a stack all the same: a line for each platform that serves other teams than before only as
   * they stand there; `named`: how many of them it names
   */
  linesOfStacked(
    drawn: ServedLanes,
    isRemoved: Said["isRemoved"] = () => false,
    named = FEW,
  ): string[] {
    const platforms = [...new Set([...this.#platforms(), ...drawn.#platforms()])].sort();
    const others = platforms.map((platform) => {
      const isStill = (lane: string): boolean => !isRemoved(platform) && !isRemoved(lane);
      const was = this.#stackedOver(platform).filter(isStill);
      const more = drawn.#stackedOver(platform).filter((lane) => !was.includes(lane));
      const less = was.filter((lane) => !drawn.#of(platform).has(lane));
      const still = more.filter((lane) => isStill(lane) && this.#of(platform).has(lane));
      return { platform, more: more.filter((lane) => !still.includes(lane)), less, still };
    });
    return [
      ...others.flatMap((other) => ServedLanes.#lineOfMore(other, named)),
      ...others.flatMap((o) => ServedLanes.#lineOfStill(o.platform, o.still, named)),
      ...others.flatMap((other) => ServedLanes.#lineOfLess(other, named)),
    ];
  }

  /** the lanes that a platform serves through no interaction of their own, by id */
  #stackedOver(platform: string): string[] {
    return [...this.lanesOf(platform)].filter((lane) => !this.isDirect(platform, lane)).sort();
  }

  /** a line for each platform that serves a lane less: one of a stack over it, as each keeps its triangle */
  linesOfLess(drawn: ServedLanes): string[] {
    return this.#others(drawn).flatMap((other) => ServedLanes.#lineOfLess(other, FEW));
  }

  /** whether a platform serves a lane less in `drawn`, but for those that `isRemoved` */
  isLessIn(drawn: ServedLanes, isRemoved: Said["isRemoved"]): boolean {
    return this.#others(drawn, isRemoved).some(({ less }) => less.length > 0);
  }

  /**
   * Refuses a drawing where a platform serves a lane that it did not serve and `isAsked` does not
   * know of; `services`: those that the ops ask for, of which one that brings it a lane is named
   */
  refuseUnasked(
    drawn: ServedLanes,
    { isAsked, isRemoved }: Said,
    services: readonly ConnectRequest[],
  ): void {
    for (const { platform, more } of this.#others(drawn, isRemoved)) {
      const unasked = more.filter((lane) => !isAsked(platform, lane));
      if (unasked.length === 0) continue;
      const lanes = idList(unasked, NAMED, "and");
      const isNew = (lane: string): boolean =>
        drawn.lanesOf(platform).has(lane) && !this.lanesOf(platform).has(lane);
      const [request, ...others] = services.filter(
        ({ ends: [provider, lane] }) => provider === platform && isNew(lane),
      );
      const out =
        others.length > 0
          ? `the connects of ${cut(platform)}`
          : `this ${request?.verb ?? "connect"}`;
      const what =
        `${cut(platform)} would serve ${lanes} too, as a platform serves every lane of the stack over it; connect ` +
        `${cut(platform)} to ${lanes} too${request === undefined ? "" : `, or leave ${out} out`}`;
      const ids = [platform, ...unasked.slice(0, NAMED)];
      throw new RequestRefusals(request).refusal("pair-broken", what, "model", { ids });
    }
  }

  /** refuses a drawing where a platform serves a lane less, which no op says */
  refuseLess(drawn: ServedLanes): void {
    const other = this.#others(drawn).find(({ less }) => less.length > 0);
    if (other !== undefined)
      throw ServedLanes.#refusal(other, "the lanes that this batch asks for", "no op ends that");
  }

  /** a line for each platform that serves other lanes in `drawn`, but for what the ops say themselves */
  linesOfChange(drawn: ServedLanes, { isAsked, isRemoved }: Said): string[] {
    const others = this.#others(drawn, isRemoved).map((other) => {
      const { platform } = other;
      const unasked = other.more.filter((lane) => !isAsked(platform, lane));
      // the triangle of one that served nobody is new: the lane it sits on is not one more
      const isFirst = (lane: string): boolean =>
        this.#of(platform).size === 0 && drawn.isDirect(platform, lane);
      const more = unasked.filter((lane) => !isFirst(lane));
      // what takes the interaction of a team that is no lane away says so itself
      const less = other.less.filter((lane) => this.lanesOf(platform).has(lane));
      return { ...other, more, less, first: unasked.filter(isFirst) };
    });
    return [
      ...others.flatMap(({ platform, first }) =>
        first.map((lane) => `${cut(platform)} serves ${cut(lane)} now`),
      ),
      ...others.flatMap((other) => ServedLanes.#lineOfMore(other, NAMED)),
      ...others.flatMap((other) => ServedLanes.#lineOfLess(other, NAMED)),
    ];
  }

  /** a line for each platform that serves a lane as it stands in its stack, though a remove named the service; `ended`: these */
  linesOfStill(ended: readonly Pair[]): string[] {
    const still = new ListsByKey<string>();
    for (const [platform, lane] of ended)
      if (this.lanesOf(platform).has(lane) && !still.of(platform).includes(lane))
        still.add(platform, lane);
    const platforms = [...new Set(ended.map(([platform]) => platform))].sort();
    return platforms.flatMap((platform) =>
      ServedLanes.#lineOfStill(platform, still.of(platform), NAMED),
    );
  }

  static #lineOfStill(platform: string, lanes: readonly string[], named: number): string[] {
    if (lanes.length === 0) return [];
    return [`${cut(platform)} still serves ${idList(lanes, named, "and")}, stacked over it`];
  }

  static #lineOfMore({ platform, more }: OtherLanes, named: number): string[] {
    if (more.length === 0) return [];
    return [`${cut(platform)} serves ${idList(more, named, "and")} too now, stacked over it`];
  }

  static #lineOfLess({ platform, less }: OtherLanes, named: number): string[] {
    if (less.length === 0) return [];
    return [
      `${cut(platform)} no longer serves ${idList(less, named, "and")}, stacked over it before`,
    ];
  }

  /** the platforms of either drawing that serve other lanes in `drawn`, by id; one that `isRemoved` has served none, and nobody it */
  #others(drawn: ServedLanes, isRemoved: Said["isRemoved"] = () => false): OtherLanes[] {
    const platforms = [...new Set([...this.#platforms(), ...drawn.#platforms()])].sort();
    return platforms.flatMap((platform) => {
      const had = isRemoved(platform) ? [] : [...this.#of(platform)];
      const [was, is] = [new Set(had.filter((lane) => !isRemoved(lane))), drawn.#of(platform)];
      const more = [...is].filter((lane) => !was.has(lane)).sort();
      const less = [...was].filter((lane) => !is.has(lane)).sort();
      return more.length + less.length > 0 ? [{ platform, more, less }] : [];
    });
  }

  /** whom a platform serves, or a team that is one in the other drawing: a type alone ends no interaction */
  #of(provider: string): ReadonlySet<string> {
    return new Set([...this.lanesOf(provider), ...this.#direct.of(provider)]);
  }

  /** by id */
  #platforms(): string[] {
    return [...this.#byPlatform.keys()].sort();
  }

  static #refusal({ platform, more, less }: OtherLanes, what: string, instead: string) {
    const lanes =
      less.length > 0
        ? `no longer serve ${idList(less, FEW, "and")}`
        : `serve ${idList(more, FEW, "and")}, which it does not`;
    return new EngineRefusal(
      "pair-broken",
      `${what} would have ${cut(platform)} ${lanes}; ${instead}`,
      "model",
      { ids: [platform, ...less, ...more].slice(0, 1 + FEW).map((id) => cut(id)) },
    );
  }
}
