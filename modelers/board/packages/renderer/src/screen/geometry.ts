/**
 * How the board reads the screen: an element's client rectangle and a mouse event's client point.
 * Plain DOM calls. designIQ's measuring bench swapped in the functions it captured before one of
 * its strategies patched the prototypes (src/board-spike/native-geometry.ts); no bench of this
 * port does, so the two are fixed.
 */
interface ScreenGeometry {
  rect(target: Element): DOMRect;
  clientPoint(event: MouseEvent): { x: number; y: number };
}

const geometry: ScreenGeometry = {
  rect: (target) => target.getBoundingClientRect(),
  clientPoint: (event) => ({ x: event.clientX, y: event.clientY }),
};

/**
 * The screen as the board reads it.
 */
class BoardScreen {
  constructor(private readonly geometry: ScreenGeometry) {}

  rect(target: Element): DOMRect {
    return this.geometry.rect(target);
  }

  clientPoint(event: MouseEvent): { x: number; y: number } {
    return this.geometry.clientPoint(event);
  }
}

export const boardScreen = new BoardScreen(geometry);
