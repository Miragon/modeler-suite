import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { NEW_MAP_TEXT } from "context-maps-modeler/editor-options";

await new OrcaEditorTestPage({
  documents: {
    example: contextMapsNotation.exampleText,
    empty: NEW_MAP_TEXT,
    blank: "",
  },
  loadEditor: async () => (await import("context-maps-orca/editor")).editor,
}).start();
