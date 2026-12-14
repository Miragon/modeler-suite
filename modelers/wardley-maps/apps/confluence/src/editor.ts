import "wardley-maps-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist/wght-italic.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { ConfluenceEditorFactory } from "@miragon/modeler-confluence";
import type { CollaborativeWardleyModeler } from "@miragon/wardley-renderer";
import { createMapEditor } from "wardley-maps-ide-editor";
import { confluenceNotation } from "./notation.js";
import { openRelativeMapLink } from "./relative-link.js";

/** The map in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const createConfluenceEditor: ConfluenceEditorFactory<CollaborativeWardleyModeler> = (
  platform,
) => ({
  notation: confluenceNotation,
  editor: createMapEditor({
    openExternalLink: (address) => platform.openExternalLink(address),
    openRelativeLink: (address) => void openRelativeMapLink(platform, address),
  }),
});
