import type Canvas from "diagram-js/lib/core/Canvas";
import { isKeyboardClick } from "@miragon/modeler-diagram-js";

/** Hands the focus back to the canvas after a palette or pad entry ran (guide §5.5, §5.8). */
export class CanvasFocus {
  constructor(private readonly canvas: Canvas) {}

  /** The keyboard acts only on a focused canvas; Enter or Space keep the focus on a live entry. */
  afterEntry(event: Event): void {
    const ownerDocument = this.canvas.getContainer().ownerDocument;
    const focused = ownerDocument.activeElement;
    if (!isKeyboardClick(event) || focused === null || focused === ownerDocument.body) {
      this.canvas.focus();
    }
  }
}
