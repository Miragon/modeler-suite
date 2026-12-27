/**
 * Miragon's design tokens, the one source of every colour of the renderer's chrome. They mirror the
 * vendored token files of the `miragon-brand:modeler-tool-design` skill (design system 1.27.0):
 * re-copy those, never fork a hex value; `test/theme.sync.test.ts` fails on drift. The values stay
 * literal, since SVG exports need literal colours and the literal types reach the public `COLORS`.
 * The renderer draws light only (guide §13.3).
 */

/** Raw Miragon brand ramp — exact `cd-tokens.generated.json` values (`fest`). */
export const MIRAGON = {
  /** Primary: surfaces, buttons, links, backgrounds. */
  blau: "#335DE5",
  /** Deeper blue for links / accent text on white (WCAG AA, ~5.5:1). */
  blauLink: "#2B50D4",
  /** Lightened blue for links / accents on dark surfaces. */
  blauHell: "#6B8AFF",
  /** Accent: key visual, highlights, one emphasised word. Bright — a fill, never text on white. */
  gruen: "#00E676",
  /** Calm neutral surface (warm off-white). */
  grau: "#F9F7F7",
  /** Text on light, monochrome logo. Not pure black. */
  schwarz: "#1D1D1D",
  weiss: "#FFFFFF",
  /** Fixed light neutral for lines and borders on a light stage. */
  linie: "#E6E2E2",
  /** Structural strokes on the canvas: edges and dependencies (guide §10.1), 3.19:1 on `grau`. */
  kontur: "#8F8A8A",
  /** Secondary text, e.g. axis and edge annotations (guide §10.1), 5.29:1 on `grau`. */
  textLeise: "#6B6666",
  /**
   * Status layer (guide §3.3): the brand colours plus amber and red. Fills, borders, icons and
   * dots; as text on white only `danger` and `info` reach AA.
   */
  success: "#00E676",
  warning: "#FFB000",
  danger: "#CD1839",
  info: "#335DE5",
  /** Signature brand gradient — hero, large surfaces, brand moments. Use verbatim. */
  gradientBrand: "linear-gradient(120deg, #335DE5 30%, #00E676)",
} as const;

/**
 * Chrome spacing in px from the token files' `shell` group (guide §5.2, §5.9): `rand` keeps a popup
 * off the container edge, `luecke` parts it from what opened it, `einpassenSeite` is a fit's side
 * margin. Scripts read them here, never typing their own numbers (guide §13.2).
 */
export const CHROME_SPACING = {
  /** `--cd-shell-rand` */
  rand: 12,
  /** `--cd-shell-luecke` */
  luecke: 8,
  /** `--cd-shell-einpassen-seite` */
  einpassenSeite: 24,
} as const;
