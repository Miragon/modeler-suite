import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * What the notation's contrast checks share: the guide's minimums, the canvas ground and surfaces
 * of the design system's vendored token file, and the official strokes that are exempt. Data only:
 * each test measures with the renderer's `Colour`, which this folder does not import.
 */

/** The design system's vendored token file, read as data: the canvas ground and its surfaces. */
const vendoredTokens = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../src/theme/cd-tokens.generated.json"),
    "utf8",
  ),
) as {
  readonly hell: Readonly<Record<string, string>>;
  readonly hochkontrast: { readonly hell: Readonly<Record<string, string>> };
};

export const TEXT_CONTRAST = 4.5;
export const NON_TEXT_CONTRAST = 3;

export const CANVAS_GROUND = vendoredTokens.hell["--cd-ui-grund"]!;
/** What `cd-c-unterleger-hoch` draws under `data-cd-kontrast="hoch"` in light mode. */
export const HIGH_CONTRAST_UNDERLAY = vendoredTokens.hochkontrast.hell["--cd-ui-kontur"]!;
/** The glass of palette and legend, opaque under high contrast (guide §5.3, §10.6). */
export const PREVIEW_SURFACE = vendoredTokens.hell["--cd-ui-flaeche-hoch"]!;

/**
 * The official Team-Shape-Templates strokes below 3:1 on the canvas ground. They stay as they are
 * for fidelity to the templates, an accepted exception (decided 2026-10-24 in #94) that the design
 * guide records for foreign notation in §10.6 since release 1.22.0. Their colours are
 * pinned too, so recolouring one of them fails like any new stroke below 3:1. Under high contrast
 * each lies on an underlay (#213, guide 1.27.0).
 */
export const OFFICIAL_STROKES_BELOW_NON_TEXT_CONTRAST: Readonly<Record<string, string>> = {
  "stream-aligned": "#FFD966",
  enabling: "#D09CB7",
  "complicated-subsystem": "#E88814",
  platform: "#6D9EEB",
  "x-as-a-service": "#999696",
  facilitating: "#78996B",
};
