import { LucideSvg } from "@miragon/modeler-diagram-js";
import { LUCIDE } from "./lucide.js";
import { COLORS } from "./styles.js";

class IconFrame {
  constructor(
    private readonly size: number,
    private readonly paint: string,
  ) {}

  around(content: string, viewBox = "0 0 24 24"): string {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.size}" height="${this.size}" ` +
      `viewBox="${viewBox}" ${this.paint} aria-hidden="true" focusable="false">${content}</svg>`
    );
  }
}

/** The context pad's notation glyphs, which Lucide lacks, at the chrome size like Lucide's. */
const GLYPH = new IconFrame(
  LucideSvg.CHROME.size,
  `fill="none" stroke="currentColor" stroke-width="${LucideSvg.CHROME.strokeWidth}" ` +
    `stroke-linecap="round" stroke-linejoin="round"`,
);

/** The palette's previews of the shapes it creates, as the canvas draws them (guide §5.5). */
const PREVIEW = new IconFrame(
  24,
  `fill="${COLORS.fill}" stroke="${COLORS.ink}" stroke-width="1.5" stroke-linecap="round" ` +
    `stroke-linejoin="round"`,
);

const CHEVRON = "M3 7 h12 l6 5 -6 5 H3 l4.5 -5 Z";

export const ICONS = {
  handTool: LucideSvg.PALETTE_TOOL.of(LUCIDE.hand),
  lassoTool: LucideSvg.PALETTE_TOOL.of(LUCIDE["square-dashed-mouse-pointer"]),
  spaceTool: LucideSvg.PALETTE_TOOL.of(LUCIDE["unfold-horizontal"]),
  globalConnect: LucideSvg.PALETTE_TOOL.of(LUCIDE.workflow),
  createStep: PREVIEW.around(`<path d="${CHEVRON}"/>`),
  createOrgUnit: PREVIEW.around('<ellipse cx="12" cy="12" rx="9.5" ry="6.5"/>'),
  appendStep: GLYPH.around(
    '<path d="M2.5 12 h4.5 m-2 -2 2 2 -2 2" stroke-dasharray="2.6 2"/>' +
      '<path d="M9 7 h8 l4 5 -4 5 H9 l3 -5 Z"/>',
  ),
  appendSubStep: GLYPH.around(
    '<path d="M7 3 v8.5 h2.5" />' +
      '<path d="M11 7 h7.5 l3 4.5 -3 4.5 H11 l2.5 -4.5 Z" transform="translate(-1.5 0.5)"/>',
    "0 0 22 22",
  ),
  connectSequence: GLYPH.around(
    '<path d="M4 19 L17.5 5.5" stroke-dasharray="3 2.6"/><path d="M13 5 h5.5 v5.5" />',
  ),
  connectHierarchy: GLYPH.around('<path d="M6 4 v14 h11.5 m-3.5 -3.5 3.5 3.5 -3.5 3.5"/>'),
  appendOrgUnit: GLYPH.around('<path d="M12 3.5 v5"/><ellipse cx="12" cy="15" rx="8.5" ry="5.5"/>'),
  toggleType: LucideSvg.CHROME.of(LUCIDE["arrow-left-right"]),
  align: LucideSvg.CHROME.of(LUCIDE["align-start-vertical"]),
  color: LucideSvg.CHROME.of(LUCIDE.palette),
  trash: LucideSvg.CHROME.of(LUCIDE.trash),
} as const;
