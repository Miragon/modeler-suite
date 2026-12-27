import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

export const DIAGRAM_VIEW_TYPE = "valueChain.diagramEditor";

/** The options that need no `vscode` runtime, so the e2e page runs them on the shell's stub. */
export const DIAGRAM_EDITOR_OPTIONS = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "Value Chain Diagram",
  themes: valueChainNotation.themes,
  presence: { cursors: true },
  insertExample: valueChainNotation.withExampleInserted,
} as const satisfies ModelerEditorOptions;
