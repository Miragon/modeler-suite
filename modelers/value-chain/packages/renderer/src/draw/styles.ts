import { fest, hell } from "../theme/index.js";

/**
 * Canvas colours, the light roles of the vendored tokens (guide §10.1), written as presentation
 * values, so exports look the same everywhere and stay light.
 */
export const COLORS = {
  ink: hell["--cd-ui-text"],
  fill: hell["--cd-ui-plot"],
  surround: hell["--cd-ui-grund"],
} as const;

/**
 * Set on every SVG text node, which does not inherit the container's font (guide §4). "Geist
 * Variable" is the name `@fontsource-variable/geist` registers.
 */
export const FONT = {
  family: "'Geist Variable', 'Geist', ui-sans-serif, system-ui, sans-serif",
  size: 12,
  lineHeight: 1.2,
} as const;

export const STROKE_WIDTH = 2;

export const LABEL_PADDING = 7;

/** The label halo (guide §10.1): a line past its shape stays readable over a neighbour. */
export const LABEL_HALO_WIDTH = 3;

/**
 * The colour picker (guide §10.6): "Default" stores no colour, then the palette and status colours,
 * each once. Blau-link and blau-hell are no fill colours (guide §3.1); white is a fixed fill.
 */
export const COLOR_OPTIONS: ReadonlyArray<{ label: string; color?: string }> = [
  { label: "Default" },
  { label: "Blue", color: fest["--cd-blau"] },
  { label: "Green", color: fest["--cd-gruen"] },
  { label: "Gray", color: fest["--cd-grau"] },
  { label: "Black", color: fest["--cd-schwarz"] },
  { label: "White", color: fest["--cd-weiss"] },
  { label: "Amber", color: fest["--cd-warning"] },
  { label: "Red", color: fest["--cd-danger"] },
];

/** Label colours on a fill of the shape's own (guide §10.6), whichever contrasts more. */
export const LABEL_ON_FILL = {
  dark: fest["--cd-schwarz"],
  light: fest["--cd-weiss"],
} as const;
