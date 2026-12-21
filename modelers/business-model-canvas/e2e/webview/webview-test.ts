import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";
import { DIAGRAM_EDITOR_OPTIONS } from "business-model-canvas-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: businessModelCanvasNotation.exampleText,
    empty: businessModelCanvasNotation.newModelText(NEW_CANVAS_TITLE),
    blank: "",
  },
  themes: businessModelCanvasNotation.themes,
  editor: { options: DIAGRAM_EDITOR_OPTIONS, path: "/miragon.bmc" },
  loadWebview: async () => (await import("business-model-canvas-modeler/webview")).webview,
}).start();
