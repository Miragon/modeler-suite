import { ContextPadPlacement } from "@miragon/modeler-diagram-js";
import type { ModuleDeclaration } from "didi";
import ContextPadModule from "diagram-js/lib/features/context-pad";
import StoryContextPadScroll from "./StoryContextPadScroll.js";
import StoryContextPadWording from "./StoryContextPadWording.js";

/**
 * The context pad's entries in the words of the suite, kept inside the free area of
 * `config.contextPadPlacement`, with a scroll of its own once the story has many icons.
 */
export const storyContextPadModule: ModuleDeclaration = {
  __depends__: [ContextPadModule],
  __init__: [
    "domainStoryContextPadWording",
    "domainStoryContextPadScroll",
    "domainStoryContextPadPlacement",
  ],
  domainStoryContextPadWording: ["type", StoryContextPadWording],
  domainStoryContextPadScroll: ["type", StoryContextPadScroll],
  domainStoryContextPadPlacement: ["type", ContextPadPlacement],
};
