import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { CanvasDocument } from "@miragon/business-model-canvas-schema-model";
import { ROOT_ID, type RootBusinessObject } from "./root.js";

export const NO_DOCUMENT: CanvasDocument = Object.freeze({
  header: [],
  notes: [],
  blocks: [],
  extras: [],
}) as CanvasDocument;

/**
 * The document the canvas root carries.
 */
export class RootDocument {
  constructor(private readonly elementRegistry: ElementRegistry) {}

  /** Read without canvas.getRootElement(), which would create an implicit root before an import. */
  read(): CanvasDocument | undefined {
    const root = this.elementRegistry.get(ROOT_ID) as
      { businessObject?: RootBusinessObject } | undefined;
    return root?.businessObject?.document;
  }
}
