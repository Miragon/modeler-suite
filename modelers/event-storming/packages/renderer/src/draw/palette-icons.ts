import { NOTE_STYLE, STICKY_STYLES } from "./styles.js";
import { STICKY_KINDS } from "../model/index.js";

/** The palette's icons: coloured squares for the stickies, Lucide outlines for the tools. */
export class PaletteIcon {
  readonly #fill: string;
  readonly #stroke: string;

  constructor(colours: { readonly fill: string; readonly stroke: string }) {
    this.#fill = colours.fill;
    this.#stroke = colours.stroke;
  }

  static #wrap(inner: string): string {
    return `<svg width="24" height="24" viewBox="0 0 24 24" class="event-storming-palette-svg">${inner}</svg>`;
  }

  stickySquare(tilt = 0): string {
    return PaletteIcon.#wrap(
      `<rect x="4" y="5" width="16" height="14" fill="${this.#fill}" stroke="${this.#stroke}" stroke-width="1.5"${
        tilt ? ` transform="rotate(${tilt} 12 12)"` : ""
      }/>`,
    );
  }

  // Lucide (lucide-static 1.59.0, ISC) in `currentColor`, so the chrome decides the colour.
  static toolIcon(inner: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" class="event-storming-palette-svg">${inner}</svg>`;
  }

  /** Small colored square for the change-type popup menu entries. */
  kindSquare(): string {
    return `<svg width="14" height="14" viewBox="0 0 14 14" class="event-storming-palette-svg"><rect x="1" y="1" width="12" height="12" fill="${this.#fill}" stroke="${this.#stroke}" stroke-width="1"/></svg>`;
  }
}

const LUCIDE_SQUARE_DASHED_MOUSE_POINTER =
  '<path d="M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z"/>' +
  '<path d="M5 3a2 2 0 0 0-2 2"/>' +
  '<path d="M19 3a2 2 0 0 1 2 2"/>' +
  '<path d="M5 21a2 2 0 0 1-2-2"/>' +
  '<path d="M9 3h1"/>' +
  '<path d="M9 21h2"/>' +
  '<path d="M14 3h1"/>' +
  '<path d="M3 9v1"/>' +
  '<path d="M21 9v2"/>' +
  '<path d="M3 14v1"/>';

// Lucide's spline with a straight segment between its end points (the shell's line-segment): the
// curve read as a telephone receiver at 20px.
const LINE_SEGMENT =
  '<circle cx="19" cy="5" r="2"/>' +
  '<circle cx="5" cy="19" r="2"/>' +
  '<path d="M6.5 17.5 17.5 6.5"/>';

// One coloured square per sticky kind; the hotspot's preview carries the canvas tilt.
export const PALETTE_ICONS: Readonly<Record<string, string>> = {
  draw: PaletteIcon.toolIcon(LINE_SEGMENT),
  lasso: PaletteIcon.toolIcon(LUCIDE_SQUARE_DASHED_MOUSE_POINTER),
  note: new PaletteIcon(NOTE_STYLE).stickySquare(),
  ...Object.fromEntries(
    STICKY_KINDS.map((kind) => {
      return [kind, new PaletteIcon(STICKY_STYLES[kind]).stickySquare(kind === "hotspot" ? -6 : 0)];
    }),
  ),
};
