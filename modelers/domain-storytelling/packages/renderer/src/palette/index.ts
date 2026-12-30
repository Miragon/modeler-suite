import type { ModuleDeclaration } from "didi";
import HandToolModule from "diagram-js/lib/features/hand-tool";
import StoryPaletteScroll from "./StoryPaletteScroll.js";
import StoryPaletteTools from "./StoryPaletteTools.js";

/** The palette's tools and icons as the suite shows them. */
export const storyPaletteModule: ModuleDeclaration = {
  __depends__: [HandToolModule],
  __init__: ["domainStoryPaletteTools", "domainStoryPaletteScroll"],
  domainStoryPaletteTools: ["type", StoryPaletteTools],
  domainStoryPaletteScroll: ["type", StoryPaletteScroll],
};
