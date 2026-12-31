/**
 * What the lanes and the teams that go with them come to lie on: a team that did not move
 * with them, as it works with none, goes out of their way, to the side it stands on. A
 * drawing that would put one of them on another is refused.
 */
import { cut } from "@miragon/modeler-operations";
import { surrounds } from "@miragon/team-topologies-schema-model/interactions";

import { SIDE_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import type { DrawnStacks } from "./drawn-stacks.js";
import type { FoundLanes } from "./found-lanes.js";
import type { LaneGroups } from "./lane-groups.js";
import type { LaneLog } from "./lane-log.js";
import { RequestRefusals } from "./requests.js";
import type { Scene } from "./scene.js";
import type { ServedLanes } from "./served-lanes.js";
import type { Ties } from "./ties.js";

export class LaneClearance {
  readonly #scene: Scene;
  readonly #before: ReadonlyMap<string, Box>;
  readonly #log: LaneLog;
  readonly #groups: LaneGroups;
  readonly #idle: ReadonlySet<string>;
  readonly #drawn: DrawnStacks;
  /** the teams where they stood */
  readonly #stood = new BoxIndex<string>();

  /** `before`: where everything stood */
  constructor(
    {
      scene,
      log,
      groups,
      idle,
      drawn,
    }: Pick<FoundLanes, "scene" | "log" | "groups" | "idle" | "drawn">,
    before: ReadonlyMap<string, Box>,
  ) {
    this.#scene = scene;
    this.#before = before;
    this.#log = log;
    this.#groups = groups;
    this.#idle = idle;
    this.#drawn = drawn;
    for (const [id, box] of before) if (scene.kindOf(id) === "team") this.#stood.add(box, id);
  }

  /** `leaving`: the lanes that a move puts elsewhere, once all others stand; `ties`: who works with whom; `served`: a lane too that a platform serves through the stack below it */
  run(leaving: ReadonlySet<string>, ties: Ties, served: ServedLanes): void {
    const drawn = new Set(this.#scene.given.keys());
    const around = Box.around(this.#scene.shapes("team"));
    // what comes to lie on a note, or a note on it, is looked at once all of it stands (lane-batch.ts)
    const isNote = (id: string): boolean => this.#scene.kindOf(id) === "annotation";
    const isAtWork = (team: string): boolean => ties.all(team).length > 0 || served.isServed(team);
    // one that works with nobody makes room too where it went along with the lanes
    const isFirm = (team: string): boolean =>
      !this.#idle.has(team) && (drawn.has(team) || isAtWork(team) || this.#isGrouped(team));
    for (const id of [...drawn].filter((other) => !isNote(other)))
      for (const other of this.#coveredBy(id).filter((team) => !leaving.has(team)))
        // a lane stands with the others of its stack, whatever a grouping of some takes in beside them
        if (this.#groups.has(id) && this.#isInStack(other)) this.#refuse(id, other);
        else if (!isFirm(other)) this.#sweep(other, id, around!);
        else if (this.#idle.has(id)) this.#sweep(id, other, around!);
        else this.#refuse(id, other);
  }

  #isInStack(team: string): boolean {
    const isLane = this.#scene.team(team)!.type === "stream-aligned" && this.#drawn.has(team);
    return isLane && this.#drawn.of(team).lanes.length > 1;
  }

  /** whether a person drew the team around another one, or inside one: it goes nowhere without that */
  #isGrouped(team: string): boolean {
    const box = this.#before.get(team)!;
    return this.#stood
      .all(box)
      .some(({ value, rect }) => value !== team && (surrounds(rect, box) || surrounds(box, rect)));
  }

  /** the teams that `id` lies on now and did not before, but for a grouping and what belongs in it */
  #coveredBy(id: string): string[] {
    const was = this.#before.get(id);
    return this.#scene.hits(this.#scene.box(id), (other, kind) => {
      const before = this.#before.get(other);
      const isNew = was === undefined || before === undefined;
      const isIn = this.#groups.isIn(id, other) || this.#groups.isIn(other, id);
      if (kind !== "team" || other === id || isIn) return false;
      return isNew || !was.overlaps(before);
    });
  }

  /** `around`: all teams */
  #sweep(team: string, over: string, { x, right }: Box): void {
    const box = this.#scene.box(team);
    const way = box.x + box.right < x + right ? "left" : "right";
    const slot = this.#scene.freeSlot(box, way, SIDE_GAP);
    if (slot === undefined) this.#refuse(over, team);
    this.#scene.put(team, slot.rect);
    this.#log.did(team, `moved ${cut(team)} ${way}, out of the way of ${cut(over)}`);
  }

  #refuse(team: string, other: string): never {
    const ids = this.#before.has(other) ? [team, other] : [other, team];
    const [one, there] = ids.map((id) => cut(id));
    const what = `the lanes that this batch asks for would put ${one} on ${there}`;
    throw new RequestRefusals(undefined).refusal("no-room", what, "model", { ids });
  }
}
