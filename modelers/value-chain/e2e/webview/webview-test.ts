import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { DIAGRAM_EDITOR_OPTIONS } from "value-chain-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: valueChainNotation.exampleText,
    empty: valueChainNotation.newModelText("New value chain"),
    blank: "",
    invalid: '{ "schemaVersion": 1, "meta": ',
  },
  themes: valueChainNotation.themes,
  editor: { options: DIAGRAM_EDITOR_OPTIONS, path: "/porter.vc.json" },
  loadWebview: async () => (await import("value-chain-modeler/webview")).webview,
}).start();
