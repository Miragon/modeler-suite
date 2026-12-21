import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { orcaEditorHost } from "@miragon/modeler-shell/orca/webview";
import { canvasEditor } from "business-model-canvas-ide-editor";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";

export const editor = mountIdeEditor(
  orcaEditorHost({ merge: businessModelCanvasNotation.merge }),
  canvasEditor,
);
