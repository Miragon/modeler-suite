import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";
import { DIAGRAM_EDITOR_OPTIONS } from "team-topologies-modeler/editor-options";

await new VsCodeWebviewTestPage({
  documents: {
    example: teamTopologiesNotation.exampleText,
    empty: teamTopologiesNotation.newModelText("New team topology"),
    blank: "",
  },
  themes: teamTopologiesNotation.themes,
  editor: {
    options: {
      ...DIAGRAM_EDITOR_OPTIONS,
      // The pill counts the notation's findings, as the extension's diagnostics do; the Problems
      // view itself is VS Code's.
      diagnostics: {
        refresh: (document) => {
          const findings = teamTopologiesNotation.findings(document.getText());
          return {
            count: findings.length,
            errors: findings.filter((finding) => finding.severity === "error").length,
          };
        },
      },
    },
    path: "/online-shop.tt",
  },
  loadWebview: async () => (await import("team-topologies-modeler/webview")).webview,
}).start();
