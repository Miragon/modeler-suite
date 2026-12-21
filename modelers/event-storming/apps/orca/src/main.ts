import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
// The editor before the notation: it sets Zod up for the webview's CSP before any schema is built.
import { boardEditor } from "event-storming-ide-editor";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { orcaEditorHost } from "@miragon/modeler-shell/orca/webview";

export const editor = mountIdeEditor(
  orcaEditorHost({ merge: eventStormingNotation.merge }),
  boardEditor,
);
