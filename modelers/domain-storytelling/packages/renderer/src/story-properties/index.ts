import type { ModuleDeclaration } from "didi";
import StoryPropertiesModeling from "./StoryPropertiesModeling.js";

export { StoryPropertiesDialog } from "./StoryPropertiesDialog.js";
export type { StoryProperties } from "./story-properties.js";
export type { StoryPropertiesModeling };

/** The story's title, description and scope as an undoable change (egon-core#507). */
export const storyPropertiesModule: ModuleDeclaration = {
  __init__: ["storyPropertiesModeling"],
  storyPropertiesModeling: ["type", StoryPropertiesModeling],
};
