import type { ModuleDeclaration } from "didi";
import HandToolModule from "diagram-js/lib/features/hand-tool";
import StoryPaletteTools from "./StoryPaletteTools.js";

/** The palette's tools as the suite shows them. */
export const storyPaletteModule: ModuleDeclaration = {
  __depends__: [HandToolModule],
  __init__: ["domainStoryPaletteTools"],
  domainStoryPaletteTools: ["type", StoryPaletteTools],
};
