import { SUBDOMAIN_TYPE_SPECS, type SubdomainType } from "@miragon/context-maps-schema-model";
import type { CmContext } from "../model/index.js";
import { FONT } from "./styles.js";
import { CANVAS_TEXT } from "./textMetrics.js";

/** The subdomain type's name in a context's header, right of its icon (context coordinates). */
export const TYPE_LABEL = { x: 28, y: 15, fontWeight: "700", letterSpacingEm: 0.03 } as const;

export const TEAM_ICON_SIZE = 14;
const TEAM_ICON_GAP = 5;
const TEAM_ROW_FROM_BOTTOM = 12;

/** The team glyph and the team's name at the bottom of a context, in context coordinates. */
export interface TeamRowLayout {
  /** The icon's left edge, where the row starts. */
  left: number;
  iconCenterX: number;
  textX: number;
  centerY: number;
  /** Where the team's name ends as the canvas draws it. */
  right: number;
}

type LaidOutContext = Pick<CmContext, "x" | "width" | "subdomainType" | "team">;

/** Where a context's parts sit, and how far what it draws reaches past its box. */
export class ContextLayout {
  readonly #context: LaidOutContext;

  constructor(context: LaidOutContext) {
    this.#context = context;
  }

  static teamRow(contextWidth: number, contextHeight: number, team: string): TeamRowLayout {
    // Centred on an estimate of the name's width, which no font load changes, so the row stays where
    // it is drawn; only its end follows the font the canvas shows.
    const estimatedTextWidth = team.length * FONT.small * 0.55;
    const left = contextWidth / 2 - (TEAM_ICON_SIZE + TEAM_ICON_GAP + estimatedTextWidth) / 2;
    const textX = left + TEAM_ICON_SIZE + TEAM_ICON_GAP;
    return {
      left,
      iconCenterX: left + TEAM_ICON_SIZE / 2,
      textX,
      centerY: contextHeight - TEAM_ROW_FROM_BOTTOM,
      right: textX + CANVAS_TEXT.width(team, FONT.small, "400"),
    };
  }

  static #typeLabelRight(type: SubdomainType): number {
    const { label } = SUBDOMAIN_TYPE_SPECS[type];
    const letterSpacing = TYPE_LABEL.letterSpacingEm * FONT.small;
    return (
      TYPE_LABEL.x +
      CANVAS_TEXT.width(label, FONT.small, TYPE_LABEL.fontWeight) +
      label.length * letterSpacing
    );
  }

  /** Wider than the box where the type's name or the team row runs past it; neither is cut. */
  drawnSpan(): { left: number; right: number } {
    const context = this.#context;
    let left = 0;
    let right = context.width;
    if (context.subdomainType && SUBDOMAIN_TYPE_SPECS[context.subdomainType]) {
      right = Math.max(right, ContextLayout.#typeLabelRight(context.subdomainType));
    }
    if (context.team) {
      const row = ContextLayout.teamRow(context.width, 0, context.team);
      left = Math.min(left, row.left);
      right = Math.max(right, row.right);
    }
    return { left: context.x + left, right: context.x + right };
  }
}
