import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";

await new OrcaEditorTestPage({
  documents: {
    example: eventStormingNotation.exampleText,
    empty: eventStormingNotation.newModelText("New board"),
    blank: "",
  },
  loadEditor: async () => (await import("event-storming-orca/editor")).editor,
}).start();
