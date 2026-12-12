import "event-storming-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { boardEditor } from "event-storming-ide-editor";
import { confluenceNotation } from "./notation.js";

/** The board in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const confluenceEditor = { notation: confluenceNotation, editor: boardEditor };
