import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { MAP_EDITOR_OPTIONS } from "wardley-mapping-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: wardleyNotation.exampleText,
    empty: wardleyNotation.newModelText("New map"),
    blank: "",
  },
  themes: wardleyNotation.themes,
  editor: { options: MAP_EDITOR_OPTIONS, path: "/tea-shop.wmap" },
  loadWebview: async () => (await import("wardley-mapping-modeler/webview")).webview,
}).start();
