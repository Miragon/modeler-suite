import {
  BusinessModelCanvas,
  type CanvasDocument,
  type CanvasLayout,
} from "@miragon/business-model-canvas-schema-model";

/**
 * The layout of each document the canvas held, laid out once: documents are never changed in
 * place, so one layout per document object holds.
 */
export default class CanvasLayouts {
  readonly #layouts = new WeakMap<CanvasDocument, CanvasLayout>();

  of(document: CanvasDocument): CanvasLayout {
    let layout = this.#layouts.get(document);
    if (!layout) {
      layout = BusinessModelCanvas.of(document).layout();
      this.#layouts.set(document, layout);
    }
    return layout;
  }
}
