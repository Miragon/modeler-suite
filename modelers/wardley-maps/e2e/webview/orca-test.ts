import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

await new OrcaEditorTestPage({
  documents: {
    example: wardleyNotation.exampleText,
    empty: wardleyNotation.newModelText("New map"),
    blank: "",
  },
  loadEditor: async () => (await import("wardley-maps-orca/editor")).editor,
}).start();
