import { OrcaEditorTestPage } from "@miragon/modeler-shell/testing/orca-stub";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

await new OrcaEditorTestPage({
  documents: {
    example: valueChainNotation.exampleText,
    empty: valueChainNotation.newModelText("New value chain"),
    blank: "",
  },
  loadEditor: async () => (await import("value-chain-orca/editor")).editor,
}).start();
