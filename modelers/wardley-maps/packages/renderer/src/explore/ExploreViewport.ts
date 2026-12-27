import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Element } from "diagram-js/lib/model/Types";
import type { WardleyShape } from "../model/index.js";

/** Screen px a revealed component keeps from the canvas edges. */
const VIEW_MARGIN = 24;
/** Screen px a revealed component keeps below the hint. */
const HINT_GAP = 8;
/** Below the palette row and an unmeasured hint: the hint's top, its height and the gap. */
const VIEW_TOP_WITHOUT_HINT = 64 + 28 + HINT_GAP;
/** Screen px a chip takes above or below its component: its height and its gap. */
const CHIP_ALLOWANCE = 24 + 4;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Keeps what explore mode revealed in view, below the palette row and the hint. */
export class ExploreViewport {
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #hint: HTMLElement;

  constructor(canvas: Canvas, elementRegistry: ElementRegistry, hint: HTMLElement) {
    this.#canvas = canvas;
    this.#elementRegistry = elementRegistry;
    this.#hint = hint;
  }

  /**
   * Scrolls the revealed components into view below the palette row and the hint, with room for
   * their chips above and below, zooming out when they do not fit, never in.
   */
  bringIntoView(shapes: readonly WardleyShape[]): void {
    const boxes = shapes.map((shape) => this.#drawnBox(shape));
    const target = ExploreViewport.#unionOf(boxes);
    const viewbox = this.#canvas.viewbox();
    const { outer, scale } = viewbox;
    const top = this.#freeTop();
    const freeWidth = outer.width - 2 * VIEW_MARGIN;
    const freeHeight = outer.height - top - VIEW_MARGIN - 2 * CHIP_ALLOWANCE;
    if (!target || !(scale > 0) || !(freeWidth > 0) || !(freeHeight > 0)) return;
    const zoom = Math.min(
      scale,
      target.width > 0 ? freeWidth / target.width : scale,
      target.height > 0 ? freeHeight / target.height : scale,
    );
    const chip = CHIP_ALLOWANCE / zoom;
    const width = outer.width / zoom;
    const height = outer.height / zoom;
    let x = zoom === scale ? viewbox.x : viewbox.x + viewbox.width / 2 - width / 2;
    let y = zoom === scale ? viewbox.y : viewbox.y + viewbox.height / 2 - height / 2;
    x += ExploreViewport.#overflow(
      target.x,
      target.x + target.width,
      x + VIEW_MARGIN / zoom,
      x + width - VIEW_MARGIN / zoom,
    );
    y += ExploreViewport.#overflow(
      target.y - chip,
      target.y + target.height + chip,
      y + top / zoom,
      y + height - VIEW_MARGIN / zoom,
    );
    if (zoom === scale && x === viewbox.x && y === viewbox.y) return;
    this.#canvas.viewbox({ x, y, width, height });
  }

  /**
   * Screen px from the canvas top that the palette row and the hint below it cover, measured where
   * the hint shows in the upper half of the canvas.
   */
  #freeTop(): number {
    if (!this.#hint.textContent) return VIEW_TOP_WITHOUT_HINT;
    const hintBox = this.#hint.getBoundingClientRect();
    const canvasBox = this.#canvas.getContainer().getBoundingClientRect();
    const hintBottom = hintBox.bottom - canvasBox.top;
    const measured = hintBox.height > 0 && hintBottom > 0 && hintBottom < canvasBox.height / 2;
    return measured ? hintBottom + HINT_GAP : VIEW_TOP_WITHOUT_HINT;
  }

  /** The shape with its name, which runs beside it. */
  #drawnBox(shape: WardleyShape): Box {
    const bounds = { x: shape.x, y: shape.y, width: shape.width, height: shape.height };
    try {
      const visual = this.#elementRegistry
        .getGraphics(shape as unknown as Element)
        ?.querySelector<SVGGraphicsElement>(".djs-visual");
      const drawn = visual?.getBBox();
      if (!drawn || (drawn.width === 0 && drawn.height === 0)) return bounds;
      return ExploreViewport.#unionOf([
        bounds,
        { x: shape.x + drawn.x, y: shape.y + drawn.y, width: drawn.width, height: drawn.height },
      ])!;
    } catch {
      return bounds;
    }
  }

  static #unionOf(boxes: readonly Box[]): Box | undefined {
    if (boxes.length === 0) return undefined;
    const left = Math.min(...boxes.map((box) => box.x));
    const top = Math.min(...boxes.map((box) => box.y));
    const right = Math.max(...boxes.map((box) => box.x + box.width));
    const bottom = Math.max(...boxes.map((box) => box.y + box.height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  /** How far the range `[start, end]` reaches out of `[lowest, highest]`, signed. */
  static #overflow(start: number, end: number, lowest: number, highest: number): number {
    if (start < lowest) return start - lowest;
    if (end > highest) return end - highest;
    return 0;
  }
}
