import { LabelEditor } from "@miragon/modeler-shell/testing";

/**
 * The shell kit's `labelEditor`: a double-click on an actor, a work object or a group opens
 * egon-core's label editor, diagram-js's direct editing, and the typed text goes after the label.
 */
export function diagramLabelEditor(): LabelEditor {
  return new LabelEditor({ editor: ".djs-direct-editing-content" });
}
