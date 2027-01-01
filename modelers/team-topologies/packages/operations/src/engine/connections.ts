/**
 * The two teams each interaction of a batch connects: as the topology had them, or
 * as a connect of the batch named them.
 *
 * The topology's are read when they are first needed, on the topology as it is by
 * then: an interaction an op removed earlier holds no pair any more, so what it
 * overlapped may be read otherwise. They are read before a team goes (`on`), so no
 * removal of a team changes them.
 */
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";
import { cut } from "@miragon/modeler-operations";

import { TeamArrangement } from "./arrangement.js";
import { type Pair, PairEnds } from "./ends.js";
import type { Connection } from "./kept-pairs.js";
import { ListsByKey } from "./lists-by-key.js";
import type { ConnectRequest } from "./requests.js";
import type { TopologyDraft } from "./topology-draft.js";

export class Connections {
  readonly #draft: TopologyDraft;
  #before: Map<string, InteractionEnds> | undefined;
  /** the interactions the topology had on each team */
  #onTeam: ListsByKey<string> | undefined;
  /** the teams the batch's connects named, by the interaction */
  readonly #made = new Map<string, Pair>();

  /** the interactions whose mode a `set` of the batch changed */
  readonly #changed = new Set<string>();

  readonly #confirmed: Pair[] = [];
  /** the teams of the connects that found an interaction there, and added none */
  readonly confirmed: readonly Pair[] = this.#confirmed;

  readonly #ended: Pair[] = [];
  /** each provider and the team it served, of the services that a remove names */
  readonly ended: readonly Pair[] = this.#ended;

  constructor(draft: TopologyDraft) {
    this.#draft = draft;
  }

  /** the ends of the interactions the topology had, without what the batch added */
  get before(): ReadonlyMap<string, InteractionEnds> {
    this.#before ??= new Map(new PairEnds(this.#draft.doc, this.#draft.fresh).byId);
    return this.#before;
  }

  /** one that the topology had sits on another pair from here on, or on its own the other way round, as if it always had */
  reseat(
    interaction: string,
    pair: Pair,
    arrangement: InteractionEnds["arrangement"] = this.before.get(interaction)!.arrangement,
  ): void {
    const was = this.before.get(interaction)!;
    this.#before!.set(interaction, { ...was, arrangement, between: pair, overlaps: pair });
  }

  made(interaction: string, pair: Pair): void {
    this.#made.set(interaction, pair);
  }

  change(interaction: string): void {
    this.#changed.add(interaction);
  }

  /** what helps where an interaction is in the way of the lanes: a set that names it would fail after its removal */
  wayPast(interaction: string): string {
    const id = cut(interaction);
    return this.#changed.has(interaction) ? `leave the set of ${id} out` : `remove ${id} first`;
  }

  confirm(pair: Pair): void {
    this.#confirmed.push(pair);
  }

  /** a remove names one: a stack may have the platform serve the lane all the same */
  end(interaction: string): void {
    const { between, provider } = this.before.get(interaction) ?? {};
    if (between !== undefined && provider !== undefined)
      this.#ended.push([provider, between.find((team) => team !== provider)!]);
  }

  /** one is gone, whoever connected it: another may have its id */
  forget(interaction: string): void {
    this.#before?.delete(interaction);
    this.#made.delete(interaction);
  }

  /** by its id, for a connect of two teams that stand one over the other, the lower no lane nor platform: what connected them, of `stood` */
  stacked(
    stood: ReadonlyMap<string, InteractionEnds>,
    connects: readonly ConnectRequest[],
  ): ReadonlyMap<string, InteractionEnds> {
    const { fresh } = this.#draft;
    const seats = [...stood.values()].filter(
      ({ between, arrangement }) =>
        arrangement === "stacked" &&
        !TeamArrangement.isRow(this.#draft.typeOf(between![1])) &&
        !between!.some((team) => fresh.has(team)),
    );
    return new Map(
      connects.flatMap(({ id, ends }) => {
        const seat = seats.find(({ between }) => ends.every((team) => between!.includes(team)));
        return seat === undefined ? [] : [[id, seat] as const];
      }),
    );
  }

  /** the interactions of the topology on a team, by id: none that sat on another one of its id, now gone */
  on(team: string): string[] {
    this.#onTeam ??= this.#readOnTeams();
    const had = this.#draft.fresh.has(team) ? [] : this.#onTeam.of(team);
    const ids = had.filter((id) => this.before.has(id));
    for (const [id, pair] of this.#made) if (pair.includes(team)) ids.push(id);
    return ids.sort();
  }

  /** the interaction on a pair, if any: the first by id of those the topology had, else the first the batch connected */
  between(a: string, b: string): Connection | undefined {
    const key = PairEnds.keyOf(a, b);
    const isOnThem = (pair: Pair | undefined): pair is Pair =>
      pair !== undefined && PairEnds.keyOf(...pair) === key;
    let had: Connection | undefined;
    const isNew = [a, b].some((team) => this.#draft.fresh.has(team));
    for (const [id, { between: pair }] of isNew ? [] : this.before)
      if (isOnThem(pair) && (had === undefined || id < had.id)) had = { id, pair };
    if (had !== undefined) return had;
    for (const [id, pair] of this.#made) if (isOnThem(pair)) return { id, pair };
    return undefined;
  }

  #readOnTeams(): ListsByKey<string> {
    const onTeam = new ListsByKey<string>();
    for (const [id, { between }] of this.before)
      for (const team of between ?? []) onTeam.add(team, id);
    return onTeam;
  }
}
