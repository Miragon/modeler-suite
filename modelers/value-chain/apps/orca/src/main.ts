import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { orcaEditorHost } from "@miragon/modeler-shell/orca/webview";
// The editor before the notation: it sets Zod up for the webview's CSP before any schema is built.
import { diagramEditor } from "value-chain-ide-editor";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";

export const editor = mountIdeEditor(
  orcaEditorHost({ merge: valueChainNotation.merge }),
  diagramEditor,
);
