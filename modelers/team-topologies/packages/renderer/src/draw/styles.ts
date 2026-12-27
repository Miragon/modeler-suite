/** The drawing's typography, accent and priorities; colours from `theme/palette.ts`. */

import { MIRAGON } from "../theme/index.js";

/** BaseRenderer default priority is 1000; 1500 wins the render.shape/connection event. */
export const TT_RENDER_PRIORITY = 1500;

export const INK = MIRAGON.schwarz;
/** Secondary canvas text (e.g. the flow-of-change label), ≥ 4.5:1 on the paper surround. */
export const INK_MUTED = MIRAGON.textLeise;
/** Structural strokes that recede (annotation bracket, association connector), ≥ 3:1. */
export const STROKE_MUTED = MIRAGON.kontur;

export const FONT = {
  /** An attribute of every `<text>`, so the exported SVG keeps it; a system sans without Geist. */
  family:
    "'Geist Variable', 'Geist', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  label: 13.5,
  small: 11,
  annotation: 12,
} as const;
