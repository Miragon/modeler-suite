import type { ViewFacts } from "./webview.js";

/** diagram-js rounds a zoom to three decimals. */
export const SCALE_TOLERANCE = 0.001;
/** A viewbox the modeler restores after an import lands within a pixel of the one it kept. */
const TRANSLATION_TOLERANCE_PX = 1;

export interface SelectionChange {
  /** Selected before, still drawn, no longer selected. */
  lost: string[];
  /** Selected now, not selected before. */
  gained: string[];
}

/** The webview's view at one moment: its zoom and pan, what it draws and what is selected. */
export class ViewSnapshot {
  private constructor(private readonly facts: ViewFacts) {}

  static of(facts: ViewFacts): ViewSnapshot {
    return new ViewSnapshot(facts);
  }

  same(other: ViewFacts): boolean {
    return (
      Math.abs(this.facts.scale - other.scale) <= SCALE_TOLERANCE &&
      Math.abs(this.facts.translateX - other.translateX) <= TRANSLATION_TOLERANCE_PX &&
      Math.abs(this.facts.translateY - other.translateY) <= TRANSLATION_TOLERANCE_PX
    );
  }

  /**
   * What a re-import did to the selection. An element the import took away (the undone one) is in
   * neither list: a host keeps what the new document still has, as the modelers' webviews do.
   */
  selectionChangeTo(after: ViewFacts): SelectionChange {
    const drawn = new Set(after.elements);
    const selectedBefore = new Set(this.facts.selected);
    const selectedAfter = new Set(after.selected);
    return {
      lost: this.facts.selected.filter((id) => drawn.has(id) && !selectedAfter.has(id)),
      gained: after.selected.filter((id) => !selectedBefore.has(id)),
    };
  }

  /**
   * The selection was something and none of it is drawn any more: an import that gives every
   * element a new id leaves the step nothing to follow, and would pass it whatever happens to the
   * selection.
   */
  replacedEveryId(after: ViewFacts): boolean {
    const drawn = new Set(after.elements);
    return this.facts.selected.length > 0 && this.facts.selected.every((id) => !drawn.has(id));
  }
}
