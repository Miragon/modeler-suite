import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { orcaEditorHost } from "@miragon/modeler-shell/orca/webview";
import { createDiagramEditor } from "team-topologies-ide-editor";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

export const editor = mountIdeEditor(
  orcaEditorHost({ merge: teamTopologiesNotation.merge }),
  createDiagramEditor(),
);
