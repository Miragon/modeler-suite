/**
 * The flows of change after a batch or tidy moved the teams: an arrow that reached over
 * all teams (or over all stream-aligned ones, by the types the file had) still does, and a
 * new one goes over all of them, also over those that came after it. An arrow the file has
 * only grows, at the end where the teams reach further than they did; it never gets
 * shorter, and one that ended before the last team stays as it is, for it may be meant so.
 *
 * It covers nothing it did not cover: where something lies at its longer end, the arrow
 * goes on away from the teams, up above them and down below them. Between two groups of
 * teams it has no such way, and where a hint of the batch put it above or below something
 * it is to stay there: then it keeps its length, and a line says so. One drawn behind the
 * teams grows behind them. A note on the arrow beside its end goes with that end where the
 * arrow would grow over it.
 *
 * An arrow that the change puts beside something, or moves as one with a team, stays
 * where that puts it.
 */
import { cut, type Rect, Rectangle } from "@miragon/modeler-operations";

import { NOTE_GAP, STACK_GAP } from "./arrangement.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { TtDocument } from "./draft.js";
import { type FlowEnds, FlowSpan, type Reach, TeamSpans } from "./flow-span.js";
import { ListsByKey } from "./lists-by-key.js";
import type { PlaceRequest } from "./requests.js";
import { Scene } from "./scene.js";
import { type Direction, Sweep } from "./sweep.js";

/** where an arrow is to go: its ends, and its top */
interface Course extends FlowEnds {
  readonly y: number;
}

/** the ends of a span over no team: any other goes further */
const NOWHERE: FlowEnds = { x: Infinity, right: -Infinity };

/** what became of an arrow that was to reach over the teams: `swept` past something, or kept from it by `by` */
type Stretched =
  | { readonly ok: true; readonly swept: Direction | undefined; readonly notes: readonly string[] }
  | { readonly ok: false; readonly by: string };

/** a flow as a scene has it, and the notes on it */
class Arrow {
  readonly #scene: Scene;
  readonly #id: string;
  readonly #notes: readonly string[];
  readonly #teams: readonly Box[];
  readonly #box: Box;

  /** `notes`: the ones on it, by id; `teams`: all there are */
  constructor(scene: Scene, id: string, notes: readonly string[], teams: readonly Box[]) {
    this.#scene = scene;
    this.#id = id;
    this.#notes = notes;
    this.#teams = teams;
    this.#box = scene.box(id);
  }

  /** gives the arrow its course, past what it would cover there unless `isHeld` */
  stretch({ x, right, y }: Course, isHeld: boolean): Stretched {
    // a file may keep decimals: the difference is taken in the hundredths the format writes
    const width = Math.round((right - x) * 100) / 100;
    const start = new Box({ x, y, width, height: this.#box.height });
    const [by] = this.#covered(start);
    const direction = by === undefined || isHeld ? undefined : this.#awayFromTeams(start);
    const box = by === undefined ? start : direction && this.#swept(start, direction);
    if (box === undefined) return { ok: false, by: by! };
    this.#scene.put(this.#id, box);
    return { ok: true, swept: direction, notes: this.#carryNotes(new Box(box)) };
  }

  /** what the arrow would cover at `rect` that it does not cover now; its notes go with it, and one behind the teams may lie behind more of them */
  #covered(rect: Rect): string[] {
    const now = new Rectangle(this.#box);
    const isBehind = this.#isBehindTeams;
    return this.#scene.hits(
      rect,
      (id, kind) =>
        !(isBehind && (kind === "team" || kind === "interaction")) &&
        !this.#notes.includes(id) &&
        !now.overlaps(this.#scene.box(id)),
    );
  }

  get #isBehindTeams(): boolean {
    return this.#scene.hits(this.#box, (_, kind) => kind === "team").length > 0;
  }

  /** up from a place no team lies above, down from one no team lies below */
  #awayFromTeams(place: Box): Direction | undefined {
    if (this.#teams.every((team) => team.bottom > place.y)) return "up";
    return this.#teams.every((team) => team.y < place.bottom) ? "down" : undefined;
  }

  #swept(start: Rect, direction: Direction): Rect | undefined {
    const sweep = new Sweep((slot) => this.#covered(slot).map((id) => this.#scene.box(id)));
    return sweep.from(start, direction, STACK_GAP)?.rect;
  }

  /** its notes go up or down with it, one it grows over with that end, on down where something lies there; answers those that moved */
  #carryNotes(box: Box): string[] {
    const was = new Rectangle(this.#box);
    const grown = new Rectangle({ ...box.size, x: box.x, y: this.#box.y });
    const going = new Map<string, Box>();
    for (const id of this.#notes) {
      const note = this.#scene.box(id);
      const end = note.x < this.#box.x ? box.x - this.#box.x : box.right - this.#box.right;
      const dx = grown.overlaps(note) && !was.overlaps(note) ? end : 0;
      const dy = box.y - this.#box.y;
      if (dx !== 0 || dy !== 0) going.set(id, note.shifted(dx, dy));
    }
    const moved = [...going.keys()];
    for (const [id, place] of going) {
      // the places that those still to go have now are free by then
      const sweep = new Sweep((slot) =>
        this.#scene.hits(slot, (other) => !going.has(other)).map((other) => this.#scene.box(other)),
      );
      this.#scene.put(id, sweep.from(place, "down", NOTE_GAP)?.rect ?? place);
      going.delete(id);
    }
    return moved;
  }
}

export class FlowSpans {
  readonly #before: TeamSpans;
  /** where each arrow stood */
  readonly #was: ReadonlyMap<string, Box>;

  /** the topology before the change */
  constructor({ nodes, flows }: TtDocument) {
    this.#before = new TeamSpans(nodes);
    this.#was = new Map(flows.map((flow) => [flow.id, Box.of(flow)]));
  }

  /**
   * Gives every arrow of `doc` its course over the teams as the change left them. A line for
   * each the file has that grew, for each kept from its course, and for each note of the
   * file that went with one. `requests`: what a batch asked for; `fresh`: the ids it added.
   */
  run(
    doc: TtDocument,
    requests: readonly PlaceRequest[] = [],
    fresh: ReadonlySet<string> = new Set(),
  ): string[] {
    const scene = Scene.of(doc, new Set());
    const teams = doc.nodes.map((team) => Box.of(team));
    const spans = new TeamSpans(doc.nodes);
    const notes = new ListsByKey<string>();
    for (const { id, attachedTo } of new ById(doc.annotations))
      if (attachedTo !== undefined) notes.add(attachedTo, id);
    const { aside, held } = FlowSpans.#hinted(requests, scene);
    const lines: string[] = [];
    for (const { id } of new ById(doc.flows)) {
      const was = fresh.has(id) ? undefined : this.#was.get(id);
      const reach = was ? this.#before.reachOf(was) : "all teams";
      if (reach === undefined || aside.has(id)) continue;
      const span = spans.of(reach);
      if (span === undefined) continue;
      const [box, isHeld] = [scene.box(id), held.has(id)];
      const course = was
        ? { ...this.#grown(was, reach, span), y: box.y }
        : FlowSpans.#newCourse(box, span, isHeld);
      if (course.x === box.x && course.y === box.y && course.right === box.right) continue;
      const done = new Arrow(scene, id, notes.of(id), teams).stretch(course, isHeld);
      if (was !== undefined || !done.ok) lines.push(FlowSpans.#line(id, reach, done));
      if (!done.ok) continue;
      for (const note of done.notes)
        if (!fresh.has(note)) lines.push(`moved ${cut(note)} with ${cut(id)}`);
    }
    scene.write();
    return lines;
  }

  static #line(id: string, reach: Reach, done: Stretched): string {
    if (!done.ok)
      return `${cut(id)} does not reach over ${reach} now: ${cut(done.by)} lies in its way`;
    const further = done.swept === undefined ? "" : `, further ${done.swept} where it was free`;
    return `widened ${cut(id)} over ${reach}${further}`;
  }

  /** the arrows a hint puts beside something, or moves as one with a team, and those one puts above or below something */
  static #hinted(
    requests: readonly PlaceRequest[],
    scene: Scene,
  ): { readonly aside: ReadonlySet<string>; readonly held: ReadonlySet<string> } {
    const [aside, held] = [new Set<string>(), new Set<string>()];
    for (const request of requests) {
      if (request.kind === "connect" || request.hint === undefined) continue;
      const { side } = request.hint;
      const ids = request.kind === "add" ? [request.id] : request.ids;
      const isAside = side === "leftOf" || side === "rightOf" || !FlowSpan.areFlows(ids, scene);
      for (const id of ids) (isAside ? aside : held).add(id);
    }
    return { aside, held };
  }

  /** an arrow the file has only grows, at the end where the teams of its reach go further than they did */
  #grown(was: Box, reach: Reach, now: FlowSpan): FlowEnds {
    const before = this.#before.of(reach) ?? NOWHERE;
    return {
      x: now.x < before.x ? Math.min(was.x, now.x) : was.x,
      right: now.right > before.right ? Math.max(was.right, now.right) : was.right,
    };
  }

  /** a new arrow goes over all teams, one no hint holds as far above those that came after it as above the others */
  static #newCourse(box: Box, span: FlowSpan, isHeld: boolean): Course {
    const above = Math.round(span.top - STACK_GAP - box.height);
    return {
      x: span.x,
      right: span.x + span.width,
      y: isHeld ? box.y : Math.min(box.y, above),
    };
  }
}
