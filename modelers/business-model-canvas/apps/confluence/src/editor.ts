import "business-model-canvas-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { ConfluenceEditorFactory } from "@miragon/modeler-confluence";
import type { CollaborativeDiagram } from "@miragon/business-model-canvas-renderer";
import { canvasEditor } from "business-model-canvas-ide-editor";
import { confluenceNotation } from "./notation.js";

/** The canvas in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const createConfluenceEditor: ConfluenceEditorFactory<CollaborativeDiagram> = () => ({
  notation: confluenceNotation,
  editor: canvasEditor,
});
