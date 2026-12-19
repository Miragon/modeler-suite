import type { ModuleDeclaration } from "didi";
import RulesModule from "diagram-js/lib/features/rules";
import StoryReadOnly from "./StoryReadOnly.js";

/** The canvas edit lock as the service `domainStoryReadOnly`. */
export const storyReadOnlyModule: ModuleDeclaration = {
  __depends__: [RulesModule],
  __init__: ["domainStoryReadOnly"],
  domainStoryReadOnly: ["type", StoryReadOnly],
};

export {
  default as StoryReadOnly,
  READ_ONLY_CHANGED_EVENT,
  type StoryReadOnlyOptions,
} from "./StoryReadOnly.js";
