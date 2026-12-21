import { COLORS } from "../draw/index.js";

const SVG_OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="16" viewBox="0 0 24 16" aria-hidden="true" focusable="false">';

const NOTE_PREVIEW =
  `${SVG_OPEN}<path d="M1 6a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v3l-6 6H4a3 3 0 0 1-3-3z" fill="${COLORS.plot}" stroke="${COLORS.outline}" stroke-width="1"/>` +
  `<path d="M23 9h-6v6z" fill="${COLORS.line}" stroke="${COLORS.outline}" stroke-width="1" stroke-linejoin="round"/></svg>`;

/**
 * The legend's one row, the folded corner of a sticky with notes: a tape means what a team says.
 */
export function renderLegend(body: HTMLElement): void {
  const owner = body.ownerDocument;
  const row = owner.createElement("div");
  row.className = "cd-shell-legend-row";
  const preview = owner.createElement("span");
  preview.className = "cd-shell-legend-preview";
  preview.innerHTML = NOTE_PREVIEW;
  const label = owner.createElement("span");
  label.textContent = "Has notes";
  row.append(preview, label);
  body.replaceChildren(row);
}
