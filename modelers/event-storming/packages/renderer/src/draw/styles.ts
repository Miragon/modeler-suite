/** Central rendering constants (geometry, colors, typography) — Miragon corporate identity. */

import { MIRAGON } from "../theme/index.js";
import type { StickyKind } from "../model/index.js";
import { plainNoteText } from "./note-markdown.js";

export interface StickyStyle {
  /** Default label for a freshly created sticky. */
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly fill: string;
  readonly stroke: string;
}

/**
 * The sticky look per kind (Brandolini's colour grammar): default label, fixed size, fill and
 * border, for the renderer, the factory, the palette and the colour picker. Aggregate, policy and
 * external system share the large block; actors are small. Each border is the fill's hue, dark
 * enough for 3:1 on the canvas ground, which the light fills barely differ from.
 */
// The sticky colours are notation, not palette colours (guide §10.6), and theme.sync checks them.
// brand-lint-disable
export const STICKY_STYLES: Record<StickyKind, StickyStyle> = {
  event: { label: "Domain Event", width: 130, height: 90, fill: "#FFB84D", stroke: "#CA7E16" },
  command: { label: "Command", width: 130, height: 90, fill: "#7EC8F0", stroke: "#2F98D1" },
  actor: { label: "Actor", width: 100, height: 65, fill: "#FFF9B1", stroke: "#9E911E" },
  aggregate: { label: "Aggregate", width: 180, height: 110, fill: "#FFE066", stroke: "#AB8C1C" },
  policy: { label: "Policy", width: 180, height: 110, fill: "#C9A0DC", stroke: "#A97CC4" },
  readmodel: { label: "Read Model", width: 130, height: 90, fill: "#A8D08D", stroke: "#6A9D4A" },
  external: {
    label: "External System",
    width: 180,
    height: 110,
    fill: "#F4A6C0",
    stroke: "#D96C95",
  },
  hotspot: { label: "Hotspot", width: 130, height: 90, fill: "#E85D75", stroke: "#C43B55" },
} as const;

/** Free-text note: grows with its text (see `NoteBox.metrics`) unless resized by hand, neutral grey. */
export const NOTE_STYLE = { label: "Note", fill: "#ECECEC", stroke: MIRAGON.kontur } as const;
// brand-lint-enable

/** A blank append sticky: paper with a dashed `kontur` border, which keeps 3:1 (guide §3.6). */
export const PROVISIONAL_STICKY = {
  fill: MIRAGON.weiss,
  stroke: MIRAGON.kontur,
  dash: "6 4",
} as const;

/** Soft drop shadow that makes stickies read as paper, in the ink of the design system's shadows. */
export const STICKY_SHADOW = { color: MIRAGON.schwarz, opacity: 0.2, dy: 5, blur: 5 } as const;

/** Smallest hand-resized note box — keeps a shrunken note grabbable and its handles apart. */
export const NOTE_MIN_RESIZE = { width: 60, height: 40 } as const;

/** Corner radius shared by all stickies (and the palette previews) — 0: paper has sharp corners. */
export const STICKY_RADIUS = 0;
/** Inner text padding of a sticky (px, each side). */
export const STICKY_PADDING = 8;

export const STICKY_LINE_HEIGHT = 17;
/** Estimated character width at the 13px label size — good enough for wrapping/box sizing. */
export const STICKY_CHAR_WIDTH = 7.5;
/** Hanging indent (px) of note bullet lines — '•' rows and their wrapped continuations. */
export const NOTE_BULLET_INDENT = 12;
/** A new note has the aggregate's block size; notes only grow beyond it, unless resized by hand. */
const NOTE_DEFAULT_SIZE = {
  width: STICKY_STYLES.aggregate.width,
  height: STICKY_STYLES.aggregate.height,
} as const;

/** The box of a note: as large as its text, or the size a user gave it. */
export class NoteBox {
  readonly #label: string;

  constructor(label: string) {
    this.#label = label;
  }

  /**
   * The box of a note's text, never below `NOTE_DEFAULT_SIZE`, padded as the renderer clips
   * (`STICKY_PADDING`), so no line is cut. Measured on `plainNoteText`: markdown markers are not
   * drawn, so they do not widen the box.
   */
  metrics(): { lines: string[]; width: number; height: number } {
    const plain = plainNoteText(this.#label);
    const lines = (plain && plain.length ? plain : "note").split("\n");
    const maxLen = Math.max(1, ...lines.map((l) => l.length));
    return {
      lines,
      width: Math.max(
        NOTE_DEFAULT_SIZE.width,
        Math.round(maxLen * STICKY_CHAR_WIDTH) + STICKY_PADDING * 2,
      ),
      height: Math.max(
        NOTE_DEFAULT_SIZE.height,
        lines.length * STICKY_LINE_HEIGHT + STICKY_PADDING * 2,
      ),
    };
  }

  /**
   * A note box is manual when it differs from `metrics()`. The exporter, a relabel and a paste
   * share this one rule; if they differed, a board would change on a plain reload.
   */
  isManual(box: { width: number; height: number }): boolean {
    const metrics = this.metrics();
    return box.width !== metrics.width || box.height !== metrics.height;
  }
}

/**
 * The canvas colours apart from the sticky fills (`STICKY_STYLES`); the keys are public. The
 * values are referenced from `MIRAGON`, not spread, so the literal types reach the `.d.ts`.
 */
export const COLORS = {
  paper: MIRAGON.grau,
  ink: MIRAGON.schwarz,
  inkSoft: MIRAGON.textLeise,
  surface: MIRAGON.weiss,
  stroke: MIRAGON.schwarz,
  /** The single connection style: an arrowed line in `kontur`, as edges are (guide §10.1). */
  arrow: MIRAGON.kontur,
  accent: MIRAGON.blau,
  accentSoft: "rgba(51,93,229,0.12)",
  /**
   * #1D1D1D reaches 4.5:1 on all eight fills; a fill the user picks gets black or white text
   * (`StickyFill.textColor`).
   */
  stickyText: MIRAGON.schwarz,
} as const;

/**
 * The default stroke of drawings. A literal, never a `var()`: SVG attributes travel into exports,
 * which resolve no CSS variables (guide §10.2).
 */
export const DRAWING_INK = MIRAGON.schwarz;

export const FONT = {
  /**
   * Set on every SVG text element, so an export carries it too. The library does not ship Geist:
   * a consumer self-hosts it (`@fontsource-variable/geist`, which registers 'Geist Variable'),
   * 'Geist' matches an installed one, and the rest is the fallback of a standalone export.
   */
  family:
    "'Geist Variable', 'Geist', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif",
  label: 13,
} as const;
