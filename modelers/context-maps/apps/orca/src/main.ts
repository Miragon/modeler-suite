// The editor first: it sets Zod up for the webview's CSP before the notation builds its schemas.
import { createContextMapEditor } from "context-maps-ide-editor";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { orcaEditorHost } from "@miragon/modeler-shell/orca/webview";

export const editor = mountIdeEditor(
  orcaEditorHost({ merge: contextMapsNotation.merge }),
  createContextMapEditor(),
);
