/**
 * The layout mode `redraw` (docs/local-designiq-phase-2.md, 3.5): the detected
 * arrangement drawn again (drawing.ts), columns with every team at its size, lanes on
 * the grid of the drawing guide (lane-drawing.ts). Where the drawing of columns would part a
 * pair and a platform serves a column (an x-as-a-service), it is drawn once more with
 * those platforms first in their row and each widened to seat the columns it serves and
 * would not reach at its width (E19 (a), platform-row.ts). A drawing that seats every pair
 * at once is never drawn again, so it stays as it was.
 */
import { isEngineRefusal, type ToolWords } from "@miragon/modeler-operations";

import { TeamArrangement } from "./arrangement.js";
import type { TtDocument } from "./draft.js";
import { Drawing } from "./drawing.js";
import { PairEnds } from "./ends.js";
import { Grouping } from "./grouping.js";
import type { LayoutResult } from "./layout.js";
import { ServedColumns } from "./served-columns.js";

export class Redraw {
  readonly #doc: TtDocument;
  readonly #words: ToolWords;

  constructor(doc: TtDocument, words: ToolWords) {
    this.#doc = doc;
    this.#words = words;
  }

  /** draws the topology; a line for each element that moved and each platform it widened */
  run(): LayoutResult {
    const grouping = Grouping.first(this.#doc.nodes);
    if (grouping !== undefined) throw grouping.refusal("redraw", this.#words);
    return this.#draw(new PairEnds(this.#doc));
  }

  #draw(before: PairEnds): LayoutResult {
    const restore = this.#snapshot();
    try {
      return new Drawing(this.#doc, before).run();
    } catch (e) {
      if (!isEngineRefusal(e) || e.code !== "pair-broken") throw e;
      restore();
      const served = new ServedColumns(this.#doc, before);
      if (TeamArrangement.of(this.#doc.nodes).orientation !== "columns" || served.isEmpty) throw e;
      return new Drawing(this.#doc, before, served).run();
    }
  }

  /** brings every element back to where it stands now: by reference, since no mode changes a position or size in place */
  #snapshot(): () => void {
    const { nodes, interactions, flows, annotations } = this.#doc;
    const kept = [...nodes, ...interactions, ...flows, ...annotations].map((element) => {
      const { position, size } = element;
      return { element, position, size };
    });
    return () => {
      for (const { element, position, size } of kept) {
        element.position = position;
        element.size = size;
      }
    };
  }
}
