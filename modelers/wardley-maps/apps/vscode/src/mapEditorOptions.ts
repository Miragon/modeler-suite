import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

export const MAP_VIEW_TYPE = "wardley.mapEditor";

/**
 * The map editor's options that need no `vscode` runtime, so the e2e test page runs the same
 * document plumbing against the shell's VS Code stub.
 */
export const MAP_EDITOR_OPTIONS = Object.freeze({
  viewType: MAP_VIEW_TYPE,
  title: "Wardley Map",
  themes: wardleyNotation.themes,
  presence: { cursors: true },
  insertExample: wardleyNotation.withExampleInserted,
}) satisfies ModelerEditorOptions;
