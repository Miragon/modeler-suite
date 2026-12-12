import "event-storming-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { ConfluenceEditorFactory } from "@miragon/modeler-confluence";
import type { CollaborativeEventStormingModeler } from "@miragon/event-storming-renderer";
import { boardEditor } from "event-storming-ide-editor";
import { confluenceNotation } from "./notation.js";

/** The board in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const createConfluenceEditor: ConfluenceEditorFactory<
  CollaborativeEventStormingModeler
> = () => ({
  notation: confluenceNotation,
  editor: boardEditor,
});
