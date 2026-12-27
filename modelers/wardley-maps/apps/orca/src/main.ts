import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist/wght-italic.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
// The editor before the notation: it sets Zod up for the webview's CSP before any schema is built.
import { createMapEditor } from "wardley-maps-ide-editor";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { openExternal, orcaEditorHost } from "@miragon/modeler-shell/orca/webview";

// Orca gives a custom editor no way to open another file, so a link to a map stays where it is.
export const editor = mountIdeEditor(
  orcaEditorHost({ merge: wardleyNotation.merge }),
  createMapEditor({
    openExternalLink: (address) => void openExternal(address),
    openRelativeLink: (address) =>
      console.warn(
        `Open ${address} from Orca's file tree: Orca does not let an editor open files.`,
      ),
  }),
);
