import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

await new OrcaEditorTestPage({
  documents: {
    example: teamTopologiesNotation.exampleText,
    empty: teamTopologiesNotation.newModelText("New team topology"),
    blank: "",
  },
  loadEditor: async () => (await import("team-topologies-orca/editor")).editor,
}).start();
