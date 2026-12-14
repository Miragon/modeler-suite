import "context-maps-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { ConfluenceEditorFactory } from "@miragon/modeler-confluence";
import type { CollaborativeContextMapsModeler } from "@miragon/context-maps-renderer";
import { createContextMapEditor } from "context-maps-ide-editor";
import { confluenceNotation } from "./notation.js";

/** The map in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const createConfluenceEditor: ConfluenceEditorFactory<
  CollaborativeContextMapsModeler
> = () => ({
  notation: confluenceNotation,
  editor: createContextMapEditor(),
});
