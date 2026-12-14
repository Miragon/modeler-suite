import "team-topologies-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import type { ConfluenceEditorFactory } from "@miragon/modeler-confluence";
import type { CollaborativeTeamTopologiesModeler } from "@miragon/team-topologies-renderer";
import { createDiagramEditor } from "team-topologies-ide-editor";
import { confluenceNotation } from "./notation.js";

/** The diagram in a Confluence frame: its notation and the IDE editor VS Code and Orca mount too. */
export const createConfluenceEditor: ConfluenceEditorFactory<
  CollaborativeTeamTopologiesModeler
> = () => ({
  notation: confluenceNotation,
  editor: createDiagramEditor(),
});
