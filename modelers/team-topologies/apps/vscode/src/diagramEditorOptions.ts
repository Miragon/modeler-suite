import type { ModelerEditorOptions } from "@miragon/modeler-shell/vscode/extension";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

export const DIAGRAM_VIEW_TYPE = "teamTopologies.editor";

/** The text of a new, empty diagram, as "New diagram" and an empty `.tt.png` start it. */
export const EMPTY_DIAGRAM = teamTopologiesNotation.newModelText("New team topology");

/** The options that need no `vscode` runtime, so the e2e page runs them on the shell's stub. */
export const DIAGRAM_EDITOR_OPTIONS = Object.freeze({
  viewType: DIAGRAM_VIEW_TYPE,
  title: "Team Topologies Diagram",
  themes: teamTopologiesNotation.themes,
  presence: { cursors: true },
  insertExample: teamTopologiesNotation.withExampleInserted,
} satisfies ModelerEditorOptions);
