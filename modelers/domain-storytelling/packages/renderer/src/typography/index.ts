import type { ModuleDeclaration } from "didi";
import CentredActivityLabels from "./CentredActivityLabels.js";
import StoryFontRedraw from "./StoryFontRedraw.js";
import { STORY_TEXT_STYLE } from "./story-text-style.js";

/**
 * The story's labels in Geist, on the canvas, in the label editor and in the exports, which
 * egon-core draws in sessions of their own. egon-core's collaborative clients take no
 * `textRenderer` option yet (egon-core#501), so its configuration comes in as a service.
 */
export const storyTypographyModule: ModuleDeclaration = {
  __init__: ["domainStoryCentredActivityLabels", "domainStoryFontRedraw"],
  "config.textRenderer": ["value", STORY_TEXT_STYLE],
  domainStoryCentredActivityLabels: ["type", CentredActivityLabels],
  domainStoryFontRedraw: ["type", StoryFontRedraw],
};
