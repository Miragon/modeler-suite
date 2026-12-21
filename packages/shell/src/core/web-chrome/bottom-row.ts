import { SHELL } from "../sizes.js";

/**
 * Height of one line of the web app's legal line: 13px text on a 20px line (guide §5.10). Where a
 * narrow container cannot hold it in one line, it wraps (40 for two lines) and everything stacked
 * above it rises by as much: the pill, the legend, the raised zoom panel and the fit's bottom.
 */
export const LEGAL_LINE_HEIGHT = 20;

/** A measured legal line's height in whole lines, at least one: what the stack above it stands on. */
export function legalLineHeight(measured: number | undefined): number {
  if (measured === undefined || !Number.isFinite(measured) || measured <= 0)
    return LEGAL_LINE_HEIGHT;
  return Math.max(1, Math.round(measured / LEGAL_LINE_HEIGHT)) * LEGAL_LINE_HEIGHT;
}

export interface BottomRowInput {
  containerWidth: number;
  /** Measured right edge of the legal line relative to the shell root; absent while it is not shown. */
  legalRight?: number | undefined;
  /** Measured width of the zoom panel (173 with a 56px readout); absent while it is not shown. */
  zoomWidth?: number | undefined;
}

/**
 * Web app, bottom row: true when the zoom panel at `right: 12px` would keep less than
 * `SHELL.gap` (8px) to the legal line at `left: 12px`. The zoom panel then stands above the legal
 * line at `bottom: 40px` (12 + 20 + 8; a wrapped line lifts it further), like the pill
 * (`data-zoom-row="raised"` on the root), and the fit keeps 92px at the bottom (`FitLayout.zoomRaised`).
 * Guide §5.10 states this rule since design system 1.15.0 (Miragon/corporate-identity#37).
 * False when either of the two is not shown.
 */
export function zoomRowRaised(input: BottomRowInput): boolean {
  const { containerWidth, legalRight, zoomWidth } = input;
  if (legalRight === undefined || zoomWidth === undefined) return false;
  const zoomLeft = containerWidth - SHELL.edge - zoomWidth;
  return legalRight + SHELL.gap > zoomLeft;
}

/** A part of the bottom area, as distances from the container's edges. */
export interface WatermarkObstacle {
  left: number;
  right: number;
  /** Distance of its lower edge from the container's bottom. */
  bottom: number;
  /** Distance of its upper edge from the container's bottom. */
  top: number;
}

export interface WatermarkPlaceInput {
  containerWidth: number;
  markWidth: number;
  markHeight: number;
  obstacles: readonly WatermarkObstacle[];
}

/** Where the watermark stands: its horizontal centre and its distance from the bottom. */
export interface WatermarkPlace {
  centerX: number;
  bottom: number;
}

/**
 * Where the watermark stands, so nothing of the bottom stack (pill, legal line, legend, zoom panel)
 * comes within `SHELL.gap` of it: centred in the bottom row where that is free; else beside the
 * part that is in its way (left of it first, then right), level with it, as in a narrow container
 * left of the zoom panel; else centred above the stack.
 */
export function watermarkPlace(input: WatermarkPlaceInput): WatermarkPlace {
  const { containerWidth, markWidth, markHeight, obstacles } = input;
  const { edge, gap } = SHELL;
  const fits = (centerX: number, bottom: number): boolean => {
    const left = centerX - markWidth / 2;
    const right = centerX + markWidth / 2;
    if (left < edge || right > containerWidth - edge || bottom < edge) return false;
    return !obstacles.some(
      (obstacle) =>
        obstacle.left < right + gap &&
        obstacle.right + gap > left &&
        obstacle.bottom < bottom + markHeight + gap &&
        obstacle.top + gap > bottom,
    );
  };
  const centre = containerWidth / 2;
  if (fits(centre, edge)) return { centerX: centre, bottom: edge };
  for (const obstacle of obstacles) {
    const level = Math.max(
      edge,
      obstacle.bottom + (obstacle.top - obstacle.bottom - markHeight) / 2,
    );
    const left = obstacle.left - gap - markWidth / 2;
    const right = obstacle.right + gap + markWidth / 2;
    for (const centerX of [left, right])
      if (fits(centerX, level)) return { centerX, bottom: level };
  }
  let bottom: number = edge;
  for (let pass = 0; pass <= obstacles.length; pass++) {
    const blocking = obstacles.find(
      (obstacle) =>
        obstacle.left < centre + markWidth / 2 + gap &&
        obstacle.right + gap > centre - markWidth / 2 &&
        obstacle.bottom < bottom + markHeight + gap &&
        obstacle.top + gap > bottom,
    );
    if (!blocking) break;
    bottom = blocking.top + gap;
  }
  return { centerX: centre, bottom };
}
