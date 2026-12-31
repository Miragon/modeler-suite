/**
 * The teams that serve one lane alone from below after a batch, each under an extension of
 * that lane (lane-extensions.ts). One that stands there stays, unless what the batch drew
 * comes over it: then it goes on to the right, and the lane with it. A lane that lost one of
 * them ends over the last of the others, or where the other lanes of its stack do.
 */
import { cut } from "@miragon/modeler-operations";
import type { TeamNode } from "@miragon/team-topologies-schema-model";

import { Box } from "./box.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneAsks } from "./lane-asks.js";
import { LaneExtensions } from "./lane-extensions.js";
import type { LaneGrid } from "./lane-grid.js";
import type { LaneLog } from "./lane-log.js";
import { ListsByKey } from "./lists-by-key.js";
import type { Scene } from "./scene.js";
import type { SceneSlots } from "./scene-slots.js";

export class LaneUnders {
  readonly #scene: Scene;
  readonly #asks: LaneAsks;
  readonly #log: LaneLog;
  readonly #before: LaneExtensions;
  readonly #still: LaneExtensions;
  /** the teams that the batch has serve a lane from under its extension, by the lane */
  readonly #new = new ListsByKey<string>();
  /** the interactions of each lane with what is above and below it, but for the teams under its extension */
  readonly #seated = new ListsByKey<string>();
  /** where the teams stood */
  readonly #was: ReadonlyMap<string, Box>;

  /** `isBusy`: whether an interaction that the ops left is on a team */
  constructor(found: FoundLanes, isBusy: (team: string) => boolean) {
    const { scene, asks, stood, ends } = found;
    this.#scene = scene;
    this.#asks = asks;
    this.#log = found.log;
    this.#before = found.extensionsBefore;
    this.#still = found.extensions;
    for (const { team, row } of asks.under)
      if (!isBusy(team) && this.#isUnder(team, row)) this.#new.add(row, team);
    this.#was = new Map(stood.map((team) => [team.id, Box.of(team)]));
    for (const [id, { between, arrangement }] of ends) {
      if (between === undefined || arrangement !== "stacked") continue;
      const [upper, lower] = between;
      this.#seated.add(lower, id);
      if (!LaneExtensions.isExtending(scene.team(lower)!)) this.#seated.add(upper, id);
    }
  }

  /** a team that serves one lane and works with no other, where no hint puts it elsewhere and none is drawn around it */
  #isUnder(team: string, lane: string): boolean {
    const { under, beside, others } = this.#asks;
    const isAlone = [...under, ...beside].filter((other) => other.team === team).length === 1;
    const hint = others.get(team)?.hint;
    const isHere = hint === undefined || (hint.side === "below" && hint.anchor === lane);
    return isAlone && isHere && !this.#scene.leavesOuter(team, lane);
  }

  /** the teams under the extension of a lane, left to right, those that come there last */
  of(lane: string): string[] {
    return [...this.#standing(lane).map(({ id }) => id), ...this.#new.of(lane)];
  }

  #standing(lane: string): readonly TeamNode[] {
    return this.#still.under(lane);
  }

  /** whether the batch puts a team under the extension of a lane */
  come(lane: string): boolean {
    return this.#new.of(lane).length > 0;
  }

  /** draws the teams under one lane, and the lane over them; how far its end went to the right */
  draw(lane: string, grid: LaneGrid, slots: SceneSlots): number {
    const [standing, added] = [this.#standing(lane), this.#new.of(lane)];
    const ids = new Set(standing.map(({ id }) => id));
    const left = this.#before.under(lane).filter(({ id }) => !ids.has(id));
    const box = this.#scene.box(lane);
    const stay = standing.map(({ id }) => ({ id, start: this.#scene.box(id) }));
    const isShorter = left.some(({ position }) => position.x >= grid.right);
    const come = added.map((id) => ({
      id,
      start: grid.underExtension(this.#scene.team(id)!.size, box.bottom),
    }));
    const under = [...stay, ...come];
    const seats = this.#seated.of(lane).map((id) => this.#scene.box(id).right);
    const end = isShorter ? Math.max(grid.right, ...seats) : box.right;
    const from = { ...box, width: Math.min(end, box.right) - box.x };
    const over = LaneExtensions.over(from, under, slots);
    for (const { id } of under) this.#say(id, lane);
    const by = Box.hundredths(over.right - box.right);
    if (by === 0) return 0;
    this.#scene.put(lane, over);
    const last = under.at(-1)?.id;
    this.#log.did(
      lane,
      last === undefined
        ? `narrowed ${cut(lane)}, as ${cut(left[0]!.id)} no longer stands under its end`
        : `${by > 0 ? "widened" : "narrowed"} ${cut(lane)} ${by > 0 ? "over" : "to the end of"} ${cut(last)}`,
    );
    return by;
  }

  #say(team: string, lane: string): void {
    if (this.#new.of(lane).includes(team)) {
      const verb = this.#asks.isNew(team) ? "placed" : "moved";
      this.#log.did(team, `${verb} ${cut(team)} under ${cut(lane)}`);
      return;
    }
    const by = this.#scene.box(team).x - this.#was.get(team)!.x;
    if (by !== 0)
      this.#log.did(team, `moved ${cut(team)} ${by > 0 ? "right" : "left"} under ${cut(lane)}`);
  }
}
