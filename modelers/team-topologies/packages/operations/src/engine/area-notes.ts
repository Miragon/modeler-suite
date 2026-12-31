/**
 * The notes that name an area of the lanes, as the drawing guide has it: on nothing, as high as
 * the lanes of the area and right of all teams. After a batch and a redraw each goes from the
 * top of its first lane to the bottom of its last one (area-lanes.ts). Where a team needs its
 * place it goes right at the same height, with those that share its left edge, and back once
 * the teams end further left again: so none stands below the platform or on another one.
 */
import { cut, idList, Rectangle } from "@miragon/modeler-operations";

import type { AreaLanes } from "./area-lanes.js";
import { NOTE_MARGIN, TOUCH } from "./arrangement.js";
import { BOUND } from "./bounds.js";
import { Box } from "./box.js";
import { BoxIndex } from "./box-index.js";
import { ById } from "./by-id.js";
import type { TeamNode, TextAnnotation, TtDocument } from "./draft.js";
import type { LevelLanes } from "./level-lanes.js";
import { ListsByKey } from "./lists-by-key.js";
import { NAMED } from "./named.js";

/** the elements that stand somewhere */
type Standing = Pick<TtDocument, "nodes" | "annotations">;

/** the place of a note, and the first lane of its area */
interface Placed {
  readonly box: Box;
  readonly lane: string;
}

/** what became of the notes: a line for each that is another now, by its id, and what is to know besides */
interface AreaLines {
  readonly lines: ReadonlyMap<string, string>;
  readonly besides: readonly string[];
}

export class AreaNotes {
  /** the lanes of each area, by its note */
  readonly areas: ReadonlyMap<string, readonly string[]>;
  readonly #was: ReadonlyMap<string, Box>;
  /** where the teams ended on the right */
  readonly #right: number;

  /** of the drawing as it was */
  constructor({ nodes, annotations }: Standing, levels: LevelLanes) {
    const free = annotations.filter((note) => note.attachedTo === undefined);
    const areas = free.map((note) => [note.id, levels.areaOf(note)] as const);
    this.areas = new Map(areas.filter(([, lanes]) => lanes.length > 0));
    const all = this.areas.size === 0 ? [] : [...nodes, ...annotations];
    this.#was = new Map(all.map((e) => [e.id, Box.of(e)]));
    this.#right = AreaNotes.#rightOf(nodes);
  }

  /** draws the notes beside the lanes as those stand now; `isExact`: without what a person's hand was off, which a batch keeps */
  draw(doc: Standing, lanes: AreaLanes, isExact = false): AreaLines {
    const isOne = (n: TextAnnotation): boolean =>
      this.areas.has(n.id) && n.attachedTo === undefined;
    const notes = [...new ById(doc.annotations.filter(isOne))];
    const besides: string[] = [];
    if (notes.length === 0) return { lines: new Map(), besides };
    const drawn = AreaNotes.#lanesOf(doc.nodes);
    const spans = lanes.spans(drawn);
    const places = new Map<string, Placed>();
    for (const { id } of notes) {
      const span = spans.get(id);
      if (span === undefined) {
        besides.push(`${cut(id)} names an area without lanes now`);
        continue;
      }
      const rows = Box.around(span.lanes.map((lane) => drawn.get(lane)!))!;
      places.set(id, { box: this.#beside(id, rows, isExact), lane: span.lanes[0]! });
      if (span.strangers.length > 0) {
        const strangers = idList(span.strangers, NAMED, "and");
        besides.push(`${cut(id)} also stands beside ${strangers}, which its area did not have`);
      }
    }
    const placed = new BoxIndex<string>();
    for (const team of doc.nodes) placed.add(Box.of(team), team.id);
    const over = this.#putAside(places, placed, AreaNotes.#rightOf(doc.nodes), isExact);
    for (const { id } of notes) if (!places.has(id)) placed.add(this.#was.get(id)!, id);
    return { lines: this.#write(notes, places, over, placed), besides };
  }

  /** gives the notes their boxes, the upper ones first, each right of what is `placed` where it would lie on that; a line for each that is another now */
  #write(
    notes: readonly TextAnnotation[],
    places: ReadonlyMap<string, Placed>,
    over: ReadonlyMap<string, string>,
    placed: BoxIndex<string>,
  ): ReadonlyMap<string, string> {
    const lines = new Map<string, string>();
    const drawn = notes.flatMap((note) => {
      const place = places.get(note.id);
      return place === undefined ? [] : [{ note, ...place }];
    });
    for (const { note, box: start, lane } of drawn.sort((a, b) => a.box.y - b.box.y)) {
      const { id } = note;
      let box = start;
      let other: string | undefined;
      for (;;) {
        const [first] = this.#newOver(placed, id, box);
        const next = first && new Box({ ...box, x: Box.hundredths(first.right + NOTE_MARGIN) });
        if (next === undefined || !new Rectangle(next).within(BOUND)) break;
        other ??= first!.id;
        box = next;
      }
      placed.add(box, id);
      note.position = box.position;
      note.size = box.size;
      const line = this.#lineOf(id, { box, lane }, other ?? over.get(id));
      if (line !== undefined) lines.set(id, line);
    }
    return lines;
  }

  /** what became of a note, undefined where nothing did; `over`: what it got out of the way of */
  #lineOf(id: string, { box, lane }: Placed, over: string | undefined): string | undefined {
    const was = this.#was.get(id)!;
    if (was.is(box)) return undefined;
    const way = box.x > was.x ? "right" : "left";
    const why = over === undefined ? "with the end of the teams" : `out of the way of ${cut(over)}`;
    if (box.height !== was.height)
      return `resized ${cut(id)} to the lanes of its area${box.x === was.x ? "" : `, ${way} ${why}`}`;
    if (box.x !== was.x) return `moved ${cut(id)} ${way}, ${why}`;
    return `moved ${cut(id)} with ${cut(lane)}`;
  }

  /** the lanes, top to bottom */
  static #lanesOf(nodes: readonly TeamNode[]): ReadonlyMap<string, Box> {
    const lanes = [...new ById(nodes.filter((t) => t.type === "stream-aligned"))];
    const boxes = lanes.map((t) => [t.id, Box.of(t)] as const);
    return new Map(boxes.sort(([, a], [, b]) => a.y - b.y));
  }

  static #rightOf(nodes: readonly TeamNode[]): number {
    return Box.around(nodes.map((t) => Box.of(t)))?.right ?? 0;
  }

  /** a note as high as `rows`, but for what it was off its lanes, where that is kept */
  #beside(id: string, rows: Box, isExact: boolean): Box {
    const was = this.#was.get(id)!;
    const stood = Box.around(this.areas.get(id)!.map((lane) => this.#was.get(lane)!))!;
    const y = Box.hundredths(isExact ? rows.y : was.y + rows.y - stood.y);
    const height = Box.hundredths(isExact ? rows.height : was.height + rows.height - stood.height);
    return new Box({ x: was.x, y, width: was.width, height });
  }

  /** the notes of one left edge beside the teams, which end at `right`, where one of them is in the way there or they ended with the teams; what each gets out of the way of */
  #putAside(
    places: Map<string, Placed>,
    teams: BoxIndex<string>,
    right: number,
    isExact: boolean,
  ): ReadonlyMap<string, string> {
    const edges = new ListsByKey<string>();
    for (const [id, { box }] of places) edges.add(String(Box.hundredths(box.x)), id);
    const over = new Map<string, string>();
    for (const [, ids] of edges.all) {
      const { x } = places.get(ids[0]!)!.box;
      const margin = Box.hundredths(x - this.#right);
      const isAtEnd = Math.abs(margin - NOTE_MARGIN) <= TOUCH;
      const end = Box.hundredths(right + (isAtEnd && !isExact ? margin : NOTE_MARGIN));
      for (const id of ids) {
        const [team] = this.#newOver(teams, id, places.get(id)!.box);
        if (team !== undefined) over.set(id, team.id);
      }
      const isInTheWay = ids.some((id) => over.has(id));
      if (!isInTheWay && !(isAtEnd && (isExact || Box.hundredths(x - end) > TOUCH))) continue;
      for (const id of ids) {
        const { box: was, lane } = places.get(id)!;
        const box = new Box({ ...was, x: end });
        if (new Rectangle(box).within(BOUND)) places.set(id, { box, lane });
      }
    }
    return over;
  }

  /** what a note would lie on that it did not lie on before */
  #newOver(
    index: BoxIndex<string>,
    id: string,
    box: Box,
  ): { readonly id: string; readonly right: number }[] {
    const was = this.#was.get(id)!;
    return index.all(box).flatMap(({ value, rect }) => {
      const stood = this.#was.get(value);
      const isOld = stood !== undefined && was.overlaps(stood);
      return isOld ? [] : [{ id: value, right: new Box(rect).right }];
    });
  }
}
