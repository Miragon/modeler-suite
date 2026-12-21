import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import {
  MAP_EDITOR_OPTIONS,
  NEW_MAP_TEXT,
  problemCounts,
} from "context-maps-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: contextMapsNotation.exampleText,
    empty: NEW_MAP_TEXT,
    blank: "",
  },
  themes: contextMapsNotation.themes,
  editor: {
    options: {
      ...MAP_EDITOR_OPTIONS,
      // The pill counts the extension's problems; the Problems view itself is VS Code's.
      diagnostics: {
        refresh: (document) => problemCounts(contextMapsNotation.findings(document.getText())),
      },
    },
    path: "/conference.cm",
  },
  loadWebview: async () => (await import("context-maps-modeler/webview")).webview,
}).start();
