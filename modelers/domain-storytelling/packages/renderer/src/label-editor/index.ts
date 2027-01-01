import type { ModuleDeclaration } from "didi";
import StorySuggestions from "./StorySuggestions.js";

/** The list of names under egon-core's label editor, which scrolls where a story has many. */
export const storyLabelEditorModule: ModuleDeclaration = {
  __init__: ["domainStorySuggestions"],
  domainStorySuggestions: ["type", StorySuggestions],
};
