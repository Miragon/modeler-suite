import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

export const DIAGRAM_VIEW_TYPE = "businessModelCanvas.canvasEditor";

/** Without the `vscode` runtime, so the e2e test page runs them against the shell's stub. */
export const DIAGRAM_EDITOR_OPTIONS = {
  viewType: DIAGRAM_VIEW_TYPE,
  title: "Business Model Canvas",
  themes: businessModelCanvasNotation.themes,
} as const satisfies ModelerEditorOptions;
