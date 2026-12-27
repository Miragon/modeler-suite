/** The palette's glyphs, the shapes the canvas draws, as markup. */

import {
  FLOW_SPEC,
  INTERACTION_MODE_SPECS,
  TEAM_TYPE_SPECS,
  dashArray,
} from "@miragon/team-topologies-schema-model";
import type { InteractionMode, TeamType } from "@miragon/team-topologies-schema-model";
import { PREMIXED_INTERACTION_FILLS } from "../theme/index.js";
import { HIGH_CONTRAST_UNDERLAY_CLASS, Underlay, UNDERLAY_EXTRA_WIDTH } from "./underlay.js";

const PREVIEW_STROKE_WIDTH = 1.5;

type PreviewShape = (attributes: string) => string;

/** One notation preview of palette and legend as SVG markup: a shape with its fill and contour. */
class PalettePreview {
  readonly #shape: PreviewShape;
  readonly #fill: string;
  readonly #stroke: string;
  readonly #dash: string;

  constructor(shape: PreviewShape, fill: string, stroke: string, dash: string) {
    this.#shape = shape;
    this.#fill = fill;
    this.#stroke = stroke;
    this.#dash = dash;
  }

  static svg(inner: string): string {
    return `<svg class="tt-palette-svg" width="24" height="24" viewBox="0 0 26 26" aria-hidden="true">${inner}</svg>`;
  }

  static ofTeam(type: TeamType): PalettePreview {
    const s = TEAM_TYPE_SPECS[type];
    const dash = dashArray(s.strokeStyle, PREVIEW_STROKE_WIDTH);
    return new PalettePreview(PalettePreview.#teamShape(s.shape), s.fill, s.stroke, dash);
  }

  static ofInteraction(mode: InteractionMode): PalettePreview {
    const s = INTERACTION_MODE_SPECS[mode];
    const dash = dashArray(s.strokeStyle, PREVIEW_STROKE_WIDTH);
    const fill = PREMIXED_INTERACTION_FILLS[mode];
    return new PalettePreview(PalettePreview.#interactionShape(s.shape), fill, s.stroke, dash);
  }

  static #teamShape(shape: (typeof TEAM_TYPE_SPECS)[TeamType]["shape"]): PreviewShape {
    switch (shape) {
      case "octagon":
        return (attributes) =>
          `<polygon points="8,3 18,3 23,8 23,18 18,23 8,23 3,18 3,8" ${attributes}/>`;
      case "rounded-rect-vertical":
        return (attributes) => `<rect x="8" y="3" width="10" height="20" rx="4" ${attributes}/>`;
      case "rect":
        return (attributes) => `<rect x="3" y="7" width="20" height="12" rx="1.5" ${attributes}/>`;
      default:
        return (attributes) => `<rect x="3" y="8" width="20" height="10" rx="5" ${attributes}/>`;
    }
  }

  static #interactionShape(
    shape: (typeof INTERACTION_MODE_SPECS)[InteractionMode]["shape"],
  ): PreviewShape {
    switch (shape) {
      case "circle":
        return (attributes) => `<circle cx="13" cy="13" r="9" ${attributes}/>`;
      case "triangle":
        return (attributes) => `<polygon points="5,6 22,13 5,20" ${attributes}/>`;
      default:
        return (attributes) => `<polygon points="9,6 23,6 17,20 3,20" ${attributes}/>`;
    }
  }

  /** As the canvas draws it, the contour on the high-contrast underlay too (guide §10.6, #213). */
  markup(): string {
    return PalettePreview.svg(this.#outline());
  }

  #outline(): string {
    const shape = this.#shape;
    const dashed = this.#dash ? ` stroke-dasharray="${this.#dash}"` : "";
    const contour = `stroke="${this.#stroke}" stroke-width="${PREVIEW_STROKE_WIDTH}"${dashed}`;
    if (!new Underlay(this.#stroke).carriesContour(undefined)) {
      return shape(`fill="${this.#fill}" ${contour}`);
    }
    const underlayWidth = PREVIEW_STROKE_WIDTH + UNDERLAY_EXTRA_WIDTH;
    const underlay = `class="${HIGH_CONTRAST_UNDERLAY_CLASS}" fill="${this.#fill}" stroke="none" stroke-width="${underlayWidth}"${dashed}`;
    return shape(underlay) + shape(`fill="none" ${contour}`);
  }
}

export function teamIconSvg(type: TeamType): string {
  return PalettePreview.ofTeam(type).markup();
}

export function flowIconSvg(): string {
  const dash = dashArray(FLOW_SPEC.strokeStyle, 1.5);
  return PalettePreview.svg(
    `<g fill="none" stroke="${FLOW_SPEC.stroke}" stroke-width="1.5" stroke-linejoin="round"` +
      (dash ? ` stroke-dasharray="${dash}"` : "") +
      `><polygon points="3,9 16,9 16,5 23,13 16,21 16,17 3,17"/></g>`,
  );
}

export function annotationIconSvg(): string {
  return PalettePreview.svg(
    `<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">` +
      `<path d="M10 4H5v18h5"/><path d="M13 9h9M13 13h9M13 17h6"/></g>`,
  );
}

export function interactionIconSvg(mode: InteractionMode): string {
  return PalettePreview.ofInteraction(mode).markup();
}
