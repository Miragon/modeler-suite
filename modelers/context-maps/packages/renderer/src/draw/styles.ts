import { MIRAGON } from "../theme/index.js";

/** Above BaseRenderer's 1000. */
export const TT_RENDER_PRIORITY = 1500;

export const INK = MIRAGON.schwarz;
/** Secondary text (the team caption): at least 4.5:1 on white, grau and every subdomain fill. */
export const INK_SOFT = MIRAGON.textLeise;

export const FONT = {
  /** An attribute on every <text>, not CSS, so an exported SVG carries it. */
  family:
    "'Geist Variable', 'Geist', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  label: 13.5,
  small: 11,
} as const;

/** Where a context's name starts, below the type header, whatever the box size. */
export const CONTEXT_NAME_TOP = 36;

export const CONTEXT_TEAM_RESERVE = 18;

export const PAPER = MIRAGON.weiss;

/**
 * Box colours for contexts without a subdomain classification (canvas + icons): the element fill
 * of guide §10.1 and a contour that keeps 3:1 against the canvas around it.
 */
export const NEUTRAL_FILL = MIRAGON.weiss;
export const NEUTRAL_STROKE = MIRAGON.kontur;
