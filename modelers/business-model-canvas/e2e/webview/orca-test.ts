import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import {
  NEW_CANVAS_TITLE,
  businessModelCanvasNotation,
} from "@miragon/business-model-canvas-dsl/notation";

await new OrcaEditorTestPage({
  documents: {
    example: businessModelCanvasNotation.exampleText,
    empty: businessModelCanvasNotation.newModelText(NEW_CANVAS_TITLE),
    blank: "",
  },
  loadEditor: async () => (await import("business-model-canvas-orca/editor")).editor,
}).start();
