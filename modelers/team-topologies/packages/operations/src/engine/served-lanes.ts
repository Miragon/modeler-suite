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

import type { PairEnds } from "./ends.js";

/** how many lanes a line names before it counts the rest */
const FEW = 3;

/** a platform and the lanes it serves in one of two drawings alone, each by id */
interface OtherLanes {
  readonly platform: string;
  readonly more: readonly string[];
  readonly less: readonly string[];
}

export class ServedLanes {
  /** by the platform's id */
  readonly #byPlatform = new Map<string, Set<string>>();
  /** by any platform */
  readonly #all: ReadonlySet<string>;

  /** `ends`: what the interactions of `doc` connect; a layout mode, which keeps every pair, hands on those before it */
  constructor(doc: TtDocument, ends: PairEnds) {
    const all = [...ends.byId.values()];
    const streams = new Set<string>();
    for (const { id, type } of doc.nodes) {
      if (type === "platform") this.#byPlatform.set(id, new Set());
      if (type === "stream-aligned") streams.add(id);
    }
    for (const { between, provider } of all) {
      if (between === undefined || !streams.has(between[0])) continue;
      this.#byPlatform.get(provider ?? "")?.add(between[0]);
    }
    for (const { provider, lanes } of lanesStackedAbove(doc, all))
      for (const lane of lanes) this.#byPlatform.get(provider)!.add(lane);
    this.#all = new Set([...this.#byPlatform.values()].flatMap((lanes) => [...lanes]));
  }

  /** whether a platform serves the lane */
  isServed(lane: string): boolean {
    return this.#all.has(lane);
  }

  /** the lanes a platform serves, none for another team */
  lanesOf(platform: string): ReadonlySet<string> {
    return this.#byPlatform.get(platform) ?? new Set();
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
    return others.map(
      ({ platform, more }) =>
        `${cut(platform)} serves ${idList(more, FEW, "and")} too now, stacked over it`,
    );
  }

  /** a line for each platform that serves a lane less: one of a stack over it, as each keeps its triangle */
  linesOfLess(drawn: ServedLanes): string[] {
    return this.#others(drawn).flatMap(({ platform, less }) =>
      less.length > 0
        ? [`${cut(platform)} no longer serves ${idList(less, FEW, "and")}, stacked over it before`]
        : [],
    );
  }

  /** the platforms that serve other lanes in `drawn`, by id */
  #others(drawn: ServedLanes): OtherLanes[] {
    return this.#platforms().flatMap((platform) => {
      const [was, is] = [this.lanesOf(platform), drawn.lanesOf(platform)];
      const more = [...is].filter((lane) => !was.has(lane)).sort();
      const less = [...was].filter((lane) => !is.has(lane)).sort();
      return more.length + less.length > 0 ? [{ platform, more, less }] : [];
    });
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
