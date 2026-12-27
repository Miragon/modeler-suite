import type { FreeArea, FreeAreaInsets } from "@miragon/modeler-api";
import { CanvasFreeArea } from "@miragon/modeler-diagram-js";

/** Margins (screen px) the renderer's own palette needs, without a host's chrome around it. */
const OWN_PALETTE_INSETS: FreeAreaInsets = { top: 84, right: 56, bottom: 56, left: 56 };

/**
 * What the host's chrome leaves free of the canvas. A free area given only by its `center` names
 * no rectangle, so it keeps the room of the renderer's own palette, as no free area does.
 */
export class CmFreeArea extends CanvasFreeArea {
  constructor(freeArea: FreeArea | undefined) {
    super(freeArea, OWN_PALETTE_INSETS);
  }
}
