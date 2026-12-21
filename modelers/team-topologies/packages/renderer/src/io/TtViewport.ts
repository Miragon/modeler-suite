/** The content's box and a fit that, unlike `fit-viewport`, keeps the strip under the palette free. */

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import { LabelPlacement } from "../draw/index.js";
import { isTtElement } from "../model/index.js";

/** Up to this container width the palette sits on its own row below the host's top chrome. */
const NARROW_LAYOUT_MAX_WIDTH = 760;

const TOP_INSET = 88;
const TOP_INSET_NARROW = 120;
const PADDING = 56;
const SIDE_PADDING_NARROW = 24;
/** Guide §5.9: a fit never zooms past 100 %, as the shell's fit does. */
const MAX_FIT_ZOOM = 1;

export interface ContentBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** What places the fitted content vertically in the viewport. */
interface ViewboxFit {
  readonly bounds: ContentBounds;
  readonly contentHeight: number;
  readonly scale: number;
  readonly viewportHeight: number;
  readonly topInset: number;
  readonly narrow: boolean;
}

export default class TtViewport {
  static $inject = ["canvas", "elementRegistry"];

  constructor(
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
  ) {}

  /** @internal The fit of `importDocument`; a host fits through its chrome, so it may change. */
  fit(): void {
    const bounds = this.contentBounds();
    if (!bounds) return;

    const rect = this.canvas.getContainer().getBoundingClientRect();
    const viewportWidth = rect.width;
    const viewportHeight = rect.height;
    if (!viewportWidth || !viewportHeight) {
      this.canvas.zoom("fit-viewport");
      return;
    }

    const narrow = viewportWidth <= NARROW_LAYOUT_MAX_WIDTH;
    const topInset = narrow ? TOP_INSET_NARROW : TOP_INSET;
    const sidePadding = narrow ? SIDE_PADDING_NARROW : PADDING;
    const contentWidth = Math.max(bounds.maxX - bounds.minX, 1);
    const contentHeight = Math.max(bounds.maxY - bounds.minY, 1);
    const scale = Math.min(
      (viewportWidth - 2 * sidePadding) / contentWidth,
      (viewportHeight - topInset - PADDING) / contentHeight,
      MAX_FIT_ZOOM,
    );
    if (!(scale > 0)) {
      this.canvas.zoom("fit-viewport");
      return;
    }
    this.canvas.viewbox({
      x: bounds.minX + contentWidth / 2 - viewportWidth / 2 / scale,
      y: this.viewboxTop({ bounds, contentHeight, scale, viewportHeight, topInset, narrow }),
      width: viewportWidth / scale,
      height: viewportHeight / scale,
    });
  }

  /**
   * A narrow canvas centres the content in the band below the palette, or the first zoom step would
   * slide it under the top chrome; a wider one keeps it at the top, clear of a legend below.
   */
  private viewboxTop({
    bounds,
    contentHeight,
    scale,
    viewportHeight,
    topInset,
    narrow,
  }: ViewboxFit): number {
    if (!narrow) return bounds.minY - topInset / scale;
    const freeHeight = viewportHeight - topInset - PADDING;
    const slack = Math.max(0, freeHeight - contentHeight * scale);
    return bounds.minY - (topInset + slack / 2) / scale;
  }

  contentBounds(): ContentBounds | undefined {
    return TtViewport.contentBoundsOf(this.elementRegistry);
  }

  /**
   * The box around every element and its label text, read from geometry and label layout rather
   * than the SVG, so zoom and scroll never change it.
   */
  static contentBoundsOf(elementRegistry: ElementRegistry): ContentBounds | undefined {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const include = (x: number, y: number, width: number, height: number) => {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + width);
      maxY = Math.max(maxY, y + height);
    };
    for (const element of elementRegistry.getAll()) {
      const shape = element as { x?: unknown; y?: unknown; width?: unknown; height?: unknown };
      if (
        typeof shape.x !== "number" ||
        typeof shape.y !== "number" ||
        typeof shape.width !== "number" ||
        typeof shape.height !== "number"
      ) {
        continue;
      }
      include(shape.x, shape.y, shape.width, shape.height);
      const text = isTtElement(element) ? new LabelPlacement(element).textBox() : undefined;
      if (text) include(shape.x + text.x, shape.y + text.y, text.width, text.height);
    }
    return Number.isFinite(minX) ? { minX, minY, maxX, maxY } : undefined;
  }
}
