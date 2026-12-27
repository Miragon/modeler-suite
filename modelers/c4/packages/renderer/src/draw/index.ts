import type { ModuleDeclaration } from "didi";
import C4HitProvider from "./C4HitProvider.js";
import C4Layers from "./C4Layers.js";
import C4Renderer from "./C4Renderer.js";
import FontRelayout from "./FontRelayout.js";
import RelationshipLabels from "./RelationshipLabels.js";
import SceneLookup from "./SceneLookup.js";

/**
 * The drawing (SPEC 6): `c4Renderer` for element shapes, boundaries and relationships,
 * `c4RelationshipLabels` for the layer of their labels above every line, `c4Layers` for the group
 * frames and the title block, `c4HitProvider` for hit areas, `c4FontRelayout` for the relayout
 * once Geist arrived. Each reads the current scene from `c4Scene` when it draws.
 */
export const drawModule: ModuleDeclaration = {
  __init__: ["c4Renderer", "c4Layers", "c4HitProvider", "c4FontRelayout"],
  c4SceneLookup: ["type", SceneLookup],
  c4RelationshipLabels: ["type", RelationshipLabels],
  c4Renderer: ["type", C4Renderer],
  c4Layers: ["type", C4Layers],
  c4HitProvider: ["type", C4HitProvider],
  c4FontRelayout: ["type", FontRelayout],
};

export { LABELS_LAYER } from "./RelationshipLabels.js";
export { default as FontRelayout, TEXT_RELAYOUT_EVENT, fontsReady } from "./FontRelayout.js";
export { default as SceneLookup } from "./SceneLookup.js";
export { FRAMES_LAYER, FRAMES_LAYER_INDEX } from "./C4Layers.js";
export { DRILL_CLASS, DrillBadgeLayout } from "./drillBadge.js";
export { DrawSignature } from "./signature.js";
export {
  PREVIEW_SIZE,
  boundaryPreviewSvg,
  groupPreviewSvg,
  relationshipPreviewSvg,
  shapePreviewSvg,
} from "./preview.js";
export { ShapeGeometry } from "./shapes.js";
export { COLORS, FONT, ROLE_LIGHT, SELF_SET_TEXT } from "./styles.js";
export { ICONS } from "./icons.js";
export { LUCIDE_STROKE_WIDTH, LucideIcon } from "./lucide.js";
export { TextLayout } from "./elementTextLayout.js";
export { TextMetrics, type TextFont } from "./textMetrics.js";
export { ELEMENT_FONTS, RELATIONSHIP_FONTS, TITLE_BLOCK, TITLE_FONTS } from "./typography.js";
export type { TextBand, TextBands } from "./textTypes.js";
export { TextWrap } from "./wrap.js";
export { PadIcon } from "./padIcons.js";
export type { PadIconName } from "./padIcons.js";
export {} from "./shapes.js";
export { Svg } from "./svg.js";
export { TRIANGLE_ALERT_NODES, CHEVRON_RIGHT_NODES, INFO_NODES } from "./lucide.js";
export { FEEDBACK_CLASS } from "./drawItems.js";
export { ELEMENT_GAPS, RELATIONSHIP_LABEL, BOUNDARY_CAPTION, LabelReach } from "./typography.js";
export type { Markup } from "./markup.js";
export { TextEstimate } from "./estimate.js";
