/**
 * The layout mode `tidy` (docs/local-designiq-phase-2.md, 3.5): overlapping teams
 * apart in reading order, each the shortest way off the teams it overlaps (right,
 * down, left or up, the house gap apart: 60 beside, 54 below, 30 between
 * two lanes) that keeps every pair of its own facing, covers no other interaction and
 * runs into no team it did not overlap; where no way does, along the arrangement
 * (columns: right; lanes: down), for the final check to refuse. Then an
 * interaction moves with its teams when both moved alike, or is re-seated, and a flow
 * of change that reached over the teams reaches over them where they stand now
 * (flow-spans.ts). In lanes a team that overlaps one breaks the stack it is in, and a
 * platform serves the lanes above it again once it is off: a note says so. Where a platform
 * would no longer serve a lane it refuses; in columns, which stand on one another only where
 * they are crooked or drawn in rows, a note says that.
 */
import { cut, EngineRefusal, type Rect, type ToolWords } from "@miragon/modeler-operations";

import { LANE_GAP, type Orientation, SIDE_GAP, STACK_GAP, TeamArrangement } from "./arrangement.js";
import { OutOfBounds } from "./bounds.js";
import { Box } from "./box.js";
import type { TeamNode, TtDocument } from "./draft.js";
import { PairEnds } from "./ends.js";
import { FlowSpans } from "./flow-spans.js";
import { Followers } from "./follow.js";
import { Grouping } from "./grouping.js";
import type { LayoutResult } from "./layout.js";
import { MODELER } from "./modeler.js";
import { Parted } from "./parted.js";
import { Separation } from "./separation.js";
import { ServedLanes } from "./served-lanes.js";
import type { Direction } from "./sweep.js";

/** the ways off an overlap, the arrangement's own first: the order breaks a tie */
const WAYS: Readonly<Record<Orientation, readonly Direction[]>> = {
  columns: ["right", "down", "left", "up"],
  lanes: ["down", "right", "up", "left"],
};

/** a way off an overlap: `place` undefined where it leaves the engine's bounds */
interface Way {
  readonly direction: Direction;
  readonly place: Rect | undefined;
}

export class Tidy {
  readonly #doc: TtDocument;
  readonly #words: ToolWords;

  constructor(doc: TtDocument, words: ToolWords) {
    this.#doc = doc;
    this.#words = words;
  }

  /** moves the teams and what follows them; a line for each that moved */
  run(): LayoutResult {
    const grouping = Grouping.first(this.#doc.nodes);
    if (grouping !== undefined) throw grouping.refusal("tidy", this.#words);
    const before = new PairEnds(this.#doc);
    const was = new Map(this.#doc.nodes.map((t) => [t.id, Box.of(t)]));
    const flows = new FlowSpans(this.#doc);
    const arrangement = TeamArrangement.of(this.#doc.nodes);
    const served = new ServedLanes(this.#doc, before);
    const format = this.#separate(new Separation(this.#doc, before), arrangement);
    if (format.length === 0) return { format, notes: [] };
    format.push(...new Followers(this.#doc, before, was).run(() => false).values());
    format.push(...flows.run(this.#doc));
    const parted = Parted.in(this.#doc, before);
    if (parted !== undefined) throw this.#pairBroken(parted);
    const drawn = new ServedLanes(this.#doc, before);
    if (arrangement.orientation === "columns")
      return { format, notes: served.linesOfStacked(drawn) };
    const what = "tidy: separating the teams";
    const instead = `a person moves them apart in ${MODELER}`;
    return { format, notes: served.linesOfMore(drawn, what, instead) };
  }

  #separate(teams: Separation, arrangement: TeamArrangement): string[] {
    const format: string[] = [];
    for (const t of [...this.#doc.nodes].sort((a, b) => arrangement.compare(a, b))) {
      const under = teams.under(t);
      if (under !== undefined) {
        const { direction, place } = Tidy.#wayOff(t, under, teams, arrangement.orientation);
        if (place === undefined) throw new OutOfBounds(t.id).noRoomFor("tidy");
        t.position = { x: place.x, y: place.y };
        format.push(`moved ${cut(t.id)} ${direction}, off its overlap with ${cut(under.id)}`);
      }
      teams.settle(t);
    }
    return format;
  }

  static #wayOff(t: TeamNode, under: TeamNode, teams: Separation, orientation: Orientation): Way {
    const areLanes = [t, under].every((team) => team.type === "stream-aligned");
    const stackGap = orientation === "lanes" && areLanes ? LANE_GAP : STACK_GAP;
    const ways = WAYS[orientation].map((direction): Way => ({
      direction,
      place: teams.wayOff(
        t,
        direction,
        direction === "right" || direction === "left" ? SIDE_GAP : stackGap,
      ),
    }));
    const fits = teams.fits(t);
    const length = (place: Rect): number =>
      Math.abs(place.x - t.position.x) + Math.abs(place.y - t.position.y);
    const [shortest] = ways
      .filter((w): w is Way & { readonly place: Rect } => w.place !== undefined && fits(w.place))
      .sort((a, b) => length(a.place) - length(b.place));
    // no way keeps every pair: along the arrangement, for the final check to name the pair it parts
    return shortest ?? ways[0]!;
  }

  #pairBroken(parted: Parted): EngineRefusal {
    const { edit } = this.#words;
    const [a, b] = (parted.pair ?? []).map((id) => cut(id));
    const what = parted.pair
      ? `part ${cut(parted.first)} from ${a} and ${b}; move ${a} or ${b} with ${edit} first`
      : `${parted.connecting}; a person places it in ${MODELER}, or remove it with ${edit} first`;
    return new EngineRefusal(
      "pair-broken",
      `tidy: separating the teams would ${what}, then tidy again${parted.soWould}`,
      "model",
      { ids: parted.ids },
    );
  }
}
