/**
 * One drawing of a redraw: the teams as columns or lanes, the flows above them,
 * every interaction seated again, every annotation with what it is on. In columns
 * the stream-aligned teams go from where the first one stands, the platforms in a
 * row below them, the enabling teams left, the complicated-subsystem teams right.
 * Lanes: lane-drawing.ts. A drawing in lanes has every platform serve the lanes it served; one
 * in columns ends what a platform served through a stack that stood over it, and says so.
 */
import { cut, EngineRefusal, Rectangle } from "@miragon/modeler-operations";
import { TEAM_TYPE_SPECS, type TeamType } from "@miragon/team-topologies-schema-model";

import { AreaLanes } from "./area-lanes.js";
import { AreaNotes } from "./area-notes.js";
import { NOTE_GAP, ORIGIN, SIDE_GAP, STACK_GAP, TeamArrangement } from "./arrangement.js";
import { BOUND, OutOfBounds } from "./bounds.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { TeamNode, TextAnnotation, TtDocument } from "./draft.js";
import type { PairEnds } from "./ends.js";
import { FlowSpan } from "./flow-span.js";
import { Followers } from "./follow.js";
import { LaneDrawing } from "./lane-drawing.js";
import { LaneGrid } from "./lane-grid.js";
import type { LayoutResult } from "./layout.js";
import { LevelLanes } from "./level-lanes.js";
import { MODELER } from "./modeler.js";
import { Parted } from "./parted.js";
import { PlatformRow } from "./platform-row.js";
import type { ServedColumns } from "./served-columns.js";
import { ServedLanes } from "./served-lanes.js";
import { Sheet } from "./sheet.js";
import { StreamOrder } from "./stream-order.js";

/** what a refusal offers instead */
const KEEPS = "tidy keeps the drawing instead";

export class Drawing {
  readonly #doc: TtDocument;
  readonly #before: PairEnds;
  readonly #served: ServedColumns | undefined;
  readonly #arrangement: TeamArrangement;
  readonly #was: ReadonlyMap<string, Box>;
  readonly #sheet: Sheet;

  /** `served`: the columns the drawing widens a platform for, undefined where every team keeps its size */
  constructor(doc: TtDocument, before: PairEnds, served?: ServedColumns) {
    this.#doc = doc;
    this.#before = before;
    this.#served = served;
    this.#arrangement = TeamArrangement.of(doc.nodes);
    this.#was = new Map([...doc.nodes, ...doc.flows].map((e) => [e.id, Box.of(e)]));
    this.#sheet = new Sheet(this.#was);
  }

  /** moves every element to its place in the drawing; the lines for the report */
  run(): LayoutResult {
    const areLanes = this.#arrangement.orientation === "lanes";
    const served = new ServedLanes(this.#doc, this.#before);
    const stood = areLanes ? new LevelLanes(this.#doc.nodes) : undefined;
    const areas = stood && new AreaNotes(this.#doc, stood);
    this.#drawFlows(areLanes ? this.#drawLanes(served) : this.#drawColumns());
    const followed = [
      ...new Followers(this.#doc, this.#before, this.#was, stood).run(() => true).values(),
    ];
    const beside = areas?.draw(this.#doc, new AreaLanes(areas.areas), true);
    const cleared = this.#clearNotes(new Set(areas?.areas.keys()));
    const parted = Parted.in(this.#doc, this.#before);
    if (parted !== undefined) throw this.#severalStacks(served) ?? this.#pairBroken(parted);
    const drawn = new ServedLanes(this.#doc, this.#before);
    if (areLanes) served.refuseOthers(drawn, "redraw", KEEPS);
    const notes = beside === undefined ? served.linesOfLess(drawn) : [...beside.besides];
    const others = [...(beside?.lines.values() ?? []), ...cleared];
    return { format: [...this.#sheet.lines, ...followed, ...others], notes };
  }

  /**
   * The teams on the lane grid; the box the flows go above. The guide has them above the
   * first lane, a little over a team beside it that reaches higher; they may lie as far
   * above that team as above a lane, so flows that stand in between stay.
   */
  #drawLanes(served: ServedLanes): Box {
    const drawing = new LaneDrawing(this.#doc, this.#before, this.#arrangement, served);
    const lanes = drawing.draw(this.#sheet);
    this.#moveTeams();
    const teams = Box.around(this.#doc.nodes.map((t) => Box.of(t)))!;
    const lowest = LaneGrid.topUnderFlows(lanes, teams);
    const stands = Math.max(...this.#doc.flows.map((f) => Box.of(f).bottom)) + STACK_GAP;
    return new Box({ ...teams, y: stands >= teams.y && stands <= lowest ? stands : lowest });
  }

  /** the teams as columns; the box the flows go above: around all of them */
  #drawColumns(): Box {
    const streams = this.#drawStreams();
    const band = new Box(
      Box.around(streams.map((t) => this.#sheet.at(t.id))) ?? {
        ...ORIGIN,
        ...TEAM_TYPE_SPECS["stream-aligned"].defaultSize,
      },
    );
    const corner = { x: Math.round(band.x), y: Math.round(band.bottom + STACK_GAP) };
    new PlatformRow(this.#sheet, streams, this.#served).draw(this.#ofType("platform"), corner);
    this.#drawEnabling(band);
    this.#drawSubsystems(band);
    this.#moveTeams();
    return Box.around(this.#doc.nodes.map((t) => Box.of(t))) ?? band;
  }

  /** the stream-aligned teams, drawn in the order it answers them */
  #drawStreams(): TeamNode[] {
    const { gap } = this.#arrangement;
    const order = new StreamOrder(this.#doc, this.#before, this.#arrangement);
    const streams = this.#ofType("stream-aligned").sort((a, b) => order.compare(a, b));
    const first = Box.around(streams.map((t) => Box.of(t)));
    const start = first ? { x: Math.round(first.x), y: Math.round(first.y) } : ORIGIN;
    const { y } = start;
    let { x } = start;
    for (const [k, t] of streams.entries()) {
      const box = new Box({ x, y, ...t.size });
      if (!new Rectangle(box).within(BOUND)) throw new OutOfBounds(t.id).noRoomFor("redraw");
      x = Math.round(box.right + gap);
      this.#sheet.draw(t.id, box, `as column ${k + 1}`);
    }
    return streams;
  }

  /** left of the stream-aligned teams `band` is around */
  #drawEnabling(band: Box): void {
    let { x } = band;
    for (const t of this.#topDown("enabling")) {
      const start = {
        x: Math.round(x - SIDE_GAP - t.size.width),
        y: Drawing.#middle(band, t),
        ...t.size,
      };
      const box = this.#sheet.free(t.id, start, "left", SIDE_GAP);
      this.#sheet.draw(t.id, box, "left of the stream-aligned teams");
      ({ x } = box);
    }
  }

  #drawSubsystems(band: Box): void {
    let { right } = band;
    for (const t of this.#topDown("complicated-subsystem")) {
      const start = { x: Math.round(right + SIDE_GAP), y: Drawing.#middle(band, t), ...t.size };
      const box = this.#sheet.free(t.id, start, "right", SIDE_GAP);
      this.#sheet.draw(t.id, box, "right of the stream-aligned teams");
      ({ right } = box);
    }
  }

  /** the teams where the sheet has them, one it resized at its new size */
  #moveTeams(): void {
    for (const t of this.#doc.nodes) {
      const { position, size } = this.#sheet.at(t.id);
      t.position = position;
      t.size = size;
    }
  }

  /** the flows above the teams, each exactly from the leftmost to the rightmost edge, the lowest first */
  #drawFlows(teams: Box): void {
    let { y } = teams;
    const span = FlowSpan.over(this.#doc.nodes);
    for (const f of [...this.#doc.flows].sort(
      (a, b) => b.position.y - a.position.y || ById.compare(a, b),
    )) {
      const width = span?.width ?? f.size.width;
      const start = {
        x: Math.round(teams.x),
        y: Math.round(y - STACK_GAP - f.size.height),
        width,
        height: f.size.height,
      };
      const box = this.#sheet.free(f.id, start, "up", STACK_GAP);
      this.#sheet.draw(f.id, box, "above the teams");
      f.position = box.position;
      if (width !== f.size.width) {
        this.#sheet.say(
          width > f.size.width
            ? `widened ${cut(f.id)} over all teams`
            : `resized ${cut(f.id)} to the width of all teams`,
        );
        f.size = { width, height: f.size.height };
      }
      ({ y } = box);
    }
  }

  /** every annotation but the `areas` off what it would cover; one with no free slot below it stays: it covers no team's place in the drawing */
  #clearNotes(areas: ReadonlySet<string>): string[] {
    const lines: string[] = [];
    for (const i of this.#doc.interactions) this.#sheet.take(i.id, Box.of(i));
    const isArea = ({ id }: TextAnnotation): boolean => areas.has(id);
    for (const n of this.#doc.annotations.filter(isArea)) this.#sheet.take(n.id, Box.of(n));
    for (const n of new ById(this.#doc.annotations.filter((note) => !isArea(note)))) {
      const box = Box.of(n);
      const [under] = this.#sheet.covered(box);
      const slot = under === undefined ? undefined : this.#sheet.slot(box, "down", NOTE_GAP);
      if (under !== undefined && slot !== undefined) {
        n.position = { x: slot.x, y: slot.y };
        lines.push(`moved ${cut(n.id)} down, off its overlap with ${cut(under)}`);
      }
      this.#sheet.take(n.id, Box.of(n));
    }
    return lines;
  }

  #ofType(type: TeamType): TeamNode[] {
    return this.#doc.nodes.filter((t) => t.type === type);
  }

  #topDown(type: TeamType): TeamNode[] {
    return this.#ofType(type).sort(
      (a, b) => a.position.y - b.position.y || a.position.x - b.position.x || ById.compare(a, b),
    );
  }

  /** the y at which a team stands centred beside `band` */
  static #middle(band: Box, { size }: TeamNode): number {
    return Math.round(band.y + band.height / 2 - size.height / 2);
  }

  /** where lanes stand over more than one platform, each its own: no drawing of one stack seats both */
  #severalStacks(served: ServedLanes): EngineRefusal | undefined {
    const platforms = served.twoStacks();
    if (this.#arrangement.orientation !== "lanes" || platforms === undefined) return undefined;
    const [a, b] = platforms.map((id) => cut(id));
    return new EngineRefusal(
      "pair-broken",
      `redraw draws one stack of lanes, and this diagram has several, one over ${a} and one over ${b}; ${KEEPS}`,
      "model",
      { ids: [a!, b!] },
    );
  }

  #pairBroken(parted: Parted): EngineRefusal {
    const { first, pair, connecting, soWould, ids } = parted;
    const what = pair
      ? `redraw cannot seat ${cut(first)} on ${cut(pair[0])} and ${cut(pair[1])} in the ${this.#arrangement.orientation} it draws`
      : `redraw would ${connecting}; a person places it in ${MODELER}`;
    return new EngineRefusal("pair-broken", `${what}${soWould}; ${KEEPS}`, "model", { ids });
  }
}
