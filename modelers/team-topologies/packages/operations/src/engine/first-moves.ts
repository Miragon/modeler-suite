/**
 * The move to send before a connect whose teams do not stand so that an interaction
 * fits: the first that would itself pass, and the connect after it. Never one of a
 * team drawn inside another, which it would take out.
 */
import { type Side, whole } from "@miragon/modeler-operations";
import type { InteractionMode } from "@miragon/team-topologies-schema-model";

import type { KeptPairs } from "./kept-pairs.js";
import type { Rehearsal } from "./rehearsal.js";
import type { Anchor, ConnectRequest, OpSkeleton, PlaceRequest } from "./requests.js";
import type { Scene } from "./scene.js";

/** a team to move, and where to */
interface FirstMove {
  readonly team: string;
  readonly hint: Anchor;
}

export class FirstMoves {
  readonly #scene: Scene;
  readonly #pairs: KeptPairs;
  readonly #rehearse: Rehearsal | undefined;
  readonly #requests: readonly PlaceRequest[];

  constructor(
    scene: Scene,
    pairs: KeptPairs,
    rehearse: Rehearsal | undefined,
    requests: readonly PlaceRequest[],
  ) {
    this.#scene = scene;
    this.#pairs = pairs;
    this.#rehearse = rehearse;
    this.#requests = requests;
  }

  /** the move before `connect`, undefined where none passes */
  offer(connect: ConnectRequest, mode: InteractionMode): OpSkeleton | undefined {
    const rehearse = this.#rehearse;
    if (rehearse === undefined) return undefined;
    const before = this.#pairs.ends();
    for (const { team, hint } of FirstMoves.#candidates(connect, mode)) {
      if (!this.#isFree(team, hint.anchor)) continue;
      try {
        rehearse.place(this.#scene.fork(), {
          requests: [
            { kind: "move", ids: [team], op: 0, hint },
            { ...connect, op: 1 },
          ],
          before,
        });
      } catch {
        continue;
      }
      const send = { op: "move", ids: [team], [hint.side]: hint.anchor };
      if (rehearse.helps({ send, op: connect.op, isFirst: true })) return send;
    }
    return this.#ofRows(connect, mode).find((send) =>
      rehearse.helps({ send, op: connect.op, isFirst: true }),
    );
  }

  #isFree(team: string, anchor: string): boolean {
    return whole(team) && whole(anchor) && this.#scene.around(team).length === 0;
  }

  /**
   * The moves of a lane into the stack over the platform that is to serve it, with the others that
   * the batch connects to that, alone, and next to a lane that it works with; and of a platform
   * that works with nobody under the lane: the stack makes room (batch-stacks.ts), which the
   * placement pass alone does not know
   */
  #ofRows({ ends: [platform, lane] }: ConnectRequest, mode: InteractionMode): OpSkeleton[] {
    const scene = this.#scene;
    const isServed = mode === "x-as-a-service" && scene.team(platform)?.type === "platform";
    if (!scene.areLanes || !isServed || !this.#isLane(lane)) return [];
    const lowest = this.#lowestOver(platform);
    const anchor = lowest ?? platform;
    const side = lowest === undefined ? "above" : "below";
    const sends: OpSkeleton[] = [];
    if (lane !== anchor && this.#isFree(lane, anchor)) {
      const all = this.#namedWith(lane, platform).filter((id) => this.#isFree(id, anchor));
      if (all.length > 1 && !all.includes(anchor))
        sends.push({ op: "move", ids: all, [side]: anchor });
      sends.push({ op: "move", ids: [lane], [side]: anchor });
      for (const other of this.#workingWith(lane))
        sends.push(
          { op: "move", ids: [lane], below: other },
          { op: "move", ids: [lane], above: other },
        );
    }
    if (this.#isFree(platform, lane) && this.#pairs.on(platform).length === 0)
      sends.push({ op: "move", ids: [platform], below: lane });
    return sends;
  }

  #isLane(id: string): boolean {
    return this.#scene.team(id)?.type === "stream-aligned";
  }

  /** the lanes that the connects of the batch which have no place yet have the platform serve, `lane` among them */
  #namedWith(lane: string, platform: string): string[] {
    const lanes = this.#requests.flatMap((r) => {
      if (r.kind !== "connect" || r.ends[0] !== platform || !this.#isLane(r.ends[1])) return [];
      const isService = this.#scene.interaction(r.id)?.mode === "x-as-a-service";
      return isService && this.#scene.isUnplaced(r.id) ? [r.ends[1]] : [];
    });
    return [...new Set([lane, ...lanes.filter((id) => !this.#scene.isUnplaced(id))])];
  }

  /** the lanes that have an interaction with a lane */
  #workingWith(lane: string): string[] {
    const teams = this.#pairs.on(lane).flatMap((id) => this.#pairs.of(id) ?? []);
    return teams.filter((id) => id !== lane && this.#isLane(id) && whole(id));
  }

  /** the lowest lane over a platform, however far, not a grouping of lanes */
  #lowestOver(platform: string): string | undefined {
    const under = this.#scene.box(platform);
    return this.#scene
      .teams()
      .filter(({ type }) => type === "stream-aligned")
      .map(({ id }) => ({ id, box: this.#scene.box(id) }))
      .filter(({ box }) => box.bottom <= under.y && box.x < under.right && under.x < box.right)
      .sort((a, b) => b.box.bottom - a.box.bottom)
      .find(({ id }) => !this.#scene.inside(id).some((inner) => this.#isLane(inner)))?.id;
  }

  /** an x-as-a-service stacks its teams, the provider below; any other mode takes every side, the second team first */
  static *#candidates(
    { ends: [p, q] }: ConnectRequest,
    mode: InteractionMode,
  ): Generator<FirstMove> {
    if (mode === "x-as-a-service") {
      yield { team: p, hint: { side: "below", anchor: q } };
      yield { team: q, hint: { side: "above", anchor: p } };
      return;
    }
    const sides: readonly Side[] = ["rightOf", "below", "leftOf", "above"];
    for (const side of sides) yield { team: q, hint: { side, anchor: p } };
    for (const side of sides) yield { team: p, hint: { side, anchor: q } };
  }
}
