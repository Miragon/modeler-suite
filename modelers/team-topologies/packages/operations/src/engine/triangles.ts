/**
 * The triangle of a platform under a stack of lanes: it sits on the lowest lane, through
 * which the platform serves the others. It goes from the one that was lowest to the one that
 * is now, with its id and its notes, and is removed with the last lane that was served. One
 * more that a person drew into another lane stays with that.
 */
import { cut } from "@miragon/modeler-operations";
import type { InteractionEnds } from "@miragon/team-topologies-schema-model/interactions";

import { ListsByKey } from "./lists-by-key.js";
import { NotesOn } from "./notes-on.js";
import type { BatchParts } from "./parts.js";
import { type ConnectRequest, RequestRefusals } from "./requests.js";
import { StandIn } from "./stand-in.js";

/** the lanes of a stack that a batch changed: those it had, and the lowest now */
interface ServedStack {
  readonly lanes: readonly string[];
  readonly lowest: string;
}

export class Triangles {
  readonly #parts: BatchParts;
  readonly #notes: NotesOn;
  /** the x-as-a-services that the topology had, each with the lane it sat on, by the provider */
  readonly #had = new ListsByKey<{ readonly id: string; readonly lane: string }>();
  /** those of them that sit on another lane now, or on one that took the id of theirs */
  readonly #reseated = new Set<string>();

  /** `still`: what the interactions connect that the ops left */
  constructor(parts: BatchParts, still: ReadonlyMap<string, InteractionEnds>) {
    this.#parts = parts;
    this.#notes = new NotesOn(parts.draft, parts.report);
    for (const [id, { between, provider }] of still)
      if (between !== undefined && provider !== undefined)
        this.#had.add(provider, { id, lane: between[0] });
  }

  /** `connects`: those of the batch that have the platform serve a lane of the stack */
  seat(
    platform: string,
    { lanes, lowest }: ServedStack,
    connects: readonly ConnectRequest[],
  ): void {
    const { fresh } = this.#parts.draft;
    const had = this.#had.of(platform);
    let there = had.find(({ lane }) => lane === lowest && !fresh.has(lane))?.id;
    for (const { id, lane } of had) {
      const isLeft = lane === lanes.at(-1) && (lane !== lowest || fresh.has(lane));
      if (!isLeft) continue;
      if (there === undefined) this.#reseat(id, lowest, platform);
      else {
        this.#remove(id, `as ${cut(there)} connects ${cut(lowest)} and ${cut(platform)}`);
        this.#parts.requests.standIn(id, there);
      }
      there ??= id;
    }
    if (connects.length === 0) return;
    this.#checkSeat(platform, lowest, connects[0]!);
    there ??= this.#survivor(platform, lowest, connects);
    // one that a `set` made a service was there: it stays beside another one, as the file had them
    const others = connects.filter(({ id }) => id !== there && fresh.has(id));
    if (others.length > 0) new StandIn(this.#parts, this.#notes, there).run(platform, others);
  }

  /** a stack that nobody served: the connect to its lowest lane gets the triangle, else the first of them, on that lane */
  #survivor(platform: string, lowest: string, connects: readonly ConnectRequest[]): string {
    const { id } = connects.find(({ ends }) => ends[1] === lowest) ?? connects[0]!;
    this.#parts.requests.reseat(id, [platform, lowest]);
    return id;
  }

  /** no triangle goes on a lane that works with the platform in another way */
  #checkSeat(platform: string, lowest: string, request: ConnectRequest): void {
    const there = this.#parts.connections.between(platform, lowest)?.id;
    const mode = there && this.#parts.draft.interaction(there).mode;
    if (mode === undefined || mode === "x-as-a-service") return;
    const what =
      `${cut(platform)} serves the lanes over it through the lowest, ${cut(lowest)}, which ` +
      `${cut(there!)} connects with it as ${mode}, and two teams have one interaction; ` +
      this.#parts.connections.wayPast(there!);
    throw new RequestRefusals(request).refusal("pair-exists", what, "model", {
      ids: [there!, platform, lowest],
    });
  }

  #reseat(id: string, lowest: string, platform: string): void {
    this.#reseated.add(id);
    this.#parts.connections.reseat(id, [lowest, platform]);
    const what = `the lowest lane over ${cut(platform)} now`;
    this.#parts.report.changed(id, `re-seated ${cut(id)} on ${cut(lowest)}, ${what}`);
  }

  /** the ones left on a lane that is gone, as its platform serves no other */
  removeLeft(): void {
    const { draft, connections, requests, removedTeams } = this.#parts;
    for (const [id, { between }] of [...connections.before]) {
      const isGone = (team: string): boolean => !draft.elements.has(team) || draft.fresh.has(team);
      const lane = this.#reseated.has(id) ? undefined : between?.find(isGone);
      if (lane === undefined) continue;
      this.#remove(id, `with ${cut(lane)}`);
      requests.end(id);
      requests.checkNeighbours([id], removedTeams.opOf(lane));
    }
  }

  #remove(id: string, why: string): void {
    const { draft, report, connections } = this.#parts;
    const interaction = draft.interaction(id);
    draft.drop({ kind: "interaction", shape: interaction });
    connections.forget(id);
    report.removed(id, `${interaction.mode} interaction ${cut(id)}, ${why}`);
    this.#notes.detach(id);
  }
}
