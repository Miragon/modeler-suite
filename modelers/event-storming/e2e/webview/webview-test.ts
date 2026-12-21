import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import { BOARD_EDITOR_OPTIONS } from "event-storming-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: eventStormingNotation.exampleText,
    empty: eventStormingNotation.newModelText("New board"),
    blank: "",
  },
  themes: eventStormingNotation.themes,
  editor: { options: BOARD_EDITOR_OPTIONS, path: "/checkout.storm" },
  loadWebview: async () => (await import("event-storming-modeler/webview")).webview,
}).start();
