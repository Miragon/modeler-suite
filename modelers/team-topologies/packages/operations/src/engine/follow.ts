/**
 * What follows the teams and flows a layout mode moved: their interactions, then the
 * annotations on any of them, one that stands past the end of a flow with that end. In a
 * drawing of lanes also one past the right or the lower edge of a team that got another
 * size, and one on nothing with the lane it stands level with (level-lanes.ts).
 */
import { cut, type Point, type Rect } from "@miragon/modeler-operations";

import { Box, type Shift } from "./box.js";
import { ById } from "./by-id.js";
import type { InteractionShape, TtDocument } from "./draft.js";
import type { Pair, PairEnds } from "./ends.js";
import { LaneGrid } from "./lane-grid.js";
import type { LevelLanes } from "./level-lanes.js";
import { StandingTeams } from "./standing-teams.js";

const STILL: Shift = { dx: 0, dy: 0 };

export class Followers {
  readonly #doc: TtDocument;
  readonly #before: Pick<PairEnds, "byId">;
  readonly #teams: StandingTeams;
  /** where each element was, those that the mode moved itself among them */
  readonly #was: ReadonlyMap<string, Rect>;
  /** how far each element moved, by its id: the teams and flows, then the interactions as they follow */
  readonly #shifts = new Map<string, Shift>();
  readonly #lanes: LevelLanes | undefined;
  /** the flows, and in lanes the teams, of another size than before: what each was, and how far its far edges went from the others */
  readonly #resized = new Map<string, { readonly was: Box; readonly by: Shift }>();
  /** a line for each that moved, by its id */
  readonly #lines = new Map<string, string>();

  /**
   * Made once the teams and flows of `doc` stand where they stay; `was`: their boxes before
   * the mode; `lanes`: the lanes as they stood then, where it draws them on a grid.
   */
  constructor(
    doc: TtDocument,
    before: Pick<PairEnds, "byId">,
    was: ReadonlyMap<string, Rect>,
    lanes?: LevelLanes,
  ) {
    this.#doc = doc;
    this.#lanes = lanes;
    this.#was = was;
    this.#before = before;
    this.#teams = new StandingTeams(doc.nodes);
    for (const { id, position } of [...doc.nodes, ...doc.flows]) {
      const old = was.get(id);
      if (old !== undefined) this.#shift(id, Box.shift(old, position));
    }
    for (const { id, size } of lanes === undefined ? doc.flows : [...doc.flows, ...doc.nodes]) {
      const old = was.get(id);
      if (old === undefined) continue;
      const by = {
        dx: Box.hundredths(size.width - old.width),
        dy: Box.hundredths(size.height - old.height),
      };
      if (by.dx !== 0 || by.dy !== 0) this.#resized.set(id, { was: new Box(old), by });
    }
  }

  /**
   * Moves what follows; a line for each that moved, by its id. An interaction is re-seated on
   * its pair where its teams moved apart, or wherever it can be when `isReseated`;
   * one whose teams moved alike that is not re-seated moves with them; any other
   * stays, for the mode's final check to refuse.
   */
  run(isReseated: (interaction: string) => boolean): Map<string, string> {
    for (const i of new ById(this.#doc.interactions)) {
      const was = this.#was.get(i.id) ?? i.position;
      const line = this.#interaction(i, isReseated(i.id));
      if (line !== undefined) this.#lines.set(i.id, line);
      this.#shift(i.id, Box.shift(was, i.position));
    }
    for (const n of new ById(this.#doc.annotations)) {
      // one that went with the lanes already may stand where one of them stood
      const stood = { ...n, position: this.#was.get(n.id) ?? n.position };
      const on = n.attachedTo ?? this.#lanes?.levelWith(stood);
      const by = on === undefined ? undefined : this.#shiftOn(on, n.position);
      if (on === undefined || by === undefined) continue;
      n.position = Box.of(n).movedBy(by).position;
      this.#lines.set(n.id, `moved ${cut(n.id)} with ${cut(on)}`);
    }
    return this.#lines;
  }

  /** the line of one that went elsewhere; one that the mode moved itself goes to its seat only when it is to be re-seated */
  #interaction(i: InteractionShape, isReseated: boolean): string | undefined {
    const { between: pair, arrangement } = this.#before.byId.get(i.id) ?? {};
    if (pair === undefined) return undefined;
    const [a, b] = pair.map((id) => this.#shifts.get(id) ?? STILL) as [Shift, Shift];
    const isAlike = a.dx === b.dx && a.dy === b.dy;
    // two that both got lower share another middle, though they went alike
    const areLower = pair.every((id) => (this.#resized.get(id)?.by.dy ?? 0) !== 0);
    const was = this.#was.get(i.id);
    const isMoved = was !== undefined && (was.x !== i.position.x || was.y !== i.position.y);
    if (isReseated || areLower || (!isAlike && !isMoved)) {
      const isLower = this.#lanes !== undefined && arrangement === "stacked" && this.#fit(i, pair);
      const seated = this.#teams.reseat(i, pair, arrangement);
      if (seated.ok && isLower)
        return `resized ${cut(i.id)} to the gap between ${cut(pair[0])} and ${cut(pair[1])}`;
      if (seated.ok) return seated.line;
    }
    if (!isAlike || isMoved || (a.dx === 0 && a.dy === 0)) return undefined;
    i.position = Box.of(i).movedBy(a).position;
    return `moved ${cut(i.id)} with ${cut(pair[0])} and ${cut(pair[1])}`;
  }

  /** whether one that was made as high as the gap between two rows gets lower, as they stand closer now */
  #fit(i: InteractionShape, [upper, lower]: Pair): boolean {
    const [over, under] = [this.#was.get(upper), this.#was.get(lower)];
    if (over === undefined || under === undefined) return false;
    const was = Box.hundredths(under.y - new Box(over).bottom);
    const gap = Box.hundredths(this.#teams.box(lower).y - this.#teams.box(upper).bottom);
    const { width, height } = i.size;
    const own = LaneGrid.heightOver(gap, i.mode);
    if (own >= height || !LaneGrid.isStretched(height, was)) return false;
    i.size = { width, height: own };
    return true;
  }

  /** how far an annotation at a point goes with what it is on; undefined where it stays */
  #shiftOn(id: string, { x, y }: Point): Shift | undefined {
    const shift = this.#shifts.get(id);
    const resized = this.#resized.get(id);
    if (resized === undefined) return shift;
    const { was, by } = resized;
    const dx = Box.hundredths((shift?.dx ?? 0) + (x < was.right ? 0 : by.dx));
    const dy = Box.hundredths((shift?.dy ?? 0) + (y < was.bottom ? 0 : by.dy));
    return dx === 0 && dy === 0 ? undefined : { dx, dy };
  }

  #shift(id: string, by: Shift): void {
    if (by.dx !== 0 || by.dy !== 0) this.#shifts.set(id, by);
  }
}
