import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

export const BOARD_VIEW_TYPE = "eventStorming.boardEditor";

/**
 * The board editor's options that need no `vscode` runtime, so the e2e test page runs the same
 * document plumbing against the shell's VS Code stub.
 */
export const BOARD_EDITOR_OPTIONS = {
  viewType: BOARD_VIEW_TYPE,
  title: "Event Storming Board",
  themes: eventStormingNotation.themes,
  presence: { cursors: true },
  insertExample: eventStormingNotation.withExampleInserted,
} as const satisfies ModelerEditorOptions;
