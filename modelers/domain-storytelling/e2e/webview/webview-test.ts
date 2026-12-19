import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { DIAGRAM_EDITOR_OPTIONS } from "domain-storytelling-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: domainStorytellingNotation.exampleText,
    empty: domainStorytellingNotation.newModelText(""),
    blank: "",
    invalid: '{ "domainStory": { "businessObjects": [',
  },
  themes: domainStorytellingNotation.themes,
  editor: { options: DIAGRAM_EDITOR_OPTIONS, path: "/buying-a-cinema-ticket.egn" },
  loadWebview: async () => (await import("domain-storytelling-modeler/webview")).webview,
}).start();
