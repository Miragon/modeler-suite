import type { ModuleDeclaration } from "didi";
import HandToolModule from "diagram-js/lib/features/hand-tool";
import StoryKeyboardCreate from "./StoryKeyboardCreate.js";
import StoryPaletteTools from "./StoryPaletteTools.js";

/** The palette's tools as the suite shows them, and creation from the keyboard. */
export const storyPaletteModule: ModuleDeclaration = {
  __depends__: [HandToolModule],
  __init__: ["domainStoryPaletteTools", "domainStoryKeyboardCreate"],
  domainStoryPaletteTools: ["type", StoryPaletteTools],
  domainStoryKeyboardCreate: ["type", StoryKeyboardCreate],
};
