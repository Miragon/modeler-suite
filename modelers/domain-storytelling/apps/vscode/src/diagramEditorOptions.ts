import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";

export const DIAGRAM_VIEW_TYPE = "domainStorytelling.diagramEditor";

/** The options that need no `vscode` runtime, so the e2e page runs them on the shell's stub. */
export const DIAGRAM_EDITOR_OPTIONS = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "Domain Story",
  themes: domainStorytellingNotation.themes,
  insertExample: domainStorytellingNotation.withExampleInserted,
} as const satisfies ModelerEditorOptions;
