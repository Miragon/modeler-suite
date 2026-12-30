import KeyboardMoveSelectionModule from "diagram-js/lib/features/keyboard-move-selection";
import type { ModuleDeclaration } from "didi";
import StoryArrowKeys from "./StoryArrowKeys.js";

/** The arrow keys move the selection. */
export const storyKeyboardModule: ModuleDeclaration = {
  __depends__: [KeyboardMoveSelectionModule],
  keyboardMoveSelection: ["type", StoryArrowKeys],
};
